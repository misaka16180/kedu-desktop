from pathlib import Path
import os,sys,subprocess,threading,json,uuid,secrets,hashlib,time,ctypes,webbrowser
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
from runtime import Runtime,Settings,Lease,protect,replace
from bridge_core import Codex,Bridge,Problem,PORT,Binding,Receipt
from messages import snapshot,check_inputs

from control_room import Controller

class Conversations:
    """Private, in-process settings and chat API. Never mounted on the HTTP server."""
    def __init__(self,root):
        self.cfg=Settings(root); self.lock=threading.RLock();self.chats={};self.ui=self.cfg.root/'favorites.bin';self.readlock=threading.Lock();self.session=None;self.revision=None;self.creation_lock=threading.Lock()
        self.center=Controller(self.cfg.root)
        self.pins=[]
        if self.ui.exists():
            try:self.pins=json.loads(protect(self.ui.read_bytes(),True))[:50]
            except (OSError,ValueError):pass
    @contextmanager
    def reader(self):
        with self.readlock:
            try:
                if not self.session:self.session=Codex().__enter__()
                yield self.session
            except Exception:
                if self.session:self.session.close();self.session=None
                raise
    def close(self):
        if self.session:self.session.close();self.session=None
    def find(self,c,tid):
        rows,_=c.candidates(exact=str(uuid.UUID(tid)))
        if not rows:raise Problem('找不到这个本地会话，请确认是否归档或切换了账号。')
        return rows[0]
    def summary(self):
        from reception import summary
        with self.lock:
            b,enabled=self.cfg.read()
            return {'reception':summary(self.cfg.root),'running':self.cfg.status().startswith('已运行'),'status':self.cfg.status(),'enabled':enabled,'pins':self.pins,
                'targets':[{'alias':a,'id':x.thread['id'],'name':x.thread['name'],'cwd':x.thread['cwd'],'scope':'history' if x.history else 'reply' if x.replies else 'send'} for a,x in b.slots.items()]}
    def run(self,op,args):
        tid=args.get('id','');alias=args.get('alias','')
        if op in ('overview','control','timeline'):return self.center.handle(op,args)
        if op=='trayReady':self.center.tray=True;return True
        if op in ('dmView','dmSend','dmCancel','dmNudge'):
            from direct_mail import Direct
            with self.reader() as c:return Direct(self.cfg.root).run(c,op,args)
        if op in ('childRequestInfo','childPreview','childRequest','childRequestStatus'):
            from child_requests import ChildRequests
            with self.creation_lock:return ChildRequests(self.cfg.root).run(op,args)
        if op in ('agents','tree','childHistory','simulate','routeCreate','routeEdit','routeKey','routeSwitch','routeRemove'):
            from reception import Inbox
            return Inbox(self.cfg.root).control(op,args)
        if op=='state':return self.summary()
        if op=='list':
            q=args.get('query','').strip()[:180];cursor=args.get('cursor');exact=None
            if q.startswith('codex://threads/'):q=q[16:].strip('/')
            try:exact=str(uuid.UUID(q))
            except ValueError:pass
            with self.reader() as c:
                rows,nextpage=c.candidates(q,cursor,exact)
                if not cursor and not q and self.pins:
                    missing=[k for k in self.pins if k not in {r['id'] for r in rows}]
                    if missing:
                        extra,_=c.candidates(ids=missing);rows+=extra
            return {'items':rows,'cursor':nextpage}
        if op=='pin':
            with self.lock:
                nid=str(uuid.UUID(tid));self.pins=[k for k in self.pins if k!=nid] if nid in self.pins else [nid]+self.pins[:49]
                replace(self.ui,protect(json.dumps(self.pins).encode()));return self.pins
        if op in ('history','send','delivery'):
            with self.reader() as c:
                if tid not in self.chats:self.chats[tid]=Binding(self.find(c,tid),True,True)
                chat=self.chats[tid]
                if op=='history':
                    data=snapshot(c,chat,args.get('cursor'));data['thread']=chat.thread
                    return data
                c.verify(tid,chat.thread['cwd'])
                if op=='delivery':
                    from signals import failure_info
                    row=chat.rows.get(args.get('requestId'))
                    if not row:raise Problem('本次工作台没有这个投递编号，请在会话历史中核对。')
                    result=c.resolve(tid,row.client_id,False,classify=failure_info)
                    if result.get('status')!='unconfirmed':row.state=result['status']
                    return result
                parts=check_inputs(args.get('input'),chat.thread['cwd'],Problem)
                if len(json.dumps(parts,ensure_ascii=False).encode())>12582912:raise Problem('消息超过 12 MiB，请减少附件。')
                req=str(uuid.UUID(args.get('requestId','')));digest=hashlib.sha256(json.dumps(parts).encode()).digest()
                if req in chat.rows:
                    if digest!=chat.rows[req].digest:raise Problem('同一请求不能更改内容。')
                    return {'requestId':req,'status':chat.rows[req].state,'duplicate':True}
                row=chat.rows[req]=Receipt(str(uuid.uuid4()),digest)
                try:
                    response=c.call('thread/queue/add',threadId=tid,input=parts,clientUserMessageId=row.client_id)
                    if response['queuedSubmission']['clientUserMessageId']!=row.client_id:raise ValueError()
                except Exception:raise Problem('未能确认投递结果，请先查看队列和历史。',502)
                row.state='queued';return {'requestId':req,'status':'queued'}
        with self.lock:
            b,on=self.cfg.read()
            if op=='bind':
                scope=args.get('scope'); assert scope in ('send','reply','history')
                with self.reader() as c:thread=self.find(c,tid)
                b.bind(alias,thread,scope!='send',scope=='history')
                if args.get('enable') is True:on=True
            elif op=='switch':
                if not b.slots:raise Problem('请先绑定需要开放的会话。')
                on=args.get('enabled') is True
                if not on:
                    for x in b.slots.values():x.key=secrets.token_urlsafe(32)
            elif op in ('remove','rotate','key','web'):
                x=b.slots.get(alias)
                if not x or x.thread['id']!=tid:raise Problem('绑定已变化，请刷新。')
                if op=='remove':b.remove(alias);on=bool(b.slots and on)
                if op=='rotate':x.key=secrets.token_urlsafe(32)
                if op=='key':
                    if not on:raise Problem('启用外部接入后才能复制密钥。')
                    return x.key
                if op=='web':
                    if not x.history or not on or not self.cfg.status().startswith('已运行'):raise Problem('请确认已启用历史权限，且服务在运行。')
                    webbrowser.open(f'http://127.0.0.1:{PORT}/#{alias}');return True
            else:raise Problem('未知请求。')
            self.cfg.save(b,on);return self.summary()

