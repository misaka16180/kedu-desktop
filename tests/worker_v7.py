"""Real Windows directory event, waitable timer and journal. No desktop, no live model."""
import os,sys,time,tempfile,threading
from pathlib import Path
from unittest.mock import patch
from contextlib import ExitStack

with tempfile.TemporaryDirectory() as tmp, ExitStack() as stack:
    os.environ["CODEX_HOME"]=tmp
    sys.path.insert(0,str(Path("Codex Bridge/engine/planner").resolve()))
    import worker,monitor,signals,schedule as s
    from test_adopt import Fixture,uid
    root=Path(tmp)
    sessions=root/'sessions'
    sessions.mkdir()
    store=s.Store(root/'bridge'/'planner')
    account=signals.account_key('local')
    flag=threading.Event()
    class Transport(Fixture):
        def call(self,m,**kw):
            if m=='account/read':
                return dict(account=dict(type='chatgpt'),workspaceRouting=dict(chatgptAccountId='local'))
            if m=='account/rateLimits/read':
                return dict(accountId='local',ordinaryUsageAllowed=True,rateLimits=dict(limitId='codex',planType='prolite',
                    primary=dict(windowDurationMins=10080,usedPercent=5,resetsAt=s.now()+50000),secondary=None))
            if m=='thread/list' and not flag.is_set():return dict(data=[])
            return super().call(m,**kw)
    f=Transport()
    for mod in (s,monitor):stack.enter_context(patch.object(mod,'Codex',return_value=f))
    p=store.configure(account,dict(store.rules(account),enabled=True,quota=True,confirmed=True,
        minShort=5,minWeek=5,spread=[2,2]),{})
    begin=time.time()
    th=threading.Thread(target=worker.worker,args=(store,),daemon=True)
    th.start()
    try:
        time.sleep(2.5)
        assert th.is_alive() and not f.reads
        f.thread['updatedAt']=s.now()
        f.turn['completedAt']=s.now()
        flag.set()
        path=sessions/('rollout-2026-12-21T10-00-00-'+f.tid+'.jsonl')
        for i in range(11):
            path.write_text(str(i))
            time.sleep(1)
        j,=store.jobs(account)
        assert j['state']=='ready' and not f.writes
        print('PASS notification under continuous writes, new job after first 8s',flush=True)
        with s.Bell(store.root,'changed') as bell:
            assert bell.wait(31)
            j,=store.jobs(account)
            assert j['state']=='waiting' and j['waitSeconds']==2
            assert bell.wait(8)
            j,=store.jobs(account)
            assert j['state']=='queued' and j.get('checkAt') and j['quotaWindows']==['week']
            assert len(f.writes)==1 and f.writes[0]['threadId']==f.tid and f.writes[0]['input'][0]['text']=='继续'
            print('PASS no UI, single weekly window, timer, jitter and exactly one simulated enqueue',round(time.time()-begin,2))
    finally:
        store.pause_all();th.join(5)
        if th.is_alive():
            with store.tx() as db:db.execute('DELETE FROM launch_checks')
            s.ring(store.root,'plan')
            th.join(5)
        assert not th.is_alive()
