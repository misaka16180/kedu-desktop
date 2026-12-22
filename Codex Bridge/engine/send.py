"""Authenticated local client. Uses a secret prompt, never a token argument."""

import argparse
import getpass
import http.client
import json
import os
import re
import sys
import time
import uuid
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(
        description="向本机已绑定的 Codex 会话投递，不创建会话。"
    )
    parser.add_argument("alias", help="已授权的别名，例如 main")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--text", help="消息文本，- 表示读标准输入")
    group.add_argument("--input", help="UTF-8 JSON 输入数组文件路径")
    group.add_argument("--status", type=uuid.UUID, help="按 requestId 查询回执")
    group.add_argument(
        "--check", action="store_true", help="验证绑定与权限，不发送消息、不触发模型"
    )
    group.add_argument(
        "--history", action="store_true", help="读取最新一页历史与队列，需历史权限"
    )
    parser.add_argument(
        "--wait", type=int, default=0, help="投递后最多等待多少秒（默认不等待）"
    )
    parser.add_argument(
        "--id", type=uuid.UUID, help="自定请求编号，网络不确定时可复用同一编号"
    )
    parser.add_argument(
        "--agent",
        action="store_true",
        help="使用接待代理入口（仅 check、text、status、wait）",
    )
    a = parser.parse_args()
    if a.wait < 0 or (a.wait and (a.history or a.check)):
        parser.error("等待仅适用于发送和回执，秒数不可为负")
    if a.agent and (a.history or a.input):
        parser.error("代理入口只接收文本，不开放历史。")
    if not re.fullmatch("[a-z][a-z0-9_-]{0,31}", a.alias):
        parser.error("别名无效")
    token = os.environ.get("CODEX_BRIDGE_TOKEN") or getpass.getpass("本次绑定密钥：")
    if not re.fullmatch("[-a-zA-Z0-9_]{43}", token):
        parser.error("密钥格式不正确")

    def api(endpoint, payload=None, timeout=30):
        con = http.client.HTTPConnection(
            "127.0.0.1", 18792 if a.agent else 18791, timeout=timeout
        )
        try:
            body = (
                None
                if payload is None
                else json.dumps(payload, ensure_ascii=False).encode("utf8")
            )
            con.request(
                "GET" if payload is None else "POST",
                ("/v1/agents/" if a.agent else "/v1/targets/")
                + a.alias
                + "/"
                + endpoint,
                body,
                {
                    "Content-Type": "application/json",
                    "Authorization": "Bearer " + token,
                },
            )
            response = con.getresponse()
            data = json.loads(response.read())
            if response.status >= 300:
                raise SystemExit(data.get("error", "HTTP " + str(response.status)))
            return data
        finally:
            con.close()

    rid = str(a.status or a.id or uuid.uuid4())
    if a.check:
        result = api("check")
    elif a.history:
        result = api("history")
    elif a.status:
        result = {} if a.wait else api("messages/" + rid)
    else:
        obj = {"requestId": rid}
        if a.input:
            obj["input"] = json.loads(Path(a.input).read_text(encoding="utf-8-sig"))
        else:
            obj["text"] = sys.stdin.read() if a.text == "-" else a.text
        print("requestId: " + rid, file=sys.stderr, flush=True)
        result = api("messages", obj)
    end = time.monotonic() + a.wait
    while a.wait and result.get("status") not in (
        "completed",
        "failed",
        "expired",
        "cancelled",
    ):
        remaining = end - time.monotonic()
        if remaining <= 0:
            break
        seconds = max(1, min(20, int(remaining + 0.999)))
        before = time.monotonic()
        result = api(f"messages/{rid}?waitSeconds={seconds}", timeout=seconds + 15)
        if result.get("status") in ("completed", "failed", "expired", "cancelled"):
            break
        # Older servers may ignore query parameters: never busy-loop.
        delay = min(
            end - time.monotonic(), min(2, seconds) - (time.monotonic() - before)
        )
        if delay > 0:
            time.sleep(delay)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, http.client.HTTPException) as e:
        sys.exit(
            "请检查面板、输入文件及连接状态。如已投递，先用原 requestId 查状态。"
            + str(e)
        )
