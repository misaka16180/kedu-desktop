"""One small, bounded HTTPS GET. No cookies, redirects or browser sessions."""
from email.utils import parsedate_to_datetime
import http.client
import ipaddress
import re
import socket
import ssl
import time
from urllib.parse import urlsplit

from subscription_document import HTML_LIMIT, JSON_LIMIT
from bridge_core import Problem

PAGE = "https://modeldial.com/subscriptions"
LICENSE = "https://modeldial.com/data-license"


class SourceError(Exception):
    def __init__(self, detail, stop=False, retry=0):
        super().__init__(detail)
        self.stop = stop
        self.retry = retry


def endpoint(url):
    # Keep the origin exact. Auth is never accepted via the URL or forwarded.
    try:
        if (not isinstance(url, str) or not 10 < len(url) <= 1024
                or re.search(r"[^\x21-\x7e]|[?#\\@]", url)):
            raise ValueError()
        parts = urlsplit(url)
        name = parts.hostname or ""
        if (parts.scheme != "https" or parts.port not in (None, 443)
                or "." not in name or len(name) > 253 or not name[-1].isalpha()
                or not all(re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", part)
                           for part in name.split("."))
                or name.endswith((".local", ".internal", ".localhost", ".home.arpa"))
                or parts.path.startswith("//")):
            raise ValueError()
        return name, parts.path or "/"
    except (ValueError, TypeError):
        raise Problem("请填写公网 HTTPS 地址。密钥单独填写，地址不能带账号、查询参数或片段。") from None


def addresses(name, *, catalog=False):
    # Resolve once. Only the numeric addresses checked here can be dialled.
    result = []
    for family, _, _, _, sockaddr in socket.getaddrinfo(name, 443, type=socket.SOCK_STREAM):
        ip = ipaddress.ip_address(sockaddr[0])
        # System TUN resolvers can represent public domains in TEST-NET
        # benchmarking space. Only the fixed, credential-free page may use
        # that mapping. The original hostname is still verified by TLS.
        mapped = catalog and name == "modeldial.com" and ip in ipaddress.ip_network("198.18.0.0/15")
        if ((not ip.is_global and not mapped) or ip.is_multicast or ip.is_unspecified or ip.is_reserved
                or getattr(ip, "ipv4_mapped", None) or getattr(ip, "sixtofour", None)
                or getattr(ip, "teredo", None)):
            raise SourceError("数据源解析到了非公网地址，已停止连接。", stop=True)
        result.append((family, sockaddr))
    if not result:
        raise OSError()
    return result


class _TLS(http.client.HTTPSConnection):
    def __init__(self, host, *, catalog=False):
        self.catalog = catalog
        super().__init__(host, timeout=7, context=ssl.create_default_context())
        self.deadline = time.monotonic() + 15

    def remaining(self):
        timeout = self.deadline - time.monotonic()
        if timeout <= 0:
            raise TimeoutError()
        return min(7, timeout)

    def connect(self):
        for family, address in addresses(self.host, catalog=self.catalog):
            sock = socket.socket(family, socket.SOCK_STREAM)
            try:
                sock.settimeout(self.remaining())
                sock.connect(address)
            except OSError:
                sock.close()
                continue
            try:
                sock.settimeout(self.remaining())
                self.sock = self._context.wrap_socket(sock, server_hostname=self.host)
                return
            except BaseException:
                sock.close()
                raise
        raise OSError()


def _delay(value):
    try:
        interval = int(value) if value.isdigit() else int(parsedate_to_datetime(value).timestamp() - time.time())
        return min(31 * 86400, max(0, interval))
    except (TypeError, ValueError, OverflowError, OSError):
        return 0


def _entity(value):
    # Opaque server metadata stays in the protected local record.
    return value if isinstance(value, str) and re.fullmatch(r'(?:W/)?"[!#-~]{0,140}"', value) else ""


def download(config, tag=""):
    page = config["kind"] == "modeldial"
    url = PAGE if page else config["url"]
    name, path = endpoint(url)
    mime = "text/html" if page else "application/json"
    limit = HTML_LIMIT if page else JSON_LIMIT
    headers = {"User-Agent": "ChatContinue-Desktop/8.9 (local subscription comparison)",
               "Accept": mime, "Accept-Encoding": "identity", "Connection": "close"}
    if page:
        headers["Accept-Language"] = "zh-CN,zh;q=0.9"
    elif config.get("token"):
        headers["Authorization"] = "Bearer " + config["token"]
    if _entity(tag):
        headers["If-None-Match"] = tag
    try:
        conn = _TLS(name, catalog=page)
        try:
            conn.request("GET", path, headers=headers)
            with conn.getresponse() as res:
                if res.status == 304 and _entity(tag):
                    return None, tag
                if res.status in (401, 403):
                    raise SourceError("数据源拒绝访问。请核对授权，再手动连接。", stop=True)
                if res.status == 429:
                    raise SourceError("请求过于频繁，已推迟下一次更新。", retry=max(3600, _delay(res.getheader("Retry-After", ""))))
                if 300 <= res.status < 400:
                    raise SourceError("数据源要求跳转，已停止。请核对原始地址。", stop=True)
                if res.status != 200:
                    raise SourceError("数据源暂时不可用（HTTP %s）。" % res.status, stop=400 <= res.status < 500)
                if res.getheader("Content-Type", "").split(";")[0].strip().lower() != mime:
                    raise SourceError("数据源返回的内容类型不匹配。")
                if res.getheader("Content-Encoding", "identity").lower() != "identity":
                    raise SourceError("未能读取数据源的压缩格式。")
                if res.length is not None and res.length > limit:
                    raise SourceError("返回内容超过大小限制。")
                raw = bytearray()
                while len(raw) <= limit:
                    conn.remaining()
                    chunk = res.read1(min(65536, limit + 1 - len(raw)))
                    if not chunk:
                        break
                    raw.extend(chunk)
                if not raw or len(raw) > limit or res.length not in (None, 0):
                    raise SourceError("数据未完整返回或超过大小限制。")
                return bytes(raw), _entity(res.getheader("ETag"))
        finally:
            conn.close()
    except ssl.SSLError:
        raise SourceError("无法验证数据源的安全连接，已停止更新。", stop=True) from None
    except (OSError, http.client.HTTPException, ValueError):
        raise SourceError("暂时连不上数据源，请稍后再试。") from None
