from pathlib import Path
from unittest.mock import patch
from concurrent.futures import ThreadPoolExecutor
import sys, tempfile, uuid
sys.path.insert(0,str(Path(__file__).parent/'..'/'Codex Bridge'/'engine'/'planner'))
import workspace as app
app.Desk=app.Workspace
import  monitor, schedule as s, signals
from policy import applies,effective

def uid():return str(uuid.uuid4())
def turn(status='failed',err='usageLimitExceeded',at=1001):
    return dict(status=status,id=uid(),error=dict(codexErrorInfo=err),completedAt=at,items=[dict(type='userMessage',clientId=uid())])
net=dict(httpConnectionFailed=dict(httpStatusCode=502))
for state in ['inProgress','completed','interrupted']:
    assert not signals.failure(turn(state,net))
for code in ['rateLimitExceeded','unauthorized','apiKeySpendLimitExceeded','modelNotFound',dict(httpConnectionFailed=dict(httpStatusCode=429))]:
    assert not signals.failure(turn(err=code))
assert not signals.failure(turn(at=None))
assert signals.failure(turn(err=dict(responseStreamDisconnected={})))=='network'
media=turn(err={'invalidRequest':{'httpStatusCode':400}},at=1001);media['error']['message']='Audio input is not supported by this model.'
assert signals.failure(media) is None and signals.failure_info(media)==('media_unsupported','当前模型或线路不接受本轮媒体输入；不自动重发。')
rejected=turn(err={'invalidRequest':{'httpStatusCode':400}},at=1001)
assert signals.failure(rejected) is None and signals.failure_info(rejected)[0]=='request_rejected'

class Fake:
    account='A';reads=0;writes=[];queued=False;goal=None;source='vscode';provider='openai';down=False
    def __enter__(self):return self
    def __exit__(self,*args):pass
    def call(self,m,**kw):
        if m=='thread/list':
            return dict(data=[dict(id=i,name='dummy',source=self.source,modelProvider=self.provider,model='gpt-6.3-astra',updatedAt=2000) for i in kw.get('includedThreadIds',turns)])
        if m=='thread/turns/list':return dict(data=[turns[kw['threadId']]])
        if m=='thread/goal/get':return dict(goal=self.goal)
        if m=='thread/queue/list':return dict(data=[1] if self.queued else [])
        assert m=='thread/queue/add'
        self.writes.append(kw);return dict(queuedSubmission=kw)

def quota(c):
    Fake.reads+=1
    if Fake.down:raise TimeoutError
    return Fake.account,dict(short=dict(left=40),week=dict(left=80),allowed=True,blocked=False)

s.quota=monitor.quota=quota;s.Codex=monitor.Codex=Fake
first,second=uid(),uid();turns={first:turn(),second:turn(err=net)}
def row(i):return signals.latest(Fake(),signals.threads(Fake(),i)['data'][0])
def config(**kw):
    with store.tx() as db:p=store.policy(db,'A')
    p.update(confirmed=True,**kw);store.configure('A',p,{i:row(i) for i in turns})
    with store.tx() as db:return store.policy(db,'A')
def job(i):return next(j for j in store.jobs('A') if j['target']['turn']==turns[i]['id'])
with tempfile.TemporaryDirectory(prefix="chatcontinue-policy-") as tmp, patch.object(s,'now',return_value=1000) as clock:
    store=s.Store(Path(tmp)/'planner');assert not store.rules('A')['enabled']
    o={first:dict(quota=False,network=None,text=''),second:dict(network=True,quota=None,text='只做一次')}
    p=config(enabled=True,quota=True,overrides=o)
    assert not applies(p,row(first)) and applies(p,row(second)) and effective(p,second)==(True,True,'只做一次',False)
    assert '只做一次'.encode() not in store.db.read_bytes()
    # Historical failures are excluded from passive automation but may be adopted explicitly once.
    third=uid();turns[third]=turn(err='usageLimitExceeded',at=995);historical=row(third)
    assert not applies(p,historical) and not store.auto_add(p,historical,dict(short={'left':40},week={'left':80},allowed=True,blocked=False))
    adopted=store.adopt_historical('A',historical,dict(short={'left':40},week={'left':80},allowed=True,blocked=False),p['version'])
    assert adopted['state']=='ready' and '历史中断' in adopted['note'] and not Fake.writes
    try:store.adopt_historical('A',historical,dict(short={'left':40},week={'left':80},allowed=True,blocked=False),p['version']);raise AssertionError()
    except s.Problem:pass
    with store.tx() as db:store.update(db,adopted,'cancelled','test cleanup')
    for k,v in [('source','exec'),('source','subAgentThreadSpawn'),('provider','custom'),('goal',dict(status='paused'))]:
        with patch.object(Fake,k,v):assert not applies(p,row(second))
    clock.return_value=1010
    monitor.discover(store,p,[first]);assert Fake.reads==0
    monitor.discover(store,p,[second]);monitor.discover(store,p,None);assert Fake.reads==1
    assert job(second)['due']==1091
    store.execute(job(second));assert not Fake.writes
    older=p;p=config(overrides={})
    assert job(second)['state']=='cancelled' and not applies(p,row(first))
    try:store.configure('A',older,{});raise AssertionError()
    except s.Problem:pass
    print('PASS default off, filtered targets, encrypted overrides, debounce, activation time, stale policy and cancellation')
    p=config(network=True,overrides={second:o[second]});clock.return_value=1200
    def add(i=second,err=net):
        turns[i]=turn(err=err,at=clock.return_value-100)
        assert store.auto_add(p,row(i));return job(i)
    j=add();turns[second]['status']='interrupted';store.execute(j);assert j['state']=='skipped'
    j=add();turns[second]=turn();store.execute(j);assert j['state']=='skipped'
    j=add()
    with patch.object(Fake,'queued',True):store.execute(j);assert j['state']=='paused'
    j=add()
    with patch.object(Fake,'account','B'):store.execute(j);assert j['state']=='paused'
    assert not Fake.writes
    j=add();turns[second]['items'].append(dict(type='commandExecution'))
    with ThreadPoolExecutor(5) as pool:list(pool.map(store.execute,[j.copy() for _ in range(5)]))
    assert len(Fake.writes)==1 and Fake.writes[0]['input'][0]['text']=='只做一次'
    clock.return_value+=200;j=add();store.execute(j);assert '30 分钟' in j['note']
    clock.return_value+=2000;j=add();turns[second]['items'][0]['clientId']=Fake.writes[0]['clientUserMessageId'];store.execute(j);assert '连锁' in j['note']
    print('PASS network preconditions, user cancellation, account change, queue, concurrency, prompt, cooldown, chain protection')
    turns[first]=turn(at=clock.return_value-40)
    q=dict(allowed=False,short=dict(left=0,reset=3800),week=dict(left=0,reset=3900))
    assert store.auto_add(p,row(first),q) and job(first)['estimatedResetCheck']==3935 and job(first)['due']==clock.return_value+300
    clock.return_value=3935;store.execute(job(first));assert len(Fake.writes)==2
    with store.tx() as db:db.executemany('INSERT INTO attempts VALUES (?,?,?)',[(uid(),uid(),3900) for _ in range(10)])
    clock.return_value=6000;j=add();store.execute(j);assert '12 次' in j['note']
    turns[second]=turn(at=5999);mon=monitor.Monitor(store,Path(tmp));mon.version=p['version'];mon.queue={second:0}
    with patch.object(Fake,'down',True):mon.check(p)
    assert mon.retries[second]==1;mon.queue[second]=0;mon.check(p);assert not mon.retries and job(second)['state']=='ready'
    store.pause_all();assert not store.rules('A')['enabled'] and job(second)['state']=='cancelled'
    assert len(Fake.writes)==2
    print('PASS later reset wins, rolling daily cap, offline recovery, global stop')
