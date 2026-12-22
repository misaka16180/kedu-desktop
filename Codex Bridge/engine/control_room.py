"""Local workbench only: process identities, queue counts and a reversible dispatch gate."""
import ctypes as ct
from ctypes import wintypes as w
from contextlib import closing
import json, os, sqlite3, time, hashlib
from functools import lru_cache
from pathlib import Path
from bridge_core import Problem
from runtime import replace, Lease

k=ct.WinDLL('kernel32',use_last_error=True)
k.OpenProcess.argtypes=[w.DWORD,w.BOOL,w.DWORD]
k.OpenProcess.restype=w.HANDLE
k.CloseHandle.argtypes=[w.HANDLE]
k.GetProcessTimes.argtypes=[w.HANDLE]+[ct.POINTER(ct.c_ulonglong)]*4
k.GetExitCodeProcess.argtypes=[w.HANDLE,ct.POINTER(w.DWORD)]
class Memory(ct.Structure):
    _fields_=[('size',w.DWORD),('faults',w.DWORD)]+[(x,ct.c_size_t) for x in ('peak','working','a','b','c','d','e','f')]
mem=ct.WinDLL('psapi').GetProcessMemoryInfo
mem.argtypes=[w.HANDLE,ct.POINTER(Memory),w.DWORD]

def process(pid,born=None):
    if type(pid)!=int or not 0<pid<2**32:return None
    handle=k.OpenProcess(0x1000,False,pid)
    if not handle:return None
    try:
        status=w.DWORD()
        if not k.GetExitCodeProcess(handle,ct.byref(status)) or status.value!=259:return None
        times=[ct.c_ulonglong() for i in range(4)]
        if not k.GetProcessTimes(handle,*[ct.byref(v) for v in times]):return None
        start=times[0].value
        if born is not None and str(start)!=born:return None
        info=Memory(size=ct.sizeof(Memory))
        return dict(pid=pid,born=str(start),start=int(start/1e7-11644473600),
                    cpu=(times[2].value+times[3].value)/1e7,
                    mb=round(info.working/1048576,1) if mem(handle,ct.byref(info),info.size) else None)
    finally:k.CloseHandle(handle)

def register(folder,name,pid=None):
    try:
        item=process(pid or os.getpid())
        if item:replace(Path(folder)/(name+'.process.json'),json.dumps(dict(pid=item['pid'],born=item['born'])).encode())
    except OSError:pass

def identity(path):
    try:
        r=json.loads(path.read_bytes())
        if isinstance(r['born'],str):return process(r['pid'],r['born'])
    except (KeyError,TypeError,OSError,ValueError):pass

def locked(path):
    if not path.exists():return False
    # Only observe an existing byte lock; never acquire it (would race a cold start).
    import msvcrt
    f=ct.WinDLL('kernel32',use_last_error=True).ReadFile
    f.argtypes=[w.HANDLE,w.LPVOID,w.DWORD,ct.POINTER(w.DWORD),w.LPVOID]
    with path.open('rb',buffering=0) as handle:
        buf=ct.create_string_buffer(1)
        if f(msvcrt.get_osfhandle(handle.fileno()),buf,1,ct.byref(w.DWORD()),None):return False
        if ct.get_last_error()==33:return True
        raise OSError('lock status unavailable')

def held(db):
    return db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='control40'").fetchone() is not None and bool(db.execute("SELECT 1 FROM control40 WHERE name='hold'").fetchone())

def reference(key):
    return hashlib.sha256(key.encode()).hexdigest()

# Only pass fixed labels to the device overview; no user-provided strings or thread identity.
def explain(state,note):
    if state=='skipped':
        reasons=[
           (('已有新轮次','已有更新轮次','轮次已变','终态已变化','当前轮次与原轮次'),'原会话有了新进展，未重复发送'),
           (('保护状态','线路','模型'),'线路或模型已变化'),
           (('已有安排','已有排班','已有守护'),'已有其他安排，未重复投递'),
           (('30 分钟','12 次','尝试过','已处理','连锁'),'触发防重复或频率限制'),
           (('单一用户','用户消息'),'原轮次的消息不符合续跑条件'),
           (('未确认原轮','限额'),'未确认是额度中断'),
           (('规则变化','过期'),'规则已变化或任务已过期'),
           (('回执','待确认'),'之前的投递仍待确认')]
        return next((reason for words,reason in reasons if any(w in note for w in words)),'未满足发送条件，查看详情')
    if state in ('ready','waiting'):
        if any(w in note for w in ('须高于','余量','额度','重置')):return '等待额度恢复，到时再检查'
        if '网络' in note or '重连' in note:return '等待客户端重新连接'
        if '渠道' in note:return '按渠道给出的时间等待'
        if '无法核验' in note:return '暂时无法核实，稍后重试'
        return '到时会再次检查发送条件'
    return {'failed':'本轮执行失败，查看错误原因','unknown':'尚未确认是否送达，请核对回执',
      'seen':'原会话已收到消息','queued':'已入队，等待原会话接收','completed':'对应轮次已结束',
      'expired':'已过最晚时间，没有发送','cancelled':'已撤销这次安排','notified':'已发出本机提醒',
      'interrupted':'本轮已中断，查看详情','paused':'此项已暂停'}.get(state,'查看任务详情')

@lru_cache(maxsize=32)
def _label(body):
    from runtime import protect
    try:
        item=json.loads(protect(body,True))
        mode=item.get('mode')
        if mode=='auto':
            kind='网络续跑' if item['target'].get('cause')=='network' else '额度续跑'
        else:kind={'guard':'限额续跑','message':'定时消息','notify':'额度提醒'}.get(mode,'排班任务')
        return kind,explain(item['state'],item.get('note') or '')
    except (OSError,ValueError,TypeError,KeyError,AttributeError):
        return '排班任务','详情暂不可用'

def entry(row):
    key,at,state,body=row
    title,reason=_label(body)
    return dict(ref=reference(key),at=at,state=state,label=title,reason=reason)

def plan(root,now):
    folder=root/'planner'
    path=folder/'schedule.db'
    record=dict(worker=False,watch=False,held=False,old=False,counts={},events=[],due=None,upcoming=[])
    if not path.exists():return record
    with closing(sqlite3.connect(path.as_uri()+'?mode=ro',uri=True,timeout=.2)) as db:
        db.execute('BEGIN')
        record['held']=held(db)
        record['watch']=bool(db.execute("SELECT 1 FROM policies WHERE enabled=1 LIMIT 1").fetchone())
        stats=db.execute("SELECT state,count(*) FROM jobs WHERE state IN ('ready','waiting','paused') OR (due>? AND due<=?) GROUP BY state",(now-86400,now))
        record['counts']=dict(stats)
        record['upcoming']=[entry(row) for row in db.execute("SELECT id,due,state,body FROM jobs WHERE state IN ('ready','waiting') ORDER BY due,rowid LIMIT 3")]
        if record['upcoming']:record['due']=record['upcoming'][0]['at']
        # Aggregate across every row, but decode only the selected time slice on demand.
        record['events']=[entry(r) for r in db.execute("SELECT id,due,state,body FROM jobs WHERE state NOT IN ('ready','waiting','paused') AND due>? AND due<=? ORDER BY due DESC,rowid DESC LIMIT 3",(now-86400,now))]
        record['series']=[{} for _ in range(24)]
        for i,state,n in db.execute("SELECT CAST((?-due)/3600 AS INTEGER),state,count(*) FROM jobs WHERE state NOT IN ('ready','waiting','paused') AND due>? AND due<=? GROUP BY 1,2",(now,now-86400,now)):
            if 0<=i<24:record['series'][23-i][state]=n
    for role in ('worker',):
        record[role]=locked(folder/(role+'.lock'))
        if record[role]:record[role+'Info']=identity(folder/(role+'.process.json'))
    record['spacing']=record['worker'] and locked(folder/'spacing60.lock')
    record['dynamic']=record['worker'] and locked(folder/'dynamic70.lock')
    record['wake']=record['worker'] and locked(folder/'wake61.lock')
    record['old']=record['worker'] and not locked(folder/'control40.lock')
    return record

def timeline(root,args):
    path=root/'planner'/'schedule.db'
    end=args.get('end')
    span=args.get('hours')
    kind=args.get('filter')
    offset=args.get('offset',0)
    groups={'all':(), 'done':('completed',),'skip':('skipped',),'receipt':('queued','seen'),'review':('unknown','interrupted','failed'),'other':('expired','cancelled','notified')}
    if not (type(end)==int and int(time.time())-90000<=end<=time.time()+5 and type(span)==int and span in (1,6,12,24) and
            isinstance(kind,str) and kind in groups and type(offset)==int and 0<=offset<=100000):
        raise Problem('时段已过期，请刷新后再试。')
    if not path.exists():return dict(total=0,rows=[])
    expr="state NOT IN ('ready','waiting','paused') AND due>? AND due<=?"
    params=[end-span*3600,end]
    if groups[kind]:
        expr+=' AND state IN ('+','.join('?' for _ in groups[kind])+')'
        params.extend(groups[kind])
    with closing(sqlite3.connect(path.as_uri()+'?mode=ro',uri=True,timeout=.5)) as db:
        db.execute('BEGIN')
        total=db.execute('SELECT count(*) FROM jobs WHERE '+expr,params).fetchone()[0]
        rows=[entry(r) for r in db.execute('SELECT id,due,state,body FROM jobs WHERE '+expr+' ORDER BY due DESC,rowid DESC LIMIT 10 OFFSET ?',params+[offset])]
        return dict(total=total,rows=rows)

def control(root,action):
    from doorbell import ring
    from planner_trigger import launch
    folder=root/'planner';path=folder/'schedule.db'
    if action not in ('hold','resume','start') or not path.is_file():raise Problem('没有可管理的排班，请先设置。')
    with closing(sqlite3.connect(path.as_uri()+'?mode=rw',uri=True,timeout=2)) as db,db:
        db.execute('BEGIN IMMEDIATE')
        if locked(folder/'worker.lock') and not locked(folder/'control40.lock'):
            raise Problem('旧版后台仍在运行。请先在「额度与排班 → 自动续跑」核对并切换后台。')
        if held(db)!=(action=='resume'):raise Problem('托管状态已改变，请刷新。')
        if action=='hold':
            db.execute('CREATE TABLE IF NOT EXISTS control40 (name TEXT PRIMARY KEY)')
            db.execute("INSERT INTO control40 VALUES ('hold')")
        elif action=='resume':db.execute("DELETE FROM control40 WHERE name='hold'")
        elif locked(folder/'worker.lock'):raise Problem('后台已运行。')
    ring(folder,'plan');ring(folder,'changed')
    if action!='hold':launch(root)

class Controller:
    def __init__(self,root):
        self.root=root;self.host=None;self.tray=False
    def snapshot(self):
        from reception import service_status
        now=int(time.time())
        try:queue=plan(self.root,now)
        except (OSError,sqlite3.Error,ValueError,TypeError):queue=None
        service='unknown';owner=None;age=None
        try:
            r=json.loads((self.root/'runtime.json').read_bytes())
            age=round(abs(time.time()-r['time']),1)
            if age<6:
                service='running' if r['status'].startswith('已运行') else 'idle' if '未启用' in r['status'] else 'error'
                if r.get('born'):owner=process(r.get('pid'),r['born'])
            else:service='stale'
        except (ValueError,OSError,TypeError,KeyError,AttributeError):pass
        return dict(now=now,queue=queue,desktop=process(os.getpid()),host=process(self.host),owner=owner,
                    cores=os.cpu_count() or 1,service=service,age=age,agents=service_status(self.root),tray=self.tray,
                    follow=(self.root/'tray-on-load').is_file())
    def handle(self,op,args):
        if op=='timeline':return timeline(self.root,args)
        if op=='control':
            action=args.get('action')
            if args.get('confirmed') is not True:raise Problem('请先确认操作。')
            if action=='follow':replace(self.root/'tray-on-load',b'1')
            elif action=='unfollow':(self.root/'tray-on-load').unlink(missing_ok=True)
            else:control(self.root,action)
        return self.snapshot()
