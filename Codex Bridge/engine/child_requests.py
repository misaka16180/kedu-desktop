"""Desktop-only requests to the chosen parent. This is NOT an HTTP or MCP operation."""

import hashlib
import time
import uuid

from bridge_core import Codex
from direct_mail import DUTY
from reception import Inbox, children, dump, load, ident, ensure, text


def instructions(args):
    role = args.get("role")
    ensure(role in ("desk", "task"), "请选择接待分流或自定义任务。")
    job = text(args.get("job"), 1600)
    task = (
        "接待分流。职责如下：\n"
        + job
        + (
            "\n请先短时等候用户发来的第一条桌面消息。" + DUTY
            if args.get("listen") is True
            else "\n当前仅做准备：确认能否看到 bridge_receive 和 bridge_decide，报告就绪后等待指派，不使用其他工具。"
        )
        if role == "desk"
        else "执行下面这一项任务，完成后向你汇报：\n" + job
    )
    return (
        "【Bridge · 创建子代理】\n请在本主会话中调用原生子代理创建工具（spawn_agent），新建且只新建一个直属子代理。不要复用旧代理，不要另建主会话，不要在本轮关闭新代理。若没有创建权限或工具，请直接说明原因，不要模拟成功。\n请交给新子代理的任务："
        + task
        + "\n\n请主会话回复实际创建结果及可用的子代理名称、ID 或路径。不要替我开通任何外部访问。"
    )


def evidence(c, tid, cid):
    """Match only the unique spawn event in this request's own single-input turn."""
    cursor = None
    for _ in range(3):
        queue = c.call("thread/queue/list", threadId=tid, limit=50, cursor=cursor)
        if any(x.get("clientUserMessageId") == cid for x in queue["data"]):
            return "queued", None
        cursor = queue.get("nextCursor")
        if not cursor:
            break
    cursor = None
    target = None
    for _ in range(4):
        page = c.call(
            "thread/turns/list",
            threadId=tid,
            itemsView="summary",
            sortDirection="desc",
            limit=8,
            cursor=cursor,
        )
        for turn in page["data"]:
            inputs = [x for x in turn["items"] if x["type"] == "userMessage"]
            if any(x.get("clientId") == cid for x in inputs):
                if len(inputs) != 1:
                    return "ambiguous", None
                target = turn
                break
        cursor = page.get("nextCursor")
        if target or not cursor:
            break
    if not target:
        return "unknown", None
    ids = set()
    cursor = None
    for _ in range(6):
        page = c.call(
            "thread/items/list",
            threadId=tid,
            sortDirection="desc",
            limit=50,
            cursor=cursor,
            deferOutput={"commandExecution": True, "mcpToolCall": True},
        )
        for entry in page["data"]:
            if entry.get("turnId") != target["id"]:
                continue
            item = entry["item"]
            if item["type"] == "subAgentActivity" and item.get("kind") == "started":
                ids.add(item.get("agentThreadId"))
            elif (
                item["type"] == "collabAgentToolCall"
                and item.get("tool") == "spawnAgent"
                and item.get("status") == "completed"
                and item.get("senderThreadId") == tid
            ):
                ids.update(item.get("receiverThreadIds") or [])
        cursor = page.get("nextCursor")
        if not cursor or any(
            e.get("turnId") == target["id"] and e["item"].get("clientId") == cid
            for e in page["data"]
        ):
            break
    ids.discard(None)
    if len(ids) > 1:
        return "ambiguous", None
    if ids:
        return "verifying", ids.pop()
    if target["status"] == "failed":
        return "failed", None
    if target["status"] == "completed":
        return "noSpawn", None
    # An independent reader can show an unfinished turn as interrupted.
    return "working", None


class ChildRequests:
    def __init__(self, root):
        self.box = Inbox(root)
        with self.box.tx() as db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS creation (req TEXT PRIMARY KEY, parent TEXT, ts REAL, body BLOB NOT NULL)"
            )
            db.execute("DELETE FROM creation WHERE ts<?", (time.time() - 7 * 86400,))

    def last(self, tid):
        with self.box.tx() as db:
            found = db.execute(
                "SELECT body FROM creation WHERE parent=? ORDER BY ts DESC LIMIT 1",
                (tid,),
            ).fetchone()
            return load(found[0]) if found else None

    def save(self, db, rec):
        db.execute(
            "INSERT OR REPLACE INTO creation VALUES(?,?,?,?)",
            (rec["requestId"], rec["id"], rec["ts"], dump(rec)),
        )

    def run(self, op, args):
        tid = ident(args.get("id"))
        with Codex() as c:
            rows = c.candidates(exact=tid)[0]
            ensure(rows, "未找到该账号下可用的主会话。", 409)
            parent = rows[0]
            last = self.last(tid)
            if op == "childRequestInfo":
                return dict(
                    parent=parent,
                    latest=self.public(last)
                    if last and last["cwd"] == parent["cwd"]
                    else None,
                )
            if op == "childRequestStatus":
                ensure(
                    last
                    and last["requestId"] == ident(args.get("requestId"))
                    and last["cwd"] == parent["cwd"],
                    "创建请求或主会话已变化，请重新查看。",
                    409,
                )
                if last["state"] == "created":
                    state, nodeid = "verifying", last["child"]
                else:
                    state, nodeid = evidence(c, tid, last["cid"])
                node = None
                if nodeid:
                    nodes, _ = children(c, tid, True)
                    node = next(
                        (
                            a
                            for a in nodes
                            if a["id"] == nodeid
                            and a["parent"] == tid
                            and a["id"] not in last["before"]
                        ),
                        None,
                    )
                    if node:
                        state = "created"
                        last["child"] = nodeid
                    elif last["state"] == "created":
                        state = "unavailable"
                with self.box.tx() as db:
                    last["state"] = state
                    self.save(db, last)
                return dict(self.public(last), node=node, parent=parent)
            ensure(op in ("childPreview", "childRequest"), "不支持的操作。")
            prompt = instructions(args)
            ensure(
                args.get("cwd") == parent["cwd"], "主会话目录已变化，请重新选择。", 409
            )
            if op == "childPreview":
                return dict(prompt=prompt)
            ensure(
                args.get("confirm") is True and args.get("prompt") == prompt,
                "请核对完整请求并明确确认创建。",
                403,
            )
            req = ident(args.get("requestId"))
            digest = hashlib.sha256(prompt.encode()).hexdigest()
            with self.box.tx() as db:
                existing = db.execute(
                    "SELECT body FROM creation WHERE req=?", (req,)
                ).fetchone()
                if existing:
                    rec = load(existing[0])
                    ensure(
                        rec["id"] == tid and rec["digest"] == digest,
                        "不能用同一编号更换创建请求。",
                        409,
                    )
                    return dict(self.public(rec), duplicate=True)
            ensure(
                args.get("previous") == (last["requestId"] if last else None),
                "已有更新的创建请求，请先检查进度。",
                409,
            )
            if last and last["state"] not in (
                "created",
                "failed",
                "noSpawn",
                "unavailable",
                "ambiguous",
            ):
                ensure(
                    args.get("again") is True, "上次请求尚未确认，请先检查主会话。", 409
                )
            nodes, more = children(c, tid, True)
            ensure(not more, "直属代理过多，无法可靠核对创建结果。", 409)
            rec = dict(
                id=tid,
                cwd=parent["cwd"],
                requestId=req,
                ts=time.time(),
                cid=str(uuid.uuid4()),
                digest=digest,
                state="unknown",
                role=args["role"],
                policy=text(args["job"], 1600) if args["role"] == "desk" else "",
                before=[n["id"] for n in nodes],
            )
            # Save BEFORE the one queue write so retries/restarts only resume tracking.
            with self.box.tx() as db:
                self.save(db, rec)
            try:
                result = c.call(
                    "thread/queue/add",
                    threadId=tid,
                    input=[{"type": "text", "text": prompt}],
                    clientUserMessageId=rec["cid"],
                )
                if result["queuedSubmission"]["clientUserMessageId"] == rec["cid"]:
                    rec["state"] = "queued"
            except Exception:
                pass
            with self.box.tx() as db:
                self.save(db, rec)
            return self.public(rec)

    @staticmethod
    def public(rec):
        return {k: rec[k] for k in ("requestId", "ts", "state", "role", "policy")}
