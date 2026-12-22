"""Local, opt-in Codex queue bridge. No rollout/SQLite access or session takeover."""
from __future__ import annotations

from messages import check_inputs, snapshot
from urllib.parse import urlsplit, parse_qs
import hashlib
import hmac
import json
import os
from pathlib import Path
import queue
import re
import secrets
import socket
import subprocess
import threading
import time
import uuid
from dataclasses import dataclass, field
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = 18791
ALIAS = r'[a-z][a-z0-9_-]{0,31}'
ROUTE = re.compile(rf'/v1/targets/({ALIAS})/messages(?:/([a-f0-9-]{{36}}))?')
SOURCES = ['vscode', 'cli', 'appServer', 'exec']


class Problem(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def find_codex():
    exe = 'codex.exe' if os.name == 'nt' else 'codex'
    # GUI launches don't necessarily inherit the app terminal's PATH.
    if os.name == 'nt' and os.environ.get('LOCALAPPDATA'):
        base = Path(os.environ['LOCALAPPDATA']) / 'OpenAI' / 'Codex' / 'bin'
        installs = [p for p in base.glob('*/codex.exe') if p.is_file()]
        if installs:
            return str(max(installs, key=lambda p: p.stat().st_mtime_ns))
    for folder in os.get_exec_path():
        if folder and Path(folder).is_absolute() and Path(folder).resolve() != Path.cwd():
            f = Path(folder) / exe
            if f.is_file() and os.access(f, os.X_OK):
                return str(f)
    raise Problem('未找到 Codex CLI。请先打开 Codex 桌面版，或将 codex.exe 加入 PATH。', 503)


class Codex:
    """One short-lived stdio client per operation. No turn/start or thread/resume."""
    def __init__(self):
        self.seq = 0
        self.inbox = queue.Queue()
        env = dict(os.environ)
        for k in ('CODEX_THREAD_ID', 'CODEX_BRIDGE_TOKEN', 'CODEX_TURN_ID'):
            env.pop(k, None)
        self.proc = subprocess.Popen([find_codex(), 'app-server', '--stdio'], env=env, cwd=str(Path(__file__).resolve().parent),
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        threading.Thread(target=self._read, daemon=True).start()

    def _read(self):
        try:
            for line in self.proc.stdout:
                obj = json.loads(line)
                if 'method' not in obj and 'id' in obj:
                    self.inbox.put(obj)
        except (ValueError, OSError):
            pass
        finally:
            self.inbox.put(None)

    def _write(self, obj):
        self.proc.stdin.write(json.dumps(obj, ensure_ascii=False).encode('utf8') + b'\n')
        self.proc.stdin.flush()

    def call(self, method, **params):
        self.seq += 1
        self._write({'method': method, 'id': self.seq, 'params': params})
        try:
            reply = self.inbox.get(timeout=12)
        except queue.Empty:
            raise Problem(f'Codex 接口超时：{method}。请检查客户端。', 504) from None
        if not reply or reply.get('id') != self.seq:
            raise Problem('无法连接本机 Codex App Server。请检查 CLI 版本和登录状态。', 503)
        if 'error' in reply:
            code = reply['error'].get('code', '?')
            raise Problem(f'Codex 拒绝 {method}（{code}），请检查版本、队列或对话状态。', 502)
        return reply['result']

    def __enter__(self):
        try:
            self.call('initialize', clientInfo={'name':'local_codex_bridge','version':'8.9.0-rc.4'},
                      capabilities={'experimentalApi': True})
            self._write({'method':'initialized'})
            return self
        except BaseException:
            self.close()
            raise

    def __exit__(self, *unused):
        self.close()

    def close(self):
        try:
            self.proc.stdin.close()
        except OSError:
            pass
        try:
            self.proc.wait(timeout=2)
        except subprocess.TimeoutExpired:
            self.proc.kill()
            self.proc.wait()
        self.proc.stdout.close()

    def candidates(self, query='', cursor=None, exact=None, ids=None):
        args = dict(sourceKinds=SOURCES, archived=False, currentAccountOnly=True,
                    modelProviders=[], sortKey='updated_at', useStateDbOnly=True, limit=45)
        if ids:args['includedThreadIds']=ids
        elif exact:
            args['includedThreadIds'] = [exact]
        elif query:
            args['searchTerm'] = query
        if cursor:
            args['cursor'] = cursor
        page = self.call('thread/list', **args)
        found = []
        for t in page['data']:
            if (t.get('parentThreadId') or t.get('ephemeral') or t.get('source') not in SOURCES
                    or t.get('canAcceptDirectInput') is False or (exact and t['id'] != exact)):
                continue
            name = ' '.join((t.get('name') or t.get('preview') or '未命名对话').split())[:90]
            found.append({'id': t['id'], 'name':name, 'cwd': t.get('cwd') or '',
                          'time': t.get('updatedAt',0)})
        return found, page.get('nextCursor')

    def verify(self, tid, expected_cwd=None):
        rows = self.candidates(exact=tid)[0]
        if rows and expected_cwd is not None and os.path.normcase(rows[0]['cwd'])!=os.path.normcase(expected_cwd):
            raise Problem('会话工作目录已变化。请重新确认绑定。', 409)
        if not rows:
            raise Problem('对话不在当前账号可用的本地列表中，可能已归档或已切换账号。', 409)

    def resolve(self, tid, cid, allow_reply, *, classify=None):
        # A different local process may report an ongoing turn as interrupted.
        # Never infer live/busy state simply from an independent reader.
        cursor = None
        for _ in range(5):
            batch = self.call('thread/queue/list', threadId=tid, limit=50, cursor=cursor)
            if any(x.get('clientUserMessageId') == cid for x in batch['data']):
                return {'status': 'queued'}
            cursor = batch.get('nextCursor')
            if not cursor:
                break
        cursor = None
        for _ in range(4):
            page = self.call('thread/turns/list', threadId=tid, itemsView='summary',
                             sortDirection='desc', limit=8, cursor=cursor)
            for turn in page['data']:
                inputs = [x for x in turn['items'] if x['type'] == 'userMessage']
                if not any(x.get('clientId') == cid for x in inputs):
                    continue
                if classify is not None:
                    # Planner-only evidence, without transcript or raw exception contents.
                    state=turn['status'];end=turn.get('completedAt')
                    terminal=state in ('completed','interrupted','failed') and type(end)==int and end>0
                    kind,reason=classify(turn)
                    # A turn ID alone confirms acceptance, not model activity.
                    progress=('agentMessage','commandExecution','mcpToolCall','fileChange','dynamicToolCall','webSearch','imageGeneration','collabAgentToolCall','imageView')
                    activity=any(x.get('type') in progress for x in turn['items'])
                    if not activity and not terminal and turn.get('id') and turn.get('itemsView')=='summary':
                        try:
                            items=self.call('thread/items/list',threadId=tid,limit=8,sortDirection='desc',
                                            deferOutput={'commandExecution':True,'mcpToolCall':True})
                            activity=any(e.get('turnId')==turn['id'] and e['item'].get('type') in progress for e in items['data'])
                        except (Problem,OSError,KeyError,ValueError,TypeError,AttributeError):pass
                    return dict(status=state if terminal else 'seen',turnStartedAt=turn.get('startedAt'),activity=activity,
                                turnId=turn.get('id'),turnStatus=state if terminal else 'unconfirmed',
                                terminal=terminal,errorClass=kind,errorReason=reason)
                if turn['status'] != 'completed':
                    return {'status': 'failed' if turn['status'] == 'failed' else 'seen'}
                result = {'status':'completed'}
                if allow_reply and len(inputs) == 1:
                    finals = [x for x in turn['items'] if x['type'] == 'agentMessage'
                              and x.get('phase') == 'final_answer' and not x.get('delivery')]
                    if finals:
                        result['reply'] = finals[-1]['text']
                return result
            cursor = page.get('nextCursor')
            if not cursor:
                break
        return {'status':'unconfirmed'}


@dataclass
class Receipt:
    client_id: str
    digest: bytes
    state: str = 'unconfirmed'
    stamp: str = field(default_factory=lambda: time.strftime('%H:%M:%S'))
    created: float = field(default_factory=time.time)
    next_check: float = 0
    delay: float = 1.5
    reading: bool = False
    result: dict = field(default_factory=dict)


@dataclass
class Binding:
    thread: dict
    replies: bool
    history: bool = False
    key: str = field(default_factory=lambda: secrets.token_urlsafe(32), repr=False)
    rows: dict = field(default_factory=dict)
    last_post: float = 0


class Bridge:
    def __init__(self):
        self.slots = {}
        self.journal = None
        self.clients=threading.BoundedSemaphore(24)
        self.lock = threading.RLock()
        self.signal=threading.Condition(self.lock)
        self.server = None
        self.tasks = threading.BoundedSemaphore(4)
        self.streams = threading.BoundedSemaphore(3)

    def bind(self, alias, thread, replies=False, history=False):
        if not re.fullmatch(ALIAS, alias):
            raise Problem('别名以小写英文字母开头，可含小写字母、数字、_ 和 -，最多 32 位。')
        with self.lock:
            if alias in self.slots or any(b.thread['id']==thread['id'] for b in self.slots.values()):
                raise Problem('别名或会话已绑定。如需更改，请先解绑。')
            self.slots[alias] = Binding(thread, replies or history, history)

    def remove(self, alias):
        with self.lock:
            self.slots.pop(alias, None)

    def start(self, port=PORT):
        with self.lock:
            if not self.slots:
                raise Problem('请先绑定至少一个对话。')
            if self.server is not None:
                return
            srv = LocalServer(('127.0.0.1',port), Handler)
            srv.bridge = self
            self.server = srv
            threading.Thread(target=srv.serve_forever, kwargs={'poll_interval':0.1}, daemon=True).start()

    def stop(self):
        with self.lock:
            srv, self.server = self.server, None
            self.signal.notify_all()
            for b in self.slots.values():
                b.key = secrets.token_urlsafe(32)
        if srv:
            srv.shutdown()
            srv.server_close()

    def authorize(self, alias, key, server):
        with self.lock:
            b = self.slots.get(alias)
            if not b or not server or server is not self.server or not hmac.compare_digest(b.key, key):
                raise Problem('未授权。请检查别名和本次启动后的密钥。', 401)
            return b

    def check(self,alias,key,server):
        b=self.authorize(alias,key,server)
        if not self.tasks.acquire(False):raise Problem('桥接正忙。',429)
        try:
            with Codex() as c:c.verify(b.thread['id'],b.thread['cwd'])
            self.authorize(alias,key,server)
            return {'apiVersion':'1','alias':alias,'kind':'target','verified':True,'execution':'unknown',
                    'scope':'history' if b.history else 'reply' if b.replies else 'send',
                    'waitMaxSeconds':20,'retentionSeconds':604800 if self.journal else None}
        finally:self.tasks.release()

    def handle(self,alias,key,server,req,text=None,wait=0):
        b=self.authorize(alias,key,server)
        try:
            if not isinstance(req,str) or str(uuid.UUID(req))!=req:raise ValueError()
        except ValueError:raise Problem('requestId 必须是小写标准 UUID。') from None
        if wait and not self.clients.acquire(False):raise Problem('等待名额已满，请稍后使用同一编号查询。',429)
        try:
            return self._act(b,alias,key,server,req,text,wait)
        finally:
            if wait:self.clients.release()

    def _act(self,b,alias,key,server,req,text,wait):
        digest=None;bucket=None;fresh=False
        if self.journal:
            from delivery import scope
            bucket=scope(alias,b)
        if text is not None:
            parts=check_inputs(text,b.thread['cwd'],Problem)
            digest=hashlib.sha256(json.dumps(parts,sort_keys=True,ensure_ascii=False).encode('utf8')).digest()
        deadline=time.monotonic()+wait
        with self.signal:
            self.authorize(alias,key,server)
            row=b.rows.get(req)
            if row and self.journal and time.time()-row.created>=604800:
                b.rows.pop(req);row=None
            if row is None:
                if self.journal:row,fresh=self.journal.fetch(bucket,req,digest)
                else:
                    if digest is None:raise Problem('本次绑定没有这条回执。',404)
                    if time.monotonic()-b.last_post<2:raise Problem('请间隔 2 秒投递。',429)
                    b.last_post=time.monotonic();row=Receipt(str(uuid.uuid4()),digest,'submitting');fresh=True
                b.rows[req]=row
                if self.journal and len(b.rows)>512:
                    victim=next((k for k,v in b.rows.items() if k!=req and v.state!='submitting' and not v.reading),None)
                    if victim:b.rows.pop(victim)
            if digest is not None and not fresh:
                if row.digest!=digest:raise Problem('同一 requestId 不能换用不同正文。',409)
                return dict(row.result,requestId=req,status=row.state,duplicate=True)
        if fresh:
            attempted=False
            try:
                if not self.tasks.acquire(False):raise Problem('桥接正忙，请稍后使用同一编号重试。',429)
                try:
                    with Codex() as c:
                        c.verify(b.thread['id'],b.thread['cwd'])
                        self.authorize(alias,key,server);attempted=True
                        result=c.call('thread/queue/add',threadId=b.thread['id'],input=parts,clientUserMessageId=row.client_id)
                        if result['queuedSubmission']['clientUserMessageId']!=row.client_id:raise ValueError()
                finally:self.tasks.release()
            except Exception as ex:
                with self.signal:
                    row.state='unconfirmed';self.signal.notify_all()
                    if not attempted:b.rows.pop(req,None)
                    if self.journal:self.journal.update(bucket,req,row,drop=not attempted)
                if attempted:raise Problem('投递结果待核对，请仅查询原 requestId。',502) from ex
                raise
            with self.signal:
                row.state='queued';row.next_check=time.monotonic()+1
                self.signal.notify_all()
                if self.journal:self.journal.update(bucket,req,row)
                self.authorize(alias,key,server)
                return {'requestId':req,'status':row.state}
        # A request has one reader, even with many concurrent clients. No observer = no polling.
        while True:
            with self.signal:
                self.authorize(alias,key,server)
                if b.rows.get(req) is not row:raise Problem('请重新查询原编号。',409)
                now=time.monotonic();left=deadline-now
                done=row.state in ('completed','failed')
                if done or (wait and left<=0) or (not wait and (row.next_check>now or row.reading or row.state=='submitting')):
                    return dict(row.result,requestId=req,status=row.state)
                if row.reading or row.state=='submitting' or row.next_check>now:
                    self.signal.wait(min(left, row.next_check-now if row.next_check>now else left));continue
                if not self.tasks.acquire(False):raise Problem('查询繁忙，稍后按原编号查询。',429)
                row.reading=True
            try:
                with Codex() as c:
                    c.verify(b.thread['id'],b.thread['cwd']);result=c.resolve(b.thread['id'],row.client_id,b.replies)
                with self.signal:
                    self.authorize(alias,key,server)
                    if row.state=='seen' and result['status'] in ('unconfirmed','queued'):result={'status':'seen'}
                    if result['status']=='completed' and 'reply' not in result:
                        result['reason']='no_isolated_final' if b.replies else 'send_only'
                    changed=row.state!=result['status'] or row.result!=result
                    row.delay=1.5 if changed else min(12,row.delay*1.7)
                    row.result=result;row.state=result['status'];row.next_check=time.monotonic()+row.delay
                    if self.journal and changed:self.journal.update(bucket,req,row)
                    if not wait:return dict(row.result,requestId=req,status=row.state)
            except Exception:
                with self.signal:row.next_check=time.monotonic()+2
                raise
            finally:
                self.tasks.release()
                with self.signal:row.reading=False;self.signal.notify_all()


def receipt_path(handler):
    if '?' not in handler.path:return handler.path,0
    path,query=handler.path.split('?',1)
    if '/messages/' not in path:return handler.path,0
    m=re.fullmatch(r'waitSeconds=([0-9]|1[0-9]|20)',query)
    if handler.command!='GET' or not m:raise Problem('回执等待时间为 0–20 秒。')
    return path,int(m[1])


class LocalServer(ThreadingHTTPServer):
    request_queue_size=48
    allow_reuse_address = False
    daemon_threads = True
    def server_bind(self):
        if hasattr(socket,'SO_EXCLUSIVEADDRUSE'):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()
    def get_request(self):
        sock, addr = super().get_request()
        sock.settimeout(5)
        return sock, addr
    def handle_error(self,*args):
        pass


class Handler(BaseHTTPRequestHandler):
    server_version = 'CodexBridge'
    sys_version = ''
    def log_message(self,*args):
        pass

    def send_json(self, code, data):
        body = json.dumps(data,ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type','application/json; charset=utf-8')
        if code==429:self.send_header('Retry-After','2')
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Connection','close')
        self.end_headers()
        self.wfile.write(body)

    def dispatch(self):
        try:
            self.process()
        except Problem as p:
            self.send_json(p.status, {'error':str(p)})
        except (TimeoutError, ConnectionError):
            return
        except Exception:
            self.send_json(500, {'error':'本地接口异常，请在 Codex 中核对后再试。'})

    do_POST = do_GET = dispatch

    def static(self):
        table={'/':('index.html','text/html; charset=utf-8'),'/app.js':('app.js','application/javascript; charset=utf-8'),'/style.css':('style.css','text/css; charset=utf-8')}
        table.update({'/icons.js':('icons.js','application/javascript; charset=utf-8')})
        name,mime=table[self.path];raw=(Path(__file__).parent/'ui'/name).read_bytes()
        self.send_response(200)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(raw)))
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
        self.send_header('X-Frame-Options','DENY');self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','no-referrer');self.end_headers();self.wfile.write(raw)

    def process(self):
        host=f'127.0.0.1:{self.server.server_port}'
        if (self.headers.get_all('Host') != [host] or 'Transfer-Encoding' in self.headers or
                self.headers.get_all('Origin',[]) not in ([],['http://'+host]) or
                self.headers.get('Sec-Fetch-Site','none') not in ('none','same-origin')):
            raise Problem('仅支持本机接口和同源网页。',403)
        if self.command=='GET' and self.path in ('/','/app.js','/style.css','/icons.js'):
            return self.static()
        path,wait=receipt_path(self)
        route = ROUTE.fullmatch(path)
        check=re.fullmatch(rf'/v1/targets/({ALIAS})/check',path)
        parsed=urlsplit(self.path)
        hist=re.fullmatch(rf'/v1/targets/({ALIAS})/(history|events)',parsed.path)
        if not (((hist or check) and self.command=='GET') or (route and bool(route[2])==(self.command=='GET'))):
            raise Problem('接口不存在。',404)
        alias = (check or hist or route)[1]
        auth = re.fullmatch(r'Bearer ([a-zA-Z0-9_-]{43})',self.headers.get('Authorization',''))
        if not auth or len(self.headers.get_all('Authorization',[])) != 1:
            raise Problem('需要 Bearer 密钥。',401)
        service, key = self.server.bridge, auth[1]
        b=service.authorize(alias,key,self.server)
        if check:return self.send_json(200,service.check(alias,key,self.server))
        if hist:
            if not b.history:raise Problem('此绑定未授权读取历史。请在本机面板重新绑定并勾选网页历史。',403)
            slots=service.streams if hist[2]=='events' else service.tasks
            if not slots.acquire(blocking=False):raise Problem('接口忙，请稍后重试。',429)
            try:
                cursor=parse_qs(parsed.query).get('cursor',[None])[0]
                if cursor and len(cursor)>2048:raise Problem('游标无效。')
                with Codex() as c:
                    if hist[2]=='events':return self.stream(service,alias,key,c,b)
                    data=snapshot(c,b,cursor)
                    service.authorize(alias,key,self.server)
                    self.send_json(200,data)
                return
            finally:slots.release()
        req=route[2];text=None
        if self.command=='POST':
            if self.headers.get_content_type() != 'application/json':
                raise Problem('需要 Content-Type: application/json。',415)
            values = self.headers.get_all('Content-Length',[])
            if len(values)!=1 or not re.fullmatch('[0-9]{1,8}',values[0]) or int(values[0])>12*1024*1024:
                raise Problem('请求体长度无效或超过 12 MiB。',413)
            try:
                obj = json.loads(self.rfile.read(int(values[0])).decode('utf-8-sig'))
            except (ValueError, RecursionError):
                raise Problem('请求体需为 UTF-8 JSON。') from None
            if not isinstance(obj,dict) or set(obj) not in ({'text','requestId'},{'input','requestId'}):
                raise Problem('需要 requestId 和 text 或 input。')
            req=obj['requestId'];text=obj.get('text',obj.get('input'))
            if not isinstance(text, str if 'text' in obj else list):raise Problem('需要有效的文本或输入数组。')
        result = service.handle(alias,key,self.server,req,text,wait)
        self.send_json(202 if text is not None else 200,result)

    def stream(self,service,alias,key,c,b):
        self.send_response(200);self.send_header('Content-Type','text/event-stream; charset=utf-8')
        self.send_header('Cache-Control','no-store');self.send_header('Connection','close');self.end_headers()
        last=None;delay=2
        try:
            for _ in range(20):
                service.authorize(alias,key,self.server)
                data=json.dumps(snapshot(c,b),ensure_ascii=False,separators=(',',':')).encode('utf-8')
                service.authorize(alias,key,self.server)
                sig=hashlib.sha256(data).digest()
                self.wfile.write(b'data: '+data+b'\n\n' if last!=sig else b': alive\n\n');self.wfile.flush()
                delay=2 if last!=sig else min(12,delay*1.6);last=sig
                time.sleep(delay)
        except (OSError,Problem,KeyError,ValueError):return
