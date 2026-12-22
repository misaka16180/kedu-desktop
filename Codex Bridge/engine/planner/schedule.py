"""Single-shot, account-bound dispatch. Only an acknowledged user draft can become ready."""
import secrets,os,hashlib,json,sqlite3,time,uuid
from contextlib import contextmanager, closing
from pathlib import Path
from bridge_core import Codex,Problem
from runtime import protect,Lease
from doorbell import Bell,ring
from signals import threads,latest,quota,require,external
from planner_trigger import launch
from usage import observe
from windows_quota import check, recheck, keys
from control_room import held

ACTIVE=('ready','waiting','paused')
TERMINAL=('completed','failed','interrupted')
SENT=('queued','unknown','seen')+TERMINAL
def now():return int(time.time())
def seal(d):return protect(json.dumps(d,ensure_ascii=False).encode())
def read(r):
    j=json.loads(protect(r[0],True))
    return j
def digest(t):
    return hashlib.sha256((t['id']+':'+str(t['turn'])).encode()).hexdigest()
def gate(q,limits,target):
    if external(target):return '',0
    return check(q,limits,bool(target.get('protection')),now())

def get_target(c,t,mode):
    rows=threads(c,t['id'])['data']
    require(len(rows)==1 and rows[0]['id']==t['id'],'会话已归档、不可见或不属于当前账号。')
    x=latest(c,rows[0])
    if mode!='message':
        from outcomes import check_identity,check_route
        check_identity(t,x)
    require(x['direct'] and x['provider']==t['provider'] and x['cwd']==t['cwd'],'会话环境已改变，取消投递。')
    if mode!='message':
        if mode=='auto':
            if x.get('cause')!=t.get('cause') or x.get('ended')!=t.get('ended'):
                raise Problem('原轮次的结束状态发生变化，不重复发送。',409)
            check_route(t,x)
        if t.get('protection') and t['protection']!=x.get('protection'):raise Problem('原额度保护状态已变化。',409)
        if mode=='auto':
            if not x['autoOk'] or not x['cause']:raise Problem('原轮次不再符合自动续跑条件。',409)
        elif not x['eligible']:raise Problem('原轮次已结束或不再符合限额守护条件。',409)
        if mode!='auto':require(not c.call('thread/queue/list',threadId=t['id'],limit=1)['data'],'已有消息排队，不重复续跑。')
    return x

from policy import Policy,floors,old_worker
class Store(Policy):
    def __init__(self,folder):
        self.root=Path(folder)
        self.root.mkdir(parents=True,exist_ok=True)
        self.db=self.root/'schedule.db'
        with self.tx() as db:
            db.execute('CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY,state TEXT,due INTEGER,body BLOB)')
            db.execute('CREATE INDEX IF NOT EXISTS due ON jobs(state,due)')
            db.execute('CREATE TABLE IF NOT EXISTS policies (id TEXT PRIMARY KEY,enabled INTEGER,body BLOB)')
            db.execute('CREATE TABLE IF NOT EXISTS attempts (id TEXT PRIMARY KEY, target TEXT, stamp INTEGER)')
            db.execute('DELETE FROM attempts WHERE stamp<?',(int(time.time())-30*86400,))
            db.execute('CREATE TABLE IF NOT EXISTS accountprefs (id TEXT PRIMARY KEY,body BLOB)')
            db.execute('CREATE TABLE IF NOT EXISTS launch_checks(id TEXT PRIMARY KEY,due INTEGER)')
            if not db.execute("SELECT 1 FROM accountprefs WHERE id='compactSince61'").fetchone():
                db.execute("INSERT INTO accountprefs VALUES('compactSince61',?)",(seal(now()),))
            db.execute("DELETE FROM jobs WHERE state NOT IN ('ready','waiting','paused') AND due<?",(now()-30*86400,))
    @contextmanager
    def tx(self):
        with closing(sqlite3.connect(self.db,timeout=6)) as db, db:
            db.execute('BEGIN IMMEDIATE')
            yield db
    def marker(self,t):
        d=self.root.parent/'quota';d.mkdir(exist_ok=True)
        return d/(digest(t)+'.once')
    def jobs(self,account):
        with self.tx() as db:
            rows=db.execute('SELECT body FROM jobs ORDER BY due').fetchall()
        return [j for j in map(read,rows) if j['account']==account]
    def pref(self,account,value=None):
        with self.tx() as db:
            if value is not None:
                require(isinstance(value,str) and 0<len(value.strip())<=8000,'提示词须为 1–8000 字。')
                db.execute('REPLACE INTO accountprefs VALUES(?,?)',(account,seal(value.strip())))
            row=db.execute('SELECT body FROM accountprefs WHERE id=?',(account,)).fetchone()
            return read(row) if row else '继续'
    def update(self,db,j,state,note,due=None):
        if state in ('unknown','queued','seen') and j.get('checkAt'):
            db.execute('REPLACE INTO launch_checks VALUES(?,?)',(j['key'],j['checkAt']))
        else:
            j.pop('checkAt',None)
            db.execute('DELETE FROM launch_checks WHERE id=?',(j['key'],))
        j.update(state=state,note=note,updated=now(),version=str(uuid.uuid4()))
        if due is not None:j['due']=due
        db.execute('REPLACE INTO jobs VALUES(?,?,?,?)',(j['key'],state,j['due'] if state in ACTIVE else now(),seal(j)))
    def add(self,account,targets,d):
        mode=d['mode'];require(mode in ('message','guard','notify') and d.get('confirmed') is True,'请先确认任务。')
        body='' if mode=='notify' else d['text'].strip()
        require(mode=='notify' or 0<len(body)<=8000,'消息须为 1–8000 字。')
        due=d['due'];grace=d['grace']
        require(type(due)==int and now()-60<=due<=now()+90*86400 and grace in (900,3600,21600,86400,691200),'时间已过或超过 90 天，请重选。')
        require(account and 0<len(targets)<=12,'每批请选择 1–12 个会话。')
        batch=str(uuid.UUID(d['batch']))
        with self.tx() as db:
            other=[read(r) for r in db.execute("SELECT body FROM jobs WHERE state IN ('ready','waiting','paused') OR due>?",(now()-120,))]
            require(sum(j['state'] in ACTIVE for j in other)+len(targets)<=100,'待办已达 100 条。')
            for t in targets:
                if mode!='message' and t.get('protection'):require(not old_worker(self.root,'routes39.lock'),'旧版后台无法核对 CC Switch 保护线，请先切换新版后台。')
                require(t['direct'] and (mode=='message' or t['eligible']),'仅可投递到支持的已有主会话。')
                if mode!='message':require(not self.marker(t).exists(),'该轮已尝试续跑，不重复安排。')
                key=str(uuid.uuid5(uuid.UUID(batch),t['id']))
                require(not db.execute('SELECT 1 FROM jobs WHERE id=?',(key,)).fetchone(),'本次操作已经保存，请刷新。')
                for o in other:
                    if o['account']!=account or o['target']['id']!=t['id'] or o['state'] not in ACTIVE+SENT:continue
                    if mode!='message' and o['mode']!='message' and o['target']['turn']==t['turn']:
                        raise Problem('该轮已有守护，请先撤销原安排。')
                    if o['text']==body and abs(o['start']-due)<60:
                        raise Problem('同一会话一分钟内已有相同内容，请勿重复安排。')
                j=dict(key=key,account=account,target=t,mode=mode,text=body,start=due,expires=due+grace,
                       openAfter=mode!='notify' and d.get('openAfter') is True,created=now(),tries=0,client=str(uuid.uuid4()))
                self.update(db,j,'ready','等待到点核验',due)
                other.append(j)
    def lookup(self,db,key):
        r=db.execute('SELECT body FROM jobs WHERE id=?',(key,)).fetchone()
        require(r,'记录不存在。')
        return read(r)
    def change(self,account,d):
        with self.tx() as db:
            j=self.lookup(db,d['key'])
            require(j['account']==account and j['version']==d['version'] and j['state'] in ACTIVE,'记录已变化，请刷新后核对。')
            require(j['mode']!='auto' or d['action']!='edit','自动任务由续跑规则管理。')
            if d['action']=='edit':
                due=d['due'];body=d['text'].strip() if j['mode']!='notify' else ''
                require(j['mode']=='notify' or 0<len(body)<=8000,'消息须为 1–8000 字。')
                require(type(due)==int and now()<due<=now()+90*86400,'请设置未来 90 天内的时间。')
                for r in db.execute("SELECT body FROM jobs WHERE id!=? AND state IN ('ready','waiting','paused')",(j['key'],)):
                    o=read(r)
                    require(not (o['account']==account and o['target']['id']==j['target']['id'] and o['text']==body and abs(o['start']-due)<60),'已存在相同安排。')
                j.update(expires=due+j['expires']-j['start'],start=due,text=body,tries=0)
                paused=j['state']=='paused'
                self.update(db,j,'paused' if paused else 'ready','仍处于暂停状态' if paused else '已改期，等待核验',due)
            elif d['action']=='cancel':self.update(db,j,'cancelled','已撤销')
            elif d['action']=='pause' and j['state']!='paused':self.update(db,j,'paused','手动暂停')
            elif d['action']=='resume' and j['state']=='paused':
                require(now()<j['expires'],'已过期，请撤销后重新安排。')
                j['tries']=0
                self.update(db,j,'ready','已恢复，等待核验',max(now(),j['start'],j.get('waitUntil',0)))
            else:raise Problem('状态已变化。')
    def pause_all(self):
        with self.tx() as db:
            self.stop_rules(db)
            for r in db.execute("SELECT body FROM jobs WHERE state IN ('ready','waiting')").fetchall():
                self.update(db,read(r),'paused','已在本机暂停')
        ring(self.root,'plan')
    def next(self,db):
        r=db.execute("SELECT body FROM jobs WHERE state IN ('ready','waiting') ORDER BY due,rowid LIMIT 1").fetchone()
        return read(r) if r else None
    def save_if_current(self,j,state,note,due=None):
        with self.tx() as db:
            if self.lookup(db,j['key'])['version']!=j['version']:return False
            if state in ('unknown','notified') and held(db):return False
            self.update(db,j,state,note,due)
            return True
    def wait_more(self,j,note='暂时无法核验，稍后再查',retry=0):
        stamp=now()
        if stamp>=j['expires']:
            return self.save_if_current(j,'expired','超过最晚核验时间，未发送。')
        # Only pre-submission reads reach this point. A missing reading recovers
        # without user intervention, but cannot initiate a delivery.
        j['tries']=0 if retry>stamp else min(100,j['tries']+1)
        j['checkedQuotaAt']=stamp
        if retry>stamp:j['estimatedResetCheck']=retry
        else:j.pop('estimatedResetCheck',None)
        due=recheck(j,stamp,retry)
        self.save_if_current(j,'waiting',note,due)
    def defer_once(self,c,j):
        # This stage is before the send fence. Never re-sample when woken by a
        # restart, a manual resume, or a subsequent quota/threshold change.
        if not j.get('spread'):return False
        from policy import spread,verified_input
        lo,hi=spread(j['spread'])
        stamp=now()
        if 'waitUntil' not in j:
            reason,_=verified_input(c,j['target'])
            if reason:
                self.save_if_current(j,'skipped',reason)
                return True
            stamp=now()
            delay=lo+secrets.randbelow(hi-lo+1)
            j.update(waitUntil=stamp+delay,waitSeconds=delay)
        if j['waitUntil']>=j['expires']:
            self.save_if_current(j,'paused','随机等待会超出原截止时间，未投递。请核对后另排消息。')
            return True
        if j['waitUntil']<=stamp:return False
        self.save_if_current(j,'waiting',f"已通过首次核验，随机等待 {j['waitSeconds']} 秒后再次核验。",j['waitUntil'])
        return True

    def dispatch(self,j):
        if not j or j['state'] not in ('ready','waiting') or now()<j['due']:return
        if now()>=j['expires']:return self.save_if_current(j,'expired','已过最晚时间，未发送。')
        earliest=max(j['start'],j.get('waitUntil',0),j['target'].get('retryAt') or 0 if j['mode']=='auto' else 0)
        if now()<earliest:return self.save_if_current(j,'waiting','等待指定时间或渠道恢复',earliest)
        t=j['target'];mode=j['mode']
        with Codex() as c:
            third=mode=='auto' and external(t)
            account,q=quota(c,identity_only=True) if third else quota(c)
            if not account or account!=j['account']:return self.save_if_current(j,'paused','账号不匹配，已暂停。')
            observe(self,account,q,False)
            if not third:
                j['checkedQuotaAt']=now()
                j['quotaWindows']=[] if q.get('unavailable') else keys(q)
                j.pop('estimatedResetCheck',None)
            p={}
            if mode=='auto':
                with self.tx() as db:p=self.policy(db,account)
            target=t if mode!='message' else {'id':t['id']}
            note,retry=gate(q,floors(p,target),target)
            if note:return self.wait_more(j,note,retry)

            x=get_target(c,t,mode)
            if mode!='message':
                if x.get('protection') and not t.get('protection'):
                    note,retry=gate(q,floors(p,x),x)
                    if note:return self.wait_more(j,note,retry)
                if mode!='auto' and (x['cause']!='quota' or not x['ended']):
                    return self.save_if_current(j,'skipped','未确认原轮因额度失败，不发送。')
                if self.marker(t).exists():return self.save_if_current(j,'skipped','原轮已尝试过。')
            if now()>=j['expires']:return self.save_if_current(j,'expired','核验时已过期。')
            if mode=='auto' and self.defer_once(c,j):return
            if not third and 'active' in q:
                note,retry=gate(q,floors(p,target),target)
                if note:return self.wait_more(j,note,retry)
                if quota(c,identity_only=True)[0]!=account:
                    return self.save_if_current(j,'paused','核验过程中切换了账号，已暂停。')
            if mode=='notify':
                if self.save_if_current(j,'notified','已发出本机提醒。'):
                    import subprocess
                    subprocess.Popen([__import__('sys').executable,'-I','-c',
                        'import ctypes;ctypes.windll.user32.MessageBoxW(None,"额度已恢复，请在任务记录中打开原会话。","ChatContinue",0x40040)'],
                        creationflags=subprocess.CREATE_NO_WINDOW)
                return
            # Commit the irreversible boundary before I/O. Never automatically replay an ambiguous write.
            if mode=='auto':
                if not self.claim_auto(c,j):return
            elif not self.save_if_current(j,'unknown','提交中或结果未知，只查回执，不重发。'):return
            if mode in ('guard','auto'):
                try:self.marker(t).touch(exist_ok=False)
                except FileExistsError:return self.save_if_current(j,'skipped','其他守护已处理。')
            r=c.call('thread/queue/add',threadId=t['id'],clientUserMessageId=j['client'],input=[{'type':'text','text':j['text']}])
            if r['queuedSubmission']['clientUserMessageId']==j['client']:
                j['queuedAt']=now()
                if mode=='auto':j['checkAt']=j['queuedAt']+20
                if j.get('openAfter'):j['openRequestedAt']=now()
                if self.save_if_current(j,'queued','已入队，等待核实启动。') and j.get('openAfter'):
                    try:os.startfile('codex://threads/'+str(uuid.UUID(t['id'])))
                    except OSError:
                        j['openFailed']=True
                        self.save_if_current(j,'queued','已入队，但无法打开原会话。')
    def execute(self,j):
        try:
            with self.tx() as db:
                if self.lookup(db,j['key'])['version']!=j['version']:return
                if held(db):return
            self.dispatch(j)
        except Exception as e:
            if j['state'] not in ('ready','waiting'):return
            if hasattr(e,'outcome'):j['outcome']=e.outcome
            if isinstance(e,Problem) and str(e).startswith(('无法核对当前账号','暂时无法核对当前账号')):
                self.wait_more(j,'暂时无法核对登录状态，等待重新连接')
            elif isinstance(e,Problem) and e.status<500:self.save_if_current(j,'skipped' if e.status==409 else 'paused',str(e))
            else:self.wait_more(j)
    def receipt(self,account,key):
        from signals import failure_info
        with self.tx() as db:j=self.lookup(db,key)
        require(j['account']==account and j['state'] in SENT,'该记录没有可查询的回执。')
        if j['state'] in TERMINAL:return
        with Codex() as c:
            require((quota(c,identity_only=True) if external(j['target']) else quota(c))[0]==account,'账号已变化。')
            get_target(c,j['target'],'message')
            result=c.resolve(j['target']['id'],j['client'],False,classify=failure_info)
        self.record_receipt(j,result)

    def next_check(self,db):
        row=db.execute('SELECT jobs.body FROM launch_checks x JOIN jobs ON x.id=jobs.id ORDER BY x.due LIMIT 1').fetchone()
        return read(row) if row else None

    def record_receipt(self,j,result,automatic=False):
        status=result['status']
        labels=dict(queued='仍在队列，尚未启动。',seen='已确认轮次启动，尚未看到模型回复或工具操作。',
                    interrupted='对应轮次中断，不自动重发。',failed='本轮失败，不自动重发。',completed='该轮已结束，任务结果请在原会话核对。')
        if status not in labels:raise Problem('暂时找不到对应回执，请核对原会话，勿重复发送。')
        if j['state']=='seen' and status=='queued':
            if automatic:raise Problem('回执暂时不一致。')
            return
        if j.get('turnId') and result.get('turnId')!=j['turnId']:raise Problem('回执关联轮次发生变化，请核对原会话。')
        j.update({k:v for k,v in result.items() if k in ('turnId','terminal','errorClass','errorReason','turnStatus')})
        if result.get('turnStartedAt'):j['turnStartedAt']=result['turnStartedAt']
        if result.get('activity'):j.setdefault('activityAt',now())
        if status in TERMINAL or j.get('activityAt'):j.pop('checkAt',None)
        if status=='seen' and j.get('activityAt'):labels['seen']='已看到模型回复或工具操作，尚未确认结束。'
        if status=='queued' and not j.get('checkAt'):labels['queued']='尚未启动，请打开原会话。无需再发消息。'
        self.save_if_current(j,status,result.get('errorReason') or labels[status])

    def check_launch(self,j):
        # Independent from dispatch. Never issue queue/add or turn/start here.
        if not j.get('checkAt') or now()<j['checkAt']:return
        with self.tx() as db:
            if self.lookup(db,j['key'])['version']!=j['version'] or held(db):return
            p=self.policy(db,j['account'])
        stamp=now()
        n=j.get('checks',0)
        j.update(checks=n+1,checkedAt=stamp)
        j.pop('checkAt',None)
        start=j.get('queuedAt',j['submittedAt'])
        if n<3 and stamp-start<180:j['checkAt']=stamp+(15,30,60)[n]
        t=j['target']
        try:
            from signals import failure_info
            with Codex() as c:
                account,_=quota(c,identity_only=True)
                if account!=j['account']:
                    j.pop('checkAt',None)
                    return self.save_if_current(j,j['state'],'当前账号已变化，已停止核对。请切回原账号查回执。')
                get_target(c,t,'message')
                result=c.resolve(t['id'],j['client'],False,classify=failure_info)
                if (result['status']=='queued' and j['state']=='queued' and j.get('queuedAt')
                    and j.get('wakeStalled') and not j.get('openAfter') and not j.get('openRequestedAt')
                    and stamp-start<=120 and n<3 and p.get('wakeStalled')):
                    if self.wake_if_stalled(c,j,p):return
                self.record_receipt(j,result,automatic=True)
        except Exception:
            note='暂时无法核对启动情况，稍后只查原回执。' if j.get('checkAt') else '未能确认启动，请打开原会话核对。不会重复发送。'
            self.save_if_current(j,j['state'],note)

    def wake_if_stalled(self,c,j,p):
        from policy import authorized
        t=j['target']
        if not authorized(p,j) or now()>=j['expires']:return False
        # Only open the original desktop session, never start a competing client.
        account,q=quota(c,identity_only=True) if external(t) else quota(c)
        if account!=j['account'] or gate(q,floors(p,t),t)[0]:return False
        try:get_target(c,t,'auto')
        except Problem:
            j.pop('checkAt',None)
            return self.save_if_current(j,'queued','原轮次或会话条件已变化，未切换窗口。请打开原会话核对队列。')
        batch=c.call('thread/queue/list',threadId=t['id'],limit=2)
        if batch.get('nextCursor') or [x.get('clientUserMessageId') for x in batch['data']]!=[j['client']]:
            return False
        uri='codex://threads/'+str(uuid.UUID(t['id']))
        # Reserve this one foreground request before crossing the OS boundary.
        with self.tx() as db:
            if held(db) or self.lookup(db,j['key'])['version']!=j['version']:return True
            if self.policy(db,j['account'])['version']!=p['version'] or now()>=min(j['expires'],j['queuedAt']+121):return False
            j.update(openRequestedAt=now(),checkAt=now()+15)
            self.update(db,j,'queued','已请求打开原会话，等待确认启动。')
        try:os.startfile(uri)
        except OSError:
            j['openFailed']=True
            self.save_if_current(j,'queued','无法打开 Codex，请手动打开原会话。')
        return True
