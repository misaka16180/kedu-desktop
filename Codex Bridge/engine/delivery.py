"""Durable, binding-scoped idempotency. Never persists the original input."""

import hashlib
import json
import sqlite3
import time
import uuid
from contextlib import contextmanager
from bridge_core import Problem, Receipt
from runtime import protect

TTL = 7 * 86400


def scope(alias, b):
    return hashlib.sha256(
        json.dumps([alias, b.thread["id"], b.key, b.history, b.replies]).encode()
    ).digest()


class Journal:
    def __init__(self, root):
        self.path = root / "delivery.db"
        with self.tx() as db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS receipts (scope BLOB, rid TEXT, created REAL, payload BLOB NOT NULL, PRIMARY KEY(scope, rid))"
            )
            db.execute("CREATE INDEX IF NOT EXISTS by_age ON receipts(created)")
            db.execute("DELETE FROM receipts WHERE created<=?", (time.time() - TTL,))

    @contextmanager
    def tx(self):
        db = sqlite3.connect(self.path, timeout=4)
        try:
            db.execute("BEGIN IMMEDIATE")
            yield db
            db.commit()
        except BaseException:
            db.rollback()
            raise
        finally:
            db.close()

    def keep(self, bindings):
        allowed = {scope(a, b) for a, b in bindings.items()}
        with self.tx() as db:
            for (k,) in db.execute("SELECT DISTINCT scope FROM receipts").fetchall():
                if k not in allowed:
                    db.execute("DELETE FROM receipts WHERE scope=?", (k,))

    @staticmethod
    def pack(row):
        return protect(
            json.dumps(
                [row.client_id, row.digest.hex(), row.state, row.result],
                ensure_ascii=False,
            ).encode("utf8")
        )

    def fetch(self, bucket, rid, digest):
        now = time.time()
        with self.tx() as db:
            db.execute("DELETE FROM receipts WHERE created<=?", (now - TTL,))
            q = db.execute(
                "SELECT created,payload FROM receipts WHERE scope=? AND rid=?",
                (bucket, rid),
            ).fetchone()
            if q:
                cid, d, state, result = json.loads(protect(q[1], True))
                if digest is not None and bytes.fromhex(d) != digest:
                    raise Problem("同一 requestId 不能更换内容。", 409)
                # A durable pending row might have crossed a crash boundary.
                row = Receipt(
                    cid,
                    bytes.fromhex(d),
                    "unconfirmed" if state == "submitting" else state,
                    result=result,
                )
                row.created = q[0]
                return row, False
            if digest is None:
                raise Problem("当前绑定未查到该回执，可能已过期。", 404)
            last = db.execute(
                "SELECT MAX(created) FROM receipts WHERE scope=?", (bucket,)
            ).fetchone()[0]
            if last and now - last < 2:
                raise Problem("每个别名限 2 秒一条新消息，请使用原编号稍后重试。", 429)
            row = Receipt(str(uuid.uuid4()), digest, "submitting")
            row.created = now
            db.execute(
                "INSERT INTO receipts VALUES(?,?,?,?)",
                (bucket, rid, now, self.pack(row)),
            )
            return row, True

    def update(self, bucket, rid, row, drop=False):
        with self.tx() as db:
            if drop:
                db.execute(
                    "DELETE FROM receipts WHERE scope=? AND rid=? AND created=?",
                    (bucket, rid, row.created),
                )
            else:
                db.execute(
                    "UPDATE receipts SET payload=? WHERE scope=? AND rid=? AND created=?",
                    (self.pack(row), bucket, rid, row.created),
                )
