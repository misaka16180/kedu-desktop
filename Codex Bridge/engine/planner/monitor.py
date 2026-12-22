"""Directory notifications are hints. The failed turn determines which quota source applies."""
import ctypes as ct,struct,time,re
from ctypes import wintypes as w
from doorbell import k,ring
from policy import applies,effective
from signals import threads,latest,quota
from bridge_core import Codex,Problem
from usage import observe

class Over(ct.Structure):
    _fields_=[('internal',ct.c_size_t),('high',ct.c_size_t),('offset',ct.c_uint64),('event',w.HANDLE)]

k.CreateFileW.argtypes=[w.LPCWSTR,w.DWORD,w.DWORD,w.LPVOID,w.DWORD,w.DWORD,w.HANDLE]
k.CreateFileW.restype=w.HANDLE
k.ReadDirectoryChangesW.argtypes=[w.HANDLE,w.LPVOID,w.DWORD,w.BOOL,w.DWORD,w.LPVOID,w.LPVOID,w.LPVOID]
k.GetOverlappedResult.argtypes=[w.HANDLE,w.LPVOID,ct.POINTER(w.DWORD),w.BOOL]
k.CancelIoEx.argtypes=[w.HANDLE,w.LPVOID]
UID=r'[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}'
PAT=re.compile(r'rollout-[\dT:-]+-('+UID+r')(?:_'+UID+r')?\.jsonl$',re.I)
class Directory:
    def __init__(self,path):
        self.h=k.CreateFileW(str(path),1,7,None,3,0x42000000,None)
        if self.h==ct.c_void_p(-1).value:raise ct.WinError(ct.get_last_error())
        self.event=k.CreateEventW(None,True,False,None)
        self.buf=ct.create_string_buffer(65536);self.op=Over(event=self.event)
        try:self.arm()
        except Exception:self.close();raise
    def arm(self):
        if not self.event or not k.ReadDirectoryChangesW(self.h,self.buf,len(self.buf),True,1|2|8|16,None,ct.byref(self.op),None):raise ct.WinError(ct.get_last_error())
    def take(self):
        size=w.DWORD()
        if not k.GetOverlappedResult(self.h,ct.byref(self.op),ct.byref(size),False):raise ct.WinError(ct.get_last_error())
        data=self.buf.raw[:size.value];self.arm()
        if not data:return None
        pos=0;ids=set()
        while pos+12<=len(data):
            n,action,length=struct.unpack_from('<III',data,pos)
            m=PAT.search(data[pos+12:pos+12+length].decode('utf-16-le',errors='replace'))
            if m and action in (1,3,5):ids.add(m[1].lower())
            if not n:break
            pos+=n
        return ids
    def close(self):
        if self.h:
            if k.CancelIoEx(self.h,ct.byref(self.op)):k.GetOverlappedResult(self.h,ct.byref(self.op),ct.byref(w.DWORD()),True)
            k.CloseHandle(self.h);self.h=None
            if self.event:k.CloseHandle(self.event)

def discover(store,p,ids,known=None):
    # Startup / overflow: bounded catch-up. Normal notifications: exact changed IDs only.
    from schedule import digest,now
    if not ids and not (p['quota'] or p['network']):
        ids=[tid for tid in p['overrides'] if any(effective(p,tid)[:2])]
        if not ids:return
    from signals import external
    with Codex() as c:
        cursor=None;found=[];routes={};seen={};missed=False
        for _ in range(5):
            page=threads(c,ids,cursor=cursor)
            for row in page['data']:
                tid=row['id']
                if ids and tid not in ids or not any(effective(p,tid)[:2]):continue
                if not ids and (row.get('updatedAt') or 0)<p['since']-2:continue
                if row.get('parentThreadId'):continue
                signature=(row.get('updatedAt'),row.get('modelProvider'),row.get('model'))
                seen[tid]=signature
                if not ids and known is not None and signature[0] and known.get(tid)==signature:continue
                try:t=latest(c,row,routes)
                except (ValueError,KeyError,TypeError,OSError,RuntimeError,Problem) as e:
                    if isinstance(e,Problem) and e.status in (503,504):raise
                    seen.pop(tid,None);missed=True;continue
                if t['state']=='尚无终态':seen.pop(tid,None)
                if applies(p,t) and t['ended']+(3600 if t['cause']=='network' else 8*86400)>now():found.append(t)
            cursor=page.get('nextCursor')
            if not cursor or not ids and all((r.get('updatedAt') or 0)<p['since']-2 for r in page['data']):break
        def remember():
            if known is not None:
                if ids is None:known.clear()
                else:
                    for tid in ids:known.pop(tid,None)
                known.update(seen)
            if missed:raise ValueError('partial discovery')
        if not found:return remember()
        with store.tx() as db:
            if store.policy(db,p['account'])['version']!=p['version']:return
            found=[t for t in found if not db.execute('SELECT 1 FROM jobs WHERE id=?',('auto:'+digest(t),)).fetchone() and not store.marker(t).exists()]
        if not found:return remember()
        # Do not associate a newly observed thread with a different logged-in account.
        acct,q=quota(c,identity_only=True) if all(map(external,found)) else quota(c)
        if not acct or acct!=p['account']:raise ValueError('account not verified')
        observe(store,acct,q,False)
        for t in found:
            if store.auto_add(p,t,q):ring(store.root,'changed')
        remember()

class Monitor:
    def __init__(self,store,home):
        self.store=store;self.path=home/'sessions';self.directory=None;self.version=None;self.queue={};self.retries={};self.restart=0
        self.known={};self.sweep=float('inf')
    def close(self):
        if self.directory:self.directory.close();self.directory=None
    def schedule(self,ids):
        for tid in ids if ids is not None else [None]:
            if tid not in self.retries:self.queue.setdefault(tid,time.time()+8)
        if len(self.queue)>500:
            self.queue={None:min(self.queue.values())};self.retries.clear()
    def status(self,note):
        from schedule import seal
        with self.store.tx() as db:
            db.execute('REPLACE INTO accountprefs VALUES(?,?)',('monitor',seal(dict(version=self.version,note=note,at=int(time.time()),nextSweep=int(self.sweep) if self.sweep!=float("inf") else None))))
        ring(self.store.root,'changed')
    def setup(self,p):
        if self.version!=p['version']:
            self.close();self.version=p['version'];self.queue.clear();self.retries.clear();self.restart=0
            self.known.clear()
            self.sweep=time.time()+300 if p['enabled'] else float('inf')
        if not p['enabled']:return
        if not self.directory and time.time()>=self.restart:
            try:
                self.directory=Directory(self.path);self.restart=0;self.queue[None]=time.time()+1
                self.status('监听中')
            except OSError:self.problem()
        if time.time()>=self.sweep:
            self.sweep=time.time()+300
            self.queue.setdefault(None,time.time())
    def problem(self):
        self.close();self.restart=time.time()+300
        self.queue.setdefault(None,time.time()+1)
        self.status('通知暂不可用，改为定时核对')
    def delay(self):return min([*self.queue.values(),self.sweep,self.restart or float('inf')])
    def check(self,p):
        ids=[k for k,v in self.queue.items() if v<=time.time()][:40]
        for k in ids:self.queue.pop(k,None)
        if not ids:return
        # No API startup at all for files outside an explicit allowlist.
        ids=[i for i in ids if i is None or any(effective(p,i)[:2])]
        if not ids:return
        try:
            if None in ids:discover(self.store,p,None,self.known)
            real=[i for i in ids if i]
            if real:discover(self.store,p,real,self.known)
            retry=any(k in self.retries for k in ids)
            for k in ids:self.retries.pop(k,None)
            if (retry or None in ids) and not self.retries:
                self.status('监听中' if self.directory else '通知暂不可用，改为定时核对')
        except Exception:
            for k in ids:
                n=self.retries.get(k,0)
                if n<3:
                    self.queue[k]=time.time()+(60,300,900)[n];self.retries[k]=n+1
                    if n==0:self.status('监听中 · 有待核验的变更')
                else:
                    self.queue[k]=time.time()+900
                    self.status('部分变更暂未核实，将自动重试')

