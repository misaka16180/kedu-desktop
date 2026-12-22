"""Isolated planner contract tests. No active profile, external messages or running services."""
from pathlib import Path
import sys, tempfile, time, unittest, uuid
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parent/'..'/'Codex Bridge'/'engine'/'planner'))
import workspace as app
app.Desk=app.Workspace
import  schedule as s, signals, policy, bridge_core

def uid():return str(uuid.uuid4())
def limits(n=75):return dict(short=dict(left=n,reset=stamp+120),week=dict(left=64,reset=stamp+200),allowed=True,blocked=False,at=stamp)
stamp=int(time.time())

class Fixture:
    resolve=bridge_core.Codex.resolve
    def __init__(self):
        self.tid=uid();self.queued=[];self.writes=[];self.reads=0;self.fail=False
        self.thread=dict(id=self.tid,name='离线测试',source='vscode',modelProvider='openai',model='local-model',cwd='mock',updatedAt=stamp)
        self.turn=dict(id=uid(),status='failed',error=dict(codexErrorInfo='usageLimitExceeded'),completedAt=stamp-150,
                       items=[dict(type='userMessage',clientId=uid()),dict(type='commandExecution')])
    def __enter__(self):return self
    def __exit__(self,*args):pass
    def call(self,m,**kw):
        self.reads+=1
        if m=='thread/list':return dict(data=[self.thread])
        assert kw['threadId']==self.tid
        if m=='thread/turns/list':return dict(data=[self.turn])
        if m=='thread/goal/get':return dict(goal=None)
        if m=='thread/queue/list':return dict(data=self.queued)
        assert m=='thread/queue/add',m
        self.writes.append(kw)
        if self.fail:raise TimeoutError()
        return dict(queuedSubmission=kw)

class Adoption(unittest.TestCase):
    def setUp(self):
        self.env=ExitStack();self.addCleanup(self.env.close);enter=self.env.enter_context
        self.folder=Path(enter(tempfile.TemporaryDirectory(prefix="chatcontinue-adopt-")))/'planner'
        self.clock=enter(patch.object(s,'now',return_value=stamp));self.f=f=Fixture();self.account='A';self.q=limits()
        for mod in (app,s):
            enter(patch.object(mod,'Codex',return_value=f));enter(patch.object(mod,'quota',side_effect=lambda _: (self.account,self.q)))
        enter(patch.object(s,'observe'));self.launch=enter(patch.object(app,'launch'));enter(patch.object(app,'ring'))
        self.store=s.Store(self.folder);self.desk=app.Desk(self.store);self.desk.account='A';self.desk.scope=uid()
        self.refresh();self.config(enabled=True,quota=True,network=True)
    def refresh(self):
        self.t=signals.latest(self.f,self.f.thread);self.desk.rows={self.f.tid:self.t}
    def config(self,**params):
        p=dict(self.store.rules('A'),confirmed=True,confirmRoutes=True);p.update(params)
        self.p=self.store.configure('A',p,self.desk.rows)
    def offer(self):return self.store.rules('A',[self.t]).get('adoptions',{}).get(self.f.tid,{}).get('eligible',False)
    def adopt(self,**changes):
        req=dict(self.t,confirmed=True,scope=self.desk.scope,version=self.p['version']);req.update(changes)
        return self.desk.run('adopt',req)
    def job(self):return self.store.jobs('A')[0]
    def test_explicit_scope_and_recheck(self):
        self.assertTrue(self.offer());self.assertFalse(self.store.auto_add(self.p,self.t,self.q))
        for override in (dict(confirmed=False),dict(scope=uid()),dict(turn=uid()),dict(ended=stamp),dict(version=uid()),dict(provider='custom')):
            with self.assertRaises(s.Problem):self.adopt(**override)
        self.account='B'
        with self.assertRaises(s.Problem):self.adopt()
        self.account='A';self.f.queued=[{'clientUserMessageId':uid()}]
        with self.assertRaises(s.Problem):self.adopt()
        self.f.queued=[];self.f.turn['items'].append(dict(type='userMessage',clientId=uid()))
        with self.assertRaises(s.Problem):self.adopt()
        self.assertEqual(self.store.jobs('A'),[]);self.launch.assert_not_called()
    def test_concurrent_adoption_reopen_and_dispatch(self):
        self.q=limits(5)
        def save(_):
            try:self.adopt();return True
            except s.Problem:return False
        with ThreadPoolExecutor(6) as pool:self.assertEqual(sum(pool.map(save,range(6))),1)
        self.launch.assert_called_once();self.assertEqual(len(self.store.jobs('A')),1);self.assertFalse(self.offer())
        self.store=s.Store(self.folder);j=self.job();self.assertEqual(j['state'],'waiting');self.assertEqual(j['due'],stamp+155)
        self.clock.return_value=stamp+155;self.store.execute(j);self.assertEqual(self.f.writes,[])
        self.clock.return_value=self.job()['due'];self.q=limits(6)
        with ThreadPoolExecutor(5) as pool:list(pool.map(self.store.execute,[self.job() for _ in range(5)]))
        self.assertEqual(len(self.f.writes),1);self.assertEqual(self.f.writes[0]['input'],[dict(type='text',text='继续')]);self.assertEqual(self.job()['state'],'queued')
    def test_rule_changes_preserve_only_matching_grants(self):
        self.q=limits(5);self.adopt();old=self.job();other=uid();self.desk.rows[other]=dict(self.t,id=other)
        self.config(overrides={other:dict(quota=False,network=False,text='')});self.assertEqual(self.job()['due'],old['due']);self.assertEqual(self.job()['state'],'waiting')
        self.config(minShort=4);self.assertEqual(self.job()['state'],'ready');self.assertEqual(self.job()['grantVersion'],self.p['version'])
        self.store.execute(old);self.assertFalse(self.f.writes);self.store.execute(self.job());self.assertEqual(len(self.f.writes),1)
    def test_changed_global_intent_same_second(self):
        self.config(overrides={self.f.tid:dict(quota=True,network=None,text='只做本次')});self.adopt();self.assertEqual(self.job()['text'],'只做本次')
        self.config(text='新全局提示');self.assertEqual(self.job()['state'],'cancelled')
    def test_changed_override(self):
        self.adopt();self.config(overrides={self.f.tid:dict(quota=False,network=None,text='')});self.assertEqual(self.job()['state'],'cancelled')
    def test_paused_stays_paused(self):
        self.adopt();self.store.change('A',dict(self.job(),action='pause'));self.config(minWeek=2);self.assertEqual(self.job()['state'],'paused')
        self.config(enabled=False);self.assertEqual(self.job()['state'],'cancelled')
    def test_model_changed(self):
        self.adopt();self.f.thread['model']='another';self.store.execute(self.job());self.assertEqual(self.job()['state'],'skipped');self.assertFalse(self.f.writes)
    def test_route_changed(self):
        self.adopt();self.f.thread['modelProvider']='custom'
        with patch.object(signals,'local_proxy',return_value=(None,None)):self.store.execute(self.job())
        self.assertFalse(self.f.writes);self.assertNotIn(self.job()['state'],('queued','unknown'))
    def test_account_changed(self):
        self.adopt();self.account='B';self.store.execute(self.job());self.assertEqual(self.job()['state'],'paused');self.assertFalse(self.f.writes)
    def test_user_stopped(self):
        self.adopt();self.f.turn.update(status='interrupted',error=None);self.store.execute(self.job());self.assertEqual(self.job()['state'],'skipped');self.assertFalse(self.f.writes)
    def test_switch_requires_separate_grant_and_stricter_floor(self):
        proxy=dict(self.t,route='switch');protected=dict(self.t,route='protected',protection={'floors':{'short':12}})
        core=dict(self.p);del core['routeSince'];self.assertFalse(policy.applies(core,proxy,True));self.assertTrue(policy.applies(core,protected,True))
        del core['proxySince'];self.assertFalse(policy.applies(core,protected,True))
        self.assertTrue(policy.applies(self.p,proxy,True));self.assertFalse(policy.applies(self.p,proxy))
        j=self.store.adopt_historical('A',protected,limits(12),self.p['version'])
        self.assertEqual(j['state'],'waiting');self.assertEqual(j['due'],stamp+425);self.assertIn('12%',j['note'])
    def test_deadlines_conflict_and_attempt_cap(self):
        self.f.turn['completedAt']=stamp-8*86400;self.refresh();self.assertFalse(self.offer())
        self.f.turn.update(completedAt=stamp-3600,error=dict(codexErrorInfo=dict(httpConnectionFailed=dict(httpStatusCode=502))))
        self.refresh();self.assertFalse(self.offer());self.f.turn['completedAt']=stamp-50;self.refresh();self.assertTrue(self.offer())
        self.store.add('A',[self.t],dict(mode='message',confirmed=True,text='其他安排',batch=uid(),grace=900,due=stamp+100))
        self.assertFalse(self.offer());self.store.change('A',dict(self.job(),action='cancel'));self.assertTrue(self.offer())
        with self.store.tx() as db:db.execute('INSERT INTO attempts VALUES(?,?,?)',(uid(),policy.target_key(dict(account='A'),self.t),stamp-1))
        self.assertFalse(self.offer())
    def test_media_or_non_retryable(self):
        for err,expected in [('Audio input is not supported by this model.','media_unsupported'),('remote compact HTTP 400','request_rejected'),('HTTP 502 with {"upstream_status":400}','request_rejected'),('HTTP 502 caused by HTTP 401','access_denied'),('unexpected status 403 Forbidden','access_denied'),('HTTP 429','rate_limited')]:
            self.f.turn['error']=dict(codexErrorInfo=dict(responseStreamDisconnected={}),message=err);self.refresh()
            self.assertEqual(self.t['errorClass'],expected);self.assertFalse(self.offer());self.assertIsNone(self.t['cause'])
            with self.assertRaises(s.Problem):self.adopt()
        self.assertEqual(self.store.jobs('A'),[])
    def test_unknown_and_cached_receipt(self):
        self.adopt();self.f.fail=True;self.store.execute(self.job());j=self.job();self.assertEqual(j['state'],'unknown')
        self.store.execute(j);self.assertEqual(len(self.f.writes),1)
        with self.assertRaises(s.Problem):self.adopt()
        self.f.turn.update(id=uid(),status='interrupted',completedAt=None,items=[dict(type='userMessage',clientId=j['client'])]);self.store.receipt('A',j['key'])
        self.assertEqual(self.job()['state'],'seen');self.assertFalse(self.job()['terminal']);self.assertEqual(self.job()['turnId'],self.f.turn['id'])
        self.f.queued=[dict(clientUserMessageId=j['client'])];self.store.receipt('A',j['key']);self.assertEqual(self.job()['state'],'seen');self.f.queued=[]
        self.f.turn.update(status='failed',completedAt=stamp,error='Audio input is not supported by this model.');self.store.receipt('A',j['key'])
        self.assertTrue(self.job()['terminal']);self.assertEqual(self.job()['errorClass'],'media_unsupported');reads=self.f.reads
        for _ in range(10):self.store.receipt('A',j['key'])
        self.assertEqual(self.f.reads,reads);self.assertEqual(len(self.f.writes),1)
    def unresolved(self, target, state='unknown'):
        item=dict(key=uid(),target=target,mode='message',account='A',client=uid(),text='继续',start=stamp,due=stamp)
        with self.store.tx() as db:self.store.update(db,item,state,'模拟未决投递')
        return item
    def test_old_unknown_blocks_same_turn_only(self):
        self.unresolved(self.t);self.clock.return_value=stamp+300
        self.assertFalse(self.offer())
        with self.assertRaises(s.Problem):self.adopt()
        self.f.turn['id']=uid();self.refresh();self.assertTrue(self.offer());self.adopt()
        self.assertEqual(sum(j['state']=='ready' for j in self.store.jobs('A')),1)
    def test_old_unknown_prevents_new_auto_booking(self):
        self.f.turn['completedAt']=stamp+1;self.refresh();self.unresolved(self.t)
        self.clock.return_value=stamp+600
        with self.store.tx() as db:internal=self.store.policy(db,'A')
        self.assertTrue(self.store.auto_add(internal,self.t,self.q))
        self.assertEqual({j['state'] for j in self.store.jobs('A')},{'unknown','skipped'})
        self.assertFalse(self.f.writes)
    def test_last_minute_unresolved_stops_claim(self):
        self.adopt();pending=self.job();self.unresolved(self.t,'seen');self.clock.return_value=stamp+300
        self.store.execute(pending);self.assertFalse(self.f.writes)
        states={j['state'] for j in self.store.jobs('A')};self.assertEqual(states,{'seen','skipped'})
        with self.store.tx() as db:self.assertEqual(db.execute('SELECT count(*) FROM attempts').fetchone()[0],0)
    def test_interrupted_distinct_and_legacy_compatible(self):
        self.adopt();self.store.execute(self.job());j=self.job();self.f.turn.update(id=uid(),status='interrupted',completedAt=stamp,items=[dict(type='userMessage',clientId=j['client'])]);self.store.receipt('A',j['key'])
        self.assertEqual(self.job()['state'],'interrupted');self.assertTrue(self.job()['terminal']);self.assertEqual(self.job()['turnStatus'],'interrupted')
        reads=self.f.reads;self.store.receipt('A',j['key']);self.assertEqual(self.f.reads,reads)
        def legacy():return self.f.resolve(self.f.tid,j['client'],True)
        self.assertEqual(legacy(),{'status':'seen'});self.f.turn.update(status='failed');self.assertEqual(legacy(),{'status':'failed'})
        self.f.turn.update(status='completed');self.f.turn['items'].append(dict(type='agentMessage',phase='final_answer',text='OK'))
        self.assertEqual(legacy(),dict(status='completed',reply='OK'))

if __name__=='__main__':unittest.main(verbosity=2)
