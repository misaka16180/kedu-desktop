"""Replay an offline UI draft through the scheduler, with no real transport."""
import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from unittest.mock import patch

root = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(root / "tests"), str(root / "Codex Bridge" / "engine" / "planner"),
                str(root / "Codex Bridge" / "engine")]


def test_draft(payload, profile):
    from test_adopt import Fixture, limits, stamp, s, policy, signals
    selected, other = Fixture(), Fixture()
    selected.tid = selected.thread["id"] = next(iter(payload["overrides"]))
    selected.thread["name"] = other.thread["name"] = "重名测试"
    selected.turn["completedAt"] = other.turn["completedAt"] = stamp + 1
    target = signals.latest(selected, selected.thread)
    excluded = signals.latest(other, other.thread)
    quota = limits(5)
    assert payload["enabled"] and not (payload["quota"] or payload["network"])
    assert len(payload["overrides"]) == 1
    assert payload["overrides"][selected.tid]["quota"] and not payload["overrides"][selected.tid]["network"]
    assert payload["minShort"] == 5
    payload.pop("reviewed", None)  # Replace the mock receipt with a real review below.
    with patch.object(s, "now", return_value=stamp) as clock, \
            patch.object(s, "Codex", return_value=selected), patch.object(s, "observe"), \
            patch.object(s, "quota", side_effect=lambda _: ("A", quota)):
        store = s.Store(profile / "planner")
        rows = {t["id"]: t for t in [target, excluded]}
        preview = store.configure("A", payload, rows, preview=True)
        assert not store.rules("A")["enabled"] and not store.jobs("A")
        store.configure("A", dict(payload, reviewed=preview["reviewed"]), rows)
        with store.tx() as db:
            cfg = store.policy(db, "A")
        assert not policy.applies(cfg, dict(target, ended=stamp))
        assert not policy.applies(cfg, dict(target, cause="network"))
        assert not policy.applies(cfg, excluded) and policy.applies(cfg, target)
        clock.return_value += 2
        assert not store.auto_add(cfg, excluded, quota)
        assert store.auto_add(cfg, target, quota)
        assert not store.auto_add(cfg, target, quota)
        job, = store.jobs("A")
        clock.return_value = max(job["due"], clock.return_value)
        store.execute(job)
        assert not selected.writes and job["state"] == "waiting", job["state"]
        quota.update(limits(6))
        clock.return_value = job["due"]
        store.execute(job)
        assert len(selected.writes) == 1 and not other.writes
        assert selected.writes[0]["threadId"] == selected.tid
        assert selected.writes[0]["input"][0]["text"] == "继续"


if __name__ == "__main__":
    with TemporaryDirectory(prefix="kedu-first-") as tmp:
        os.environ["CODEX_HOME"] = tmp
        test_draft(json.load(sys.stdin), Path(tmp))
    print("PASS first-run UI draft, review, one target, 5% blocked, 6% one simulated write")
