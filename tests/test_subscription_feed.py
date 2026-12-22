"""Offline integration fixtures. All amounts, source domains and keys are invented."""
from pathlib import Path
from unittest.mock import Mock, patch
import json
import socket
import tempfile
import threading
import unittest

from bridge_core import Problem
from subscription_document import InvalidDocument, MODELS, parse_modeldial, parse_json
from subscription_feed import DAY, SubscriptionFeed
import subscription_http as http


ASTRA = "gpt-6.3-astra"
SOL = "gpt-6.2-sol"
CUSTOM = {"kind": "custom", "auto": True, "url": "https://example.org/usage", "token": "test.example"}
BUILTIN = {"kind": "modeldial", "auto": True}


def html(day="2025-01-01", short=True, extra=True):
    # Permuted columns, thousands separators, a superseded amount, a
    # separate provider with a Plus tier, and an inert script decoy.
    fields = ["Pro 200 $200／月", "Plus $20／月", "Pro 500 推荐 $500／月", "Pro 100 $100／月"]
    header = "<tr><th>平均月用量 · USD</th>" + "".join("<th>"+x+"</th>" for x in fields) + "</tr>"

    def row(model):
        return ("<tr><th><a>"+model+"</a></th>" +
                "".join("<td>API 等值<!-- --> ≈ $"+n+" <span>原 $7.32</span> 每 $1</td>"
                        for n in ("7,500", "320.25", "15,000", "2,750")) + "</tr>")
    body = row("GPT-6.3 Astra") + (row("GPT-6.2 Sol 总览图默认") if extra else "")
    return ("<html><head><title>Demo</title></head><body><span>数据更新 "+day+"</span>"
            "<script>数据更新 2040-01-01</script><table><tr><th>Plus $4</th></tr></table>"
            "<div hidden id='plans'><table>"+header+body+"</table></div>"
            + ("<b>Plus · GPT-6.3 Astra</b><p>跑满 2 个 5h 窗口（$36.00 纯 1× API）</p>" if short else "")
            + "</body></html>").encode()


def source(day="2025-01-01", models=None):
    return json.dumps({"schema": "kedu-benchmark-v1", "asOf": day, "period": "week", "currency": "USD",
                       "models": {ASTRA: {"plus": 120, "plus5h": 13}} if models is None else models}).encode()


class DocumentTests(unittest.TestCase):
    def test_headers_prices_and_old_prices(self):
        result = parse_modeldial(html())
        self.assertEqual(result["period"], "month")
        self.assertEqual(len(result["models"]), 2)
        self.assertEqual(result["models"][ASTRA], dict(plus=320.25, pro100=2750, pro200=7500, pro500=15000, plus5h=18))
        self.assertNotIn("plus5h", result["models"][SOL])

    def test_no_monthly_to_five_hour_invention(self):
        for body in (html(short=False), html().replace("1×".encode(), "2×".encode())):
            self.assertNotIn("plus5h", parse_modeldial(body)["models"][ASTRA])
        with self.assertRaises(InvalidDocument):
            parse_modeldial(html().replace("跑满 2".encode(), "跑满 0".encode()))

    def test_reject_malformed_tables(self):
        for body in (html().replace(b"USD", b"CNY"), html().replace(b"7,500", b"7,50"),
                     html().replace(b"$320.25", b"$0"), html().replace(b"$500", b"$200"),
                     html().replace(b"Pro 100 $100", b"Pro 200 $200"),
                     html().replace(b"GPT-6.2 Sol", b"GPT-6.3 Astra"),
                     html().replace(b"2025-01-01", b"2025-02-29"),
                     html() + html(), html()[:120], b"\xff", b"x" * (2*1024*1024+1)):
            with self.assertRaises(InvalidDocument):
                parse_modeldial(body)

    def test_ignore_inert_markup_and_unknown_models(self):
        body = html().replace(b"GPT-6.2 Sol", b"GPT-6.3 Astra-unverified")
        self.assertEqual(set(parse_modeldial(body)["models"]), {ASTRA})
        for tag in ("script", "style", "template", "noscript", "svg"):
            with self.assertRaises(InvalidDocument):
                parse_modeldial(("<"+tag+">").encode() + html() + ("</"+tag+">").encode())

    def test_source_models_match_calculator(self):
        import re
        text = (Path(__file__).resolve().parents[1] / "src/pricelist.js").read_text("utf8")
        self.assertEqual(set(re.findall(r'"(gpt-[0-9a-z.-]+)":', text)), MODELS)

    def test_json_positive_and_invalid(self):
        self.assertEqual(parse_json(source())["models"][ASTRA]["plus5h"], 13)
        for bad in [b"null", b"{", b"a"*32769, source(day="2900-01-01"), source(day="2025-02-29"),
                    source(models={}), source(models={ASTRA: {}}), source(models={"other": {"plus": 1}}),
                    source().replace(b'"plus":', b'"plus": 2, "plus":'),
                    source().replace(b"120", b"NaN"), source().replace(b"120", b"1e309"),
                    source().replace(b"120", b"true"), source().replace(b"120", b"10000000"),
                    source().replace(b"plus5h", b"pro5h"), source().replace(b"USD", b"EUR")]:
            with self.assertRaises(InvalidDocument):
                parse_json(bad)


class SourceTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.now = 1_789_000_000
        self.fetch = Mock(return_value=(html(), '"tag"'))
        self.feed = self.new()

    def new(self):
        return SubscriptionFeed(self.tmp.name, self.fetch, lambda: self.now)

    def connect(self):
        return self.feed.handle("connect", BUILTIN)

    def test_no_traffic_from_unconfigured_or_local_views(self):
        self.assertFalse(self.feed.view()["connected"])
        self.assertFalse(self.feed.update_due())
        for _ in range(10):
            self.feed.handle("status", {})
        self.fetch.assert_not_called()
        self.assertFalse(list(Path(self.tmp.name).iterdir()))

    def test_one_time_is_persistent_no_automatic_request(self):
        self.feed.handle("connect", dict(BUILTIN, auto=False))
        self.now += 25 * DAY
        restored = self.new()
        self.assertTrue(restored.view()["connected"])
        self.assertFalse(restored.update_due())
        self.assertEqual(restored.view()["nextAt"], 0)
        self.assertEqual(self.fetch.call_count, 1)

    def test_no_key_in_view_logs_or_plaintext(self):
        self.fetch.return_value = (source(), "")
        out = self.feed.handle("connect", CUSTOM)
        self.assertEqual(self.new().view()["document"], out["document"])
        self.assertEqual(out["host"], "example.org")
        for item in [CUSTOM["token"], "/usage", "kedu-benchmark-v1"]:
            self.assertNotIn(item.encode(), self.feed.path.read_bytes())
        self.now += DAY
        self.fetch.side_effect = Exception(CUSTOM["token"])
        self.assertTrue(self.feed.update_due())
        for item in [CUSTOM["token"], "/usage"]:
            self.assertNotIn(item, json.dumps(self.feed.view()))
        self.feed.handle("clear", {})
        self.assertFalse(self.feed.path.exists())
        self.assertFalse(self.new().view()["connected"])

    def test_one_due_fetch_on_resume_and_cache_revalidation(self):
        ready = self.connect()
        self.now += DAY - 1
        self.assertFalse(self.feed.update_due())
        self.fetch.return_value = (None, '"tag"')
        self.now += 5 * DAY
        restored = self.new()
        self.assertTrue(restored.update_due())
        self.assertFalse(restored.update_due())
        self.fetch.assert_called_with({"kind": "modeldial"}, '"tag"')
        self.assertEqual(self.fetch.call_count, 2)
        self.assertEqual(restored.view()["document"], ready["document"])
        self.assertEqual(restored.view()["nextAt"], self.now+DAY)

    def test_offline_invalid_older_partial_keeps_good_record(self):
        v = self.connect()
        for raw in (b"not html", html("2024-01-01"), html(extra=False), html(short=False), None):
            self.now += DAY
            self.fetch.return_value = (raw, "")
            if raw is None:
                self.fetch.side_effect = http.SourceError("网络错误")
            self.assertTrue(self.feed.update_due())
            new = self.new().view()
            self.assertTrue(new["error"])
            self.assertEqual(new["document"], v["document"])
            self.assertEqual(new["good"], v["good"])
            self.assertFalse(self.feed.update_due())
        self.fetch.side_effect = None
        self.fetch.return_value = (html("2025-02-02"), "")
        self.now += DAY
        self.assertTrue(self.feed.update_due())
        self.assertEqual(self.feed.view()["document"]["asOf"], "2025-02-02")
        self.assertFalse(self.feed.view()["error"])

    def test_reject_double_click_and_incorrect_inputs(self):
        self.connect()
        for op, data in (("refresh", {}), ("refresh", {"url": "bad"}), ("auto", {"auto": 1}),
                         ("connect", dict(BUILTIN, token="abc")), ("connect", dict(CUSTOM, token="bad\nkey")),
                         ("connect", BUILTIN), ("connect", dict(CUSTOM, url=http.PAGE)),
                         ("connect", dict(CUSTOM, url="https://example.org/?q=user"))):
            with self.assertRaises(Problem):
                self.feed.handle(op, data)
        self.assertEqual(self.fetch.call_count, 1)

    def test_failed_change_leaves_existing_source_untouched(self):
        original = self.connect()
        self.fetch.side_effect = http.SourceError("授权失效", stop=True)
        old = self.feed.path.read_bytes()
        with self.assertRaises(Problem):
            self.feed.handle("connect", CUSTOM)
        self.assertEqual(original, self.feed.view())
        self.assertEqual(old, self.feed.path.read_bytes())

    def test_auto_toggle_and_concurrent_access(self):
        self.connect()
        self.feed.handle("auto", {"auto": False})
        self.now += 2 * DAY
        self.assertFalse(self.feed.update_due())
        self.feed.handle("auto", {"auto": True})
        self.assertTrue(self.feed.update_due())
        with self.feed.gate:
            self.assertTrue(self.feed.handle("status", {})["connected"])
            with self.assertRaises(Problem):
                self.feed.handle("clear", {})
        self.assertEqual(self.fetch.call_count, 2)

    def test_auth_denial_stops_until_explicit_retry(self):
        self.connect()
        self.now += DAY
        self.fetch.side_effect = http.SourceError("授权失效", stop=True)
        self.assertTrue(self.feed.update_due())
        self.assertEqual(self.new().view()["nextAt"], 0)
        self.now += 3*DAY
        self.assertFalse(self.feed.update_due())
        self.fetch.side_effect = None
        self.assertFalse(self.feed.handle("refresh", {})["blocked"])
        self.assertEqual(self.feed.view()["nextAt"], self.now+DAY)

    def test_initial_rate_limit_and_no_credentials_saved(self):
        self.fetch.side_effect = http.SourceError("稍后", retry=1800)
        for _ in range(2):
            with self.assertRaises(Problem):
                self.feed.handle("connect", CUSTOM)
        self.assertEqual(self.fetch.call_count, 1)
        self.assertFalse(self.feed.path.exists())
        self.now += 1801
        self.fetch.side_effect = None
        self.fetch.return_value = (source(), "")
        self.assertTrue(self.feed.handle("connect", CUSTOM)["connected"])

    def test_recovery_after_rate_limit(self):
        self.connect()
        self.now += DAY
        self.fetch.side_effect = http.SourceError("稍后", retry=2*DAY)
        self.feed.update_due()
        self.now += DAY
        self.assertFalse(self.feed.update_due())
        with self.assertRaises(Problem):
            self.feed.handle("refresh", {})
        self.assertEqual(self.fetch.call_count, 2)

    def test_disk_failure_and_corrupt_cache(self):
        self.connect()
        prior = self.feed.path.read_bytes()
        self.now += DAY
        with patch("subscription_feed.replace", side_effect=PermissionError()):
            with self.assertRaises(Problem):
                self.feed.update_due()
            self.assertFalse(self.feed.update_due())
        self.assertEqual(self.feed.path.read_bytes(), prior)
        self.feed.path.write_bytes(b"unreadable")
        invalid = self.new()
        self.assertTrue(invalid.view()["error"])
        self.assertFalse(invalid.update_due())

    def test_worker_notifies_once_for_missed_day(self):
        self.connect()
        self.now += DAY * 3
        seen = []
        flag = threading.Event()
        worker = threading.Thread(target=self.feed.watch, args=(lambda e: (seen.append(e), flag.set()),), daemon=True)
        worker.start()
        try:
            self.assertTrue(flag.wait(3))
        finally:
            self.feed.stop()
            worker.join(2)
        self.assertFalse(worker.is_alive())
        self.assertEqual(seen, [{"sourceChanged": True}])
        self.assertEqual(self.fetch.call_count, 2)


class TransportTests(unittest.TestCase):
    def test_url_and_dns(self):
        for bad in ("file:///x", "http://example.org", "https://example.org:8080", "https://host",
                    "https://example.org/#private", "https://localhost", "https://127.0.0.1",
                    "https://example.org/path\nx", "https://example.org//host", "https://10.0.0.1:443"):
            with self.assertRaises(Problem):
                http.endpoint(bad)
        for bad in ("127.0.0.1", "192.168.10.1", "169.254.169.254", "::1", "ff02::1", "198.18.0.9"):
            with patch("socket.getaddrinfo", return_value=[(socket.AF_INET, 1, 0, "", (bad, 443))]):
                with self.assertRaises(http.SourceError):
                    http.addresses("example.org")
                if bad == "198.18.0.9":
                    self.assertTrue(http.addresses("modeldial.com", catalog=True))

    def response(self, status=200, mime="application/json", body=b"{}"):
        stub = patch("subscription_http._TLS")
        self.addCleanup(stub.stop)
        conn = stub.start().return_value
        res = conn.getresponse.return_value.__enter__.return_value
        res.status = status
        res.length = None
        headers = {"Content-Type": mime, "Retry-After": "7200"}
        res.getheader.side_effect = lambda name,default=None: headers.get(name, default)
        res.read1.side_effect = [body, b""]
        return conn

    def test_no_redirects_refusals_and_wrong_types(self):
        for code in (301,302,307,308,401,403,429,500,503):
            conn = self.response(code)
            with self.assertRaises(http.SourceError) as e:
                http.download(CUSTOM)
            self.assertEqual(conn.request.call_count, 1)
            if code in (301,302,307,308,401,403):
                self.assertTrue(e.exception.stop)
            if code == 429:
                self.assertEqual(e.exception.retry, 7200)
            self.assertTrue(conn.close.called)
        self.response(mime="text/html")
        with self.assertRaises(http.SourceError):
            http.download(CUSTOM)

    def test_small_validated_requests_no_private_parameters(self):
        c = self.response(mime="text/html; charset=utf-8", body=html())
        http.download(dict(BUILTIN, token="never", url="https://example.org"))
        self.assertEqual(c.request.call_args.args, ("GET", "/subscriptions"))
        self.assertNotIn("Authorization", c.request.call_args.kwargs["headers"])
        self.assertNotIn("Cookie", c.request.call_args.kwargs["headers"])
        c = self.response()
        http.download(CUSTOM)
        self.assertEqual(c.request.call_args.args, ("GET", "/usage"))
        self.assertEqual(c.request.call_args.kwargs["headers"]["Authorization"], "Bearer "+CUSTOM["token"])
        c = self.response(304)
        self.assertEqual(http.download(CUSTOM, '"rev"'), (None, '"rev"'))
        self.assertEqual(c.request.call_args.kwargs["headers"]["If-None-Match"], '"rev"')
        self.response(body=b"x" * 32769)
        with self.assertRaises(http.SourceError):
            http.download(CUSTOM)


if __name__ == "__main__":
    unittest.main()
