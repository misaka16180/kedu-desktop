"""Optional desktop-only subscription benchmarks. Independent of Codex and the planner."""
from pathlib import Path
import json
import re
import threading
import time

from bridge_core import Problem
from runtime import protect, replace
from subscription_document import InvalidDocument, parse_json, parse_modeldial, validate
from subscription_http import PAGE, SourceError, download, endpoint


DAY = 86400
COOLDOWN = 60


def _config(data):
    if data.get("kind") == "modeldial" and set(data) == {"kind"}:
        return {"kind": "modeldial"}
    if data.get("kind") == "custom" and set(data) <= {"kind", "url", "token"}:
        url = data.get("url")
        host, _ = endpoint(url)
        if host == "modeldial.com" and url == PAGE:
            raise Problem("请直接选择 ModelDial，无需填写密钥。")
        token = data.get("token", "")
        if not isinstance(token, str) or not re.fullmatch(r"[A-Za-z0-9._~+/=-]{0,2048}", token):
            raise Problem("请只填写密钥，不含 Bearer 前缀、空格或换行。")
        return {"kind": "custom", "url": url, "token": token}
    raise Problem("请选择支持的数据来源。")


def _covers(new, old):
    return all(model in new["models"] and fields.keys() <= new["models"][model].keys()
               for model, fields in old["models"].items())


class SubscriptionFeed:
    def __init__(self, root, fetch=download, now=time.time):
        self.path = Path(root) / "subscription-feed.dpapi"
        self.fetch = fetch
        self.clock = now
        self.signal = threading.Event()
        self.halt = False
        self.gate = threading.Lock()
        self.state = None
        self.read_error = False
        self.defer = 0
        self.serial = 0
        self.backoff = {}
        self._load()

    def _load(self):
        if not self.path.exists():
            return
        try:
            if self.path.stat().st_size > 65536:
                raise ValueError()
            record = json.loads(protect(self.path.read_bytes(), decrypt=True))
            _config(record["config"])
            validate(record["document"])
            if (record["v"] != 1 or type(record["auto"]) is not bool or type(record["blocked"]) is not bool
                    or not all(type(record[k]) is int and 0 <= record[k] <= 32_503_680_000
                               for k in ("good", "checked", "due", "retry"))
                    or not all(isinstance(record[k], str) for k in ("error", "etag"))):
                raise ValueError()
            self.state = record
        except Exception:
            self.read_error = True

    def _commit(self, record):
        try:
            if record is None:
                self.path.unlink(missing_ok=True)
            else:
                payload = json.dumps(record, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
                replace(self.path, protect(payload))
        except OSError:
            self.defer = int(self.clock()) + DAY
            raise Problem("无法写入 Windows 加密缓存，原设置已保留。") from None
        self.state = record
        self.read_error = False
        self.defer = 0
        self.serial += 1
        self.signal.set()

    def _next(self, record):
        if not record or not record["auto"] or record["blocked"]:
            return 0
        return max(record["due"], self.defer)

    def view(self):
        rec = self.state
        if not rec:
            return {"serial": self.serial, "connected": False, "auto": False,
                    "error": "此设备无法读取加密缓存，请重新连接。" if self.read_error else ""}
        config = rec["config"]
        host = "modeldial.com" if config["kind"] == "modeldial" else endpoint(config["url"])[0]
        return dict(serial=self.serial, connected=True, kind=config["kind"], host=host,
                    auto=rec["auto"], document=rec["document"], checked=rec["checked"],
                    good=rec["good"], nextAt=self._next(rec), blocked=rec["blocked"],
                    retryAt=rec["retry"], error=rec["error"])

    def _update(self, config, auto):
        prev = self.state
        same = prev and config == prev["config"]
        # Switching credentials does not allow an older or incomplete
        # document to replace a working snapshot from the same endpoint.
        origin = prev and (config["kind"], config.get("url")) == (prev["config"]["kind"], prev["config"].get("url"))
        ready = int(self.clock())
        host = "modeldial.com" if config["kind"] == "modeldial" else endpoint(config["url"])[0]
        self.backoff = {h: until for h, until in self.backoff.items() if until > ready}
        if same and prev["retry"] > ready:
            raise Problem("刚刚检查过，请稍后再更新。")
        if host in self.backoff:
            delay = self.backoff[host] - ready
            if same:
                self._commit(dict(prev, retry=ready+delay, due=ready+max(DAY, delay),
                                  error="数据源要求稍后再试。"))
                return self.view()
            raise Problem("该来源要求稍后再试，暂未发出新请求。")
        try:
            raw, tag = self.fetch(config, prev["etag"] if same else "")
            if raw is None:
                if not same or not prev["etag"]:
                    raise SourceError("数据源没有返回可用内容。")
                document = prev["document"]
            else:
                document = parse_modeldial(raw) if config["kind"] == "modeldial" else parse_json(raw)
            if origin and document["asOf"] < prev["document"]["asOf"]:
                raise SourceError("来源日期早于现有基准，已保留较新的数据。")
            if origin and not _covers(document, prev["document"]):
                raise SourceError("数据源缺少已在使用的项目，已保留上一份完整基准。")
        except InvalidDocument:
            failure = SourceError("订阅页面结构或金额有变化，无法确认本次数据。" if config["kind"] == "modeldial"
                                  else "接口数据不符合 kedu-benchmark-v1 格式。")
        except SourceError as exc:
            failure = exc
        except Exception:
            # Never reflect exception messages, URLs or request headers.
            failure = SourceError("更新未完成，请稍后再试。")
        else:
            now = int(self.clock())
            self._commit(dict(v=1, config=config, document=document, auto=auto,
                              etag=tag, checked=now, good=now, due=now + DAY, retry=now + COOLDOWN,
                              blocked=False, error=""))
            return self.view()
        now = int(self.clock())
        if failure.retry:
            self.backoff[host] = now + failure.retry
        if not same:
            raise Problem(str(failure))
        self._commit(dict(prev, error=str(failure), checked=now, retry=now + max(COOLDOWN, failure.retry),
                          due=now + max(DAY, failure.retry), blocked=failure.stop))
        return self.view()

    def handle(self, op, data):
        if op == "status" and not data:
            return self.view()
        if not self.gate.acquire(blocking=False):
            raise Problem("订阅数据正在更新，请稍后再试。")
        try:
            rec = self.state
            if op == "connect" and type(data.get("auto")) is bool:
                cfg = _config({k: v for k, v in data.items() if k != "auto"})
                return self._update(cfg, data["auto"])
            if op == "clear" and not data:
                self._commit(None)
                return self.view()
            if rec:
                if op == "auto" and set(data) == {"auto"} and type(data["auto"]) is bool:
                    if data["auto"] and rec["blocked"]:
                        raise Problem("请先手动更新并确认来源可用。")
                    self._commit(dict(rec, auto=data["auto"]))
                    return self.view()
                if op == "refresh" and not data:
                    return self._update(rec["config"], rec["auto"])
            raise Problem("请先连接数据源并确认更新方式。")
        finally:
            self.gate.release()

    def update_due(self):
        with self.gate:
            rec = self.state
            due = self._next(rec)
            if self.halt or not due or due > self.clock():
                return False
            self._update(rec["config"], rec["auto"])
            return True

    def watch(self, notify):
        # No network until an explicit opt-in. Sleep until a config change
        # or the next due time, even if the WebView is hidden in the tray.
        while not self.halt:
            self.signal.clear()
            due = self._next(self.state)
            if self.halt:
                break
            if not due:
                self.signal.wait()
            elif due > self.clock():
                self.signal.wait(max(1, min(3600, due - self.clock())))
            else:
                try:
                    if self.update_due():
                        notify({"sourceChanged": True})
                except Exception:
                    self.defer = int(self.clock()) + DAY

    def stop(self):
        self.halt = True
        self.signal.set()
