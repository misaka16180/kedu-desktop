from test_policy import Fake,turn,turns,row,uid,net,s,signals,monitor
from policy import floors,old_worker,blank
from unittest.mock import patch
import tempfile
from pathlib import Path

def snapshot(a,b=70):
    return dict(allowed=True,blocked=False,short=dict(left=a,reset=1800),week=dict(left=b,reset=2200))

tid=uid()
def set_rules(**changes):
    p=store.rules('A');p.update(confirmed=True,**changes)
    return store.configure('A',p,{tid:row(tid)})

def job():return next(j for j in store.jobs('A') if j['target']['turn']==turns[tid]['id'])
def new(err):
    turns[tid]=turn(err=err,at=clock.return_value-100)
    return row(tid)

base='http://127.0.0.1:15721/v1'
msg='unexpected status 403 Forbidden: CC Switch local proxy failed while handling Codex endpoint /responses. Provider: OpenAI Official; model: gpt-6.3-astra; cause: Codex 官方额度保护 (quota protection): 五小时 (5h): 95.00% ≥ 95%（重置 / reset: 2026-12-13T06:50:48+00:00）。已暂停新的官方请求，url: '+base+'/responses'
err403={'httpConnectionFailed':{'httpStatusCode':403}}
def protected():
    new(err403);turns[tid]['error']['message']=msg
    return row(tid)

with tempfile.TemporaryDirectory(prefix="chatcontinue-threshold-") as tmp,patch.object(s,'now',return_value=1000) as clock,patch.object(Fake,'writes',[]):
    store=s.Store(Path(tmp)/'test'/'planner');new(net)
    assert store.rules('A')['minShort']==5
    legacy=blank('A');del legacy['minShort'],legacy['minWeek']
    with store.tx() as db:db.execute('REPLACE INTO policies VALUES(?,?,?)',('A',0,s.seal(legacy)))
    assert store.rules('A')['minShort']==0
    lease=s.Lease(store.root/'worker.lock');assert lease.acquire() and old_worker(store.root)
    try:set_rules(enabled=True,quota=True);raise AssertionError()
    except s.Problem:pass
    lease.close()
    for invalid in (-1,100,True,None,3.5,'5'):
        try:set_rules(minShort=invalid);raise AssertionError()
        except s.Problem:pass
    set_rules(enabled=True,quota=True,network=True,minShort=5,minWeek=10)
    clock.return_value=1200
    t=new(net)
    with store.tx() as db:p=store.policy(db,'A')
    assert store.auto_add(p,t,snapshot(5,10)) and job()['estimatedResetCheck']==2235 and job()['due']==1500
    assert '须高于 5%' in job()['note'] and '须高于 10%' in job()['note']
    old=job();set_rules(overrides={tid:dict(text='',quota=None,network=None,minShort=0,minWeek=None)})
    store.execute(old);assert not Fake.writes and job()['state']=='ready'
    assert floors(store.rules('A'),t)==dict(short=0,week=10)
    with patch.object(s,'quota',return_value=('A',snapshot(None))):store.execute(job())
    assert job()['state']=='waiting' and not Fake.writes and '未知' in job()['note']
    set_rules(overrides={});assert job()['state']=='ready'
    with patch.object(s,'quota',return_value=('A',snapshot(5))):store.execute(job())
    assert job()['estimatedResetCheck']==1835 and job()['due']==1500 and not Fake.writes
    clock.return_value=1835
    with patch.object(s,'quota',return_value=('A',snapshot(6))):
        store.execute(job());store.execute(job())
    assert len(Fake.writes)==1 and job()['state']=='queued'
    print('PASS 3.7 migration, old worker refusal, input bounds, independent floors, inheritance vs zero, pending recheck, unknown, network equality, 6% once')
    clock.return_value=4100
    with patch.object(Fake,'provider','custom'),patch.object(signals,'local_proxy',return_value=('custom',base)):
        assert not new(err403)['cause']
        for bad in [msg.replace('Official','Other'),msg.replace('127.0.0.1','example.com'),msg.replace('95.00%','90.00%')]:
            turns[tid]['error']['message']=bad;assert not row(tid)['cause']
        turns[tid]['error']['message']=msg.replace('15721','15722');assert not row(tid)['autoOk'] and not row(tid)['eligible']
        t=protected();assert t['autoOk'] and t['eligible'] and t['state']=='额度保护'
        set_rules(minShort=0)
        with store.tx() as db:p=store.policy(db,'A')
        assert not store.auto_add(dict(p,proxySince=t['ended']),t)
        assert not store.auto_add(dict(p,proxySince=None),t)
        q=snapshot(5);q['short']['reset']=4400
        with patch.object(monitor,'quota',return_value=('A',q)):monitor.discover(store,p,[tid])
        assert job()['due']==4705 and job()['state']=='waiting'
        clock.return_value=4705
        with patch.object(s,'quota',return_value=('A',snapshot(6))):store.execute(job())
        assert job()['state']=='queued' and len(Fake.writes)==2
        t=protected();store.add('A',[t],dict(confirmed=True,batch=uid(),due=4705,mode='guard',text='继续',grace=21600))
        with patch.object(s,'quota',return_value=('A',snapshot(5))):store.execute(job())
        assert job()['state']=='waiting' and len(Fake.writes)==2
        clock.return_value=job()['due']
        with patch.object(s,'quota',return_value=('A',snapshot(6))):store.execute(job())
        assert job()['state']=='queued' and len(Fake.writes)==3
        print('PASS CC Switch official 403, wrong provider/host/port, activation cutoff, 305s reset delay, discovery, single guard, stricter proxy floor')
