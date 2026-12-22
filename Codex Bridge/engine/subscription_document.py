"""Extract public display figures locally, or validate an authorized JSON feed.

No JavaScript, embedded application state, private endpoints or outbound links are
evaluated. Only the narrow, typed benchmark document may leave the parser.
"""
from datetime import date, datetime, timedelta, timezone
from html.parser import HTMLParser
import json
import math
import re


MODELS = frozenset("""
gpt-6.3-astra gpt-6.2-sol gpt-6.2-astra gpt-6.1-sol gpt-6.1-terra gpt-6-sol
gpt-6-astra gpt-5.6-sol gpt-6-luna gpt-5.6-terra gpt-5.6-luna
""".split())
PLANS = {"plus": 20, "pro100": 100, "pro200": 200, "pro500": 500}
KEYS = set(PLANS) | {"plus5h"}
JSON_LIMIT = 32768
HTML_LIMIT = 2 * 1024 * 1024


class InvalidDocument(ValueError):
    pass


def check(condition):
    if not condition:
        raise InvalidDocument("数据格式、日期或金额与预期不符。")


def check_money(value):
    check(type(value) in (int, float) and .01 <= value <= 10_000_000 and math.isfinite(value))


def validate(doc):
    check(isinstance(doc, dict) and set(doc) == {"schema", "currency", "period", "asOf", "models"})
    check(doc["schema"] == "kedu-benchmark-v1" and doc["currency"] == "USD")
    check(doc["period"] in ("week", "month"))
    try:
        day = date.fromisoformat(doc["asOf"])
    except (TypeError, ValueError):
        raise InvalidDocument("日期格式有误。") from None
    check(day.isoformat() == doc["asOf"] and day <= datetime.now(timezone.utc).date() + timedelta(days=1))
    check(isinstance(doc["models"], dict) and doc["models"] and doc["models"].keys() <= MODELS)
    for fields in doc["models"].values():
        check(isinstance(fields, dict) and fields and fields.keys() <= KEYS)
        for name, value in fields.items():
            check_money(value)
            if doc["period"] == "week" and name != "plus5h":
                check_money(value * 52 / 12)
    check(len(json.dumps(doc).encode()) <= JSON_LIMIT)
    return doc


def _unique(pairs):
    out = {}
    for name, value in pairs:
        check(name not in out)
        out[name] = value
    return out


def parse_json(raw):
    check(0 < len(raw) <= JSON_LIMIT)
    try:
        doc = json.loads(raw.decode("utf-8-sig"), object_pairs_hook=_unique)
    except (ValueError, RecursionError):
        raise InvalidDocument("接口需要返回有效的 UTF-8 基准文件。") from None
    return validate(doc)


def compact(parts):
    return " ".join("".join(parts).split())


class _VisibleHTML(HTMLParser):
    """Track table cells by their headings. Ignore presentation and row order."""

    skip = {"script", "style", "template", "noscript", "svg", "iframe", "object", "head"}
    void = set("area base br col embed hr img input link meta param source track wbr".split())

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tables, self.notes, self.text = [], [], []
        self.table = self.row = self.cell = None
        self.label = self.note = self.pending = None
        self.hidden = []

    def handle_starttag(self, tag, attrs):
        if tag in self.void:
            return
        attrs = dict(attrs)
        # The public catalog lives in the "plans" tab, initially collapsed
        # when the comparison tab is selected. Its ordinary table is static.
        collapsed = "hidden" in attrs and not (tag == "div" and attrs.get("id") == "plans")
        if (self.hidden or tag in self.skip or collapsed or attrs.get("aria-hidden") == "true"
                or re.search(r"\bdisplay\s*:\s*none\b", attrs.get("style") or "", re.I)):
            self.hidden.append(tag)
            return
        if tag == "table":
            check(self.table is None)
            self.table = []
        elif tag == "tr" and self.table is not None:
            check(self.row is None)
            self.row = []
        elif tag in ("td", "th") and self.row is not None:
            check(self.cell is None)
            self.cell = []
        elif tag == "b" and self.table is None:
            self.label = []
            self.pending = None
        elif tag == "p" and self.pending:
            self.note = []

    def handle_data(self, data):
        if self.hidden:
            return
        if self.table is None:
            self.text.extend([data, " "])
        for parts in (self.cell, self.label, self.note):
            if parts is not None:
                parts.extend([data, " "])

    def handle_endtag(self, tag):
        if self.hidden:
            if self.hidden[-1] == tag:
                self.hidden.pop()
            return
        if tag in ("td", "th") and self.cell is not None:
            self.row.append(compact(self.cell))
            self.cell = None
        elif tag == "tr" and self.row is not None:
            check(self.cell is None)
            self.table.append(self.row)
            self.row = None
        elif tag == "table" and self.table is not None:
            check(self.row is None)
            self.tables.append(self.table)
            self.table = None
        elif tag == "b" and self.label is not None:
            self.pending, self.label = compact(self.label), None
        elif tag == "p" and self.note is not None:
            self.notes.append((self.pending, compact(self.note)))
            self.note = self.pending = None


def _tiers(header):
    if (len(header) != 5 or "USD" not in header[0]
            or not re.search(r"平均月用量|average monthly usage", header[0], re.I)):
        return None
    tiers = []
    for cell in header[1:]:
        match = re.match(r"^(Plus|Pro\s+(?:100|200|500))(?=\s|$)", cell, re.I)
        if not match:
            return None
        tier = re.sub(r"\s+", "", match[1].lower())
        fee = re.search(r"\$\s*(\d+(?:\.\d+)?)\s*[/／]\s*(?:月|month|mo\b)", cell, re.I)
        if not fee or float(fee[1]) != PLANS[tier]:
            return None
        tiers.append(tier)
    check(set(tiers) == set(PLANS))
    return tiers


def _slug(label):
    model = re.fullmatch(r"(GPT-\d+(?:\.\d+)?)\s+([A-Za-z]+)(?:\s+(?:总览图默认|Overview default))?", label, re.I)
    if model:
        return (model[1] + "-" + model[2]).lower()


_money = r"((?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:\.[0-9]+)?)(?=\s|$)"
_equivalent = re.compile(r"API\s*(?:等值|equivalent)\s*[≈~]?\s*\$\s*" + _money, re.I)
_measurement = re.compile(r"跑满\s*([0-9]+(?:\.[0-9]+)?)\s*个\s*5\s*h\s*窗口"
                          r"[^$]{0,100}\$\s*" + _money + r"\s*纯\s*1\s*[×x]\s*API", re.I)


def parse_modeldial(raw):
    check(0 < len(raw) <= HTML_LIMIT)
    page = _VisibleHTML()
    try:
        page.feed(raw.decode("utf-8-sig"))
        page.close()
    except (ValueError, AssertionError, RecursionError):
        raise InvalidDocument("无法识别订阅页面。") from None
    check(page.table is None and not page.hidden)
    dates = set(re.findall(r"(?:数据更新|Data updated)\s*[:：]?\s*(\d{4}-\d\d-\d\d)\b",
                           compact(page.text), re.I))
    check(len(dates) == 1)
    matches = [(keys, table[1:]) for table in page.tables if table and (keys := _tiers(table[0]))]
    check(len(matches) == 1)
    tiers, rows = matches[0]
    models = {}
    for row in rows:
        slug = _slug(row[0]) if row else None
        if slug not in MODELS:
            continue
        check(slug not in models and len(row) == len(tiers) + 1)
        values = {}
        for name, cell in zip(tiers, row[1:]):
            prices = _equivalent.findall(cell)
            check(len(prices) == 1)
            values[name] = float(prices[0].replace(",", ""))
        models[slug] = values
    # A five-hour session value is independent of monthly volume. Use only
    # an explicit 1x USD observation with its own matched model and window count.
    for title, text in page.notes:
        if not title.startswith("Plus · "):
            continue
        slug = _slug(title[7:])
        if slug not in models:
            continue
        samples = _measurement.findall(text)
        if samples:
            check(len(samples) == 1 and "plus5h" not in models[slug])
            windows, api = samples[0]
            check(.01 <= float(windows) <= 1000)
            models[slug]["plus5h"] = float(api.replace(",", "")) / float(windows)
    return validate({"schema": "kedu-benchmark-v1", "currency": "USD",
                     "period": "month", "asOf": dates.pop(), "models": models})
