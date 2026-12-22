"""Provider and fault matrix. Temporary DPAPI store and local fake transport only."""
import sys, tempfile, unittest, uuid, os
from contextlib import ExitStack
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parent/'..'/'Codex Bridge'/'engine'/'planner'))
import workspace as app
app.Desk=app.Workspace
import  schedule as s, monitor, policy, signals
def uid():return str(uuid.uuid4())
class Channels(unittest.TestCase):
    def setUp(self):
        stack=ExitStack();self.addCleanup(stack.close);enter=stack.enter_context
        self.root=Path(enter(tempfile.TemporaryDirectory(prefix="chatcontinue-channels-"))).resolve()
        enter(patch.dict(os.environ,{'CODEX_HOME':str(self.root)}))
        self.config()
        self.clock=enter(patch.object(s,'now',return_value=1000))
        enter(patch('time.time',side_effect=lambda:self.clock.return_value))
        for mod in (s,monitor,app):enter(patch.object(mod,'Codex',return_value=self))
        enter(patch.object(monitor,'ring'))
        self.store=s.Store(self.root/'bridge'/'planner')
        self.tid=uid();self.writes=[];self.calls=[];self.active='a';self.offline=False;self.api=False
        self.row=dict(id=self.tid,source='vscode',modelProvider='vendor',model='test',updatedAt=1150,cwd='demo')
        self.turn=dict(id=uid(),status='failed',error=dict(codexErrorInfo={'httpConnectionFailed':{'httpStatusCode':502}}),
            completedAt=1100,items=[dict(type='userMessage',clientId=uid()),dict(type='commandExecution')])
        self.setup_rules()
    def config(self,url='https://vendor.invalid/v1'):
        (self.root/'config.toml').write_text('model_provider="vendor"\n[model_providers.vendor]\nwire_api="responses"\nbase_url="'+url+'"\n')
    def setup_rules(self,confirm=True):
        self.account=signals.account_key('a') if not self.api else 'api:'+signals.provider_profile()[1]
        self.p=self.store.configure(self.account,dict(self.store.rules(self.account),confirmed=True,confirmChannels=confirm,confirmRoutes=True,enabled=True,network=True,quota=True),{})
        with self.store.tx() as db:self.p=self.store.policy(db,self.account)
    def __enter__(self):return self
    def __exit__(self,*a):pass
    def call(self,name,**kw):
        self.calls.append(name)
        if name=='account/read':return dict(account=dict(type='apiKey' if self.api else 'chatgpt'),userId='u')
        if name=='accountSession/list':
            assert kw==dict(refreshWorkspaceMetadata=False)
            return dict(activeSessionId='s',sessions=[dict(sessionId='s',userId='u',isActive=True,selectedWorkspaceAccountId=self.active)])
        if name=='account/rateLimits/read':
            if self.offline:raise s.Problem('no quota',502)
            w=dict(usedPercent=100,resetsAt=1500)
            return dict(accountId=self.active,ordinaryUsageAllowed=False,rateLimits=dict(limitId='codex',primary=dict(w,windowDurationMins=300),secondary=dict(w,windowDurationMins=10080)))
        if name=='thread/list':
            assert kw.get('currentAccountOnly') and kw['modelProviders']==[]
            return dict(data=[self.row])
        assert kw.get('threadId')==self.tid
        if name=='thread/goal/get':return dict(goal=None)
        if name=='thread/turns/list':return dict(data=[self.turn])
        if name=='thread/queue/list':return dict(data=[])
        assert name=='thread/queue/add',name
        self.writes.append(kw);return dict(queuedSubmission=kw)
    def discover(self):
        self.clock.return_value=1150
        monitor.discover(self.store,self.p,[self.tid])
        return self.store.jobs(self.account)
    def run_due(self,job):
        self.clock.return_value=job['due'];self.store.execute(job)
    def test_network(self):
        self.offline=True
        for provider,model in [('vendor','test'),('custom','ccs-relaycore/test'),('other','tool/v1')]:
            with self.subTest(provider=provider):
                self.tid=uid();self.row.update(id=self.tid,modelProvider=provider,model=model)
                jobs=self.discover();j=next(j for j in jobs if j['target']['id']==self.tid)
                self.assertEqual(j['due'],1190);self.store.execute(j)
                n=len(self.writes);self.run_due(j);self.store.execute(j);self.discover()
                self.assertEqual(len(self.writes),n+1);self.assertEqual(self.writes[-1]['input'],[dict(type='text',text='继续')])
        self.assertNotIn('account/rateLimits/read',self.calls)
    def test_protect_official(self):
        self.row.update(modelProvider='openai')
        j,=self.discover();self.assertEqual(j['state'],'waiting')
        self.assertEqual(j['estimatedResetCheck'],1535);self.assertEqual(j['due'],1450);self.assertFalse(self.writes)
    def test_scan_without_meter(self):
        self.offline=True
        result=app.Desk(self.store).scan({})
        self.assertEqual(result['quota']['unavailable'],'offline');self.assertTrue(result['items'][0]['autoOk'])
        self.assertEqual(result['usage'],{})
    def test_wrong_account(self):
        j,=self.discover();self.active='b';self.run_due(j)
        self.assertEqual(j['state'],'paused');self.assertFalse(self.writes)
    def test_destination_changed(self):
        j,=self.discover();self.config('https://changed.invalid/v1');self.run_due(j)
        self.assertEqual(j['state'],'skipped');self.assertFalse(self.writes)
    def test_quota_fallback(self):
        self.turn['error']=dict(codexErrorInfo='usageLimitExceeded')
        j,=self.discover();self.assertEqual(j['state'],'paused')
        self.assertFalse(self.writes);self.store.change(self.account,dict(j,action='resume'))
        self.run_due(self.store.jobs(self.account)[0]);self.assertEqual(len(self.writes),1)
    def test_rate_limit(self):
        self.turn['error']=dict(codexErrorInfo={'httpConnectionFailed':{'httpStatusCode':429}},message='HTTP 429\nRetry-After: 240')
        j,=self.discover();self.assertEqual(j['due'],1340);self.assertEqual(j['state'],'waiting')
        self.clock.return_value=1339;self.store.execute(j);self.assertFalse(self.writes)
        self.run_due(j);self.assertEqual(len(self.writes),1)
    def test_balance_and_media(self):
        for message in ['HTTP 429 insufficient_quota','HTTP 502 with HTTP 401','HTTP 402','Audio input is not supported by this model.','HTTP 400']:
            self.turn['error'].update(message=message,retryAfter=120)
            self.assertEqual(self.discover(),[])
    def test_old_grant(self):
        old=dict(self.p);old.pop('channelsSince');self.p=old
        self.assertEqual(self.discover(),[])
        t=signals.latest(self,self.row)
        self.assertFalse(policy.applies(old,t,True));self.assertFalse(policy.applies(dict(old,channelsSince=1100),t))
    def test_apikey(self):
        self.store.pause_all();self.api=True;self.setup_rules()
        j,=self.discover();self.run_due(j)
        self.assertEqual(len(self.writes),1);self.assertNotIn('account/rateLimits/read',self.calls)
    def test_missing_workspace(self):
        self.active=None;self.offline=True
        with self.assertRaises(s.Problem):self.discover()
        self.assertFalse(self.writes)
if __name__=='__main__':unittest.main(verbosity=2)
