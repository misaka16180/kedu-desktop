"""No external messages, model calls, live scheduling or desktop activation."""
import test_adopt as lib
from unittest.mock import patch
from concurrent.futures import ThreadPoolExecutor
import unittest
import schedule as s, signals, policy, diagnostics

class Launch(unittest.TestCase):
    setUp=lib.Adoption.setUp
    refresh=lib.Adoption.refresh
    config=lib.Adoption.config
    adopt=lib.Adoption.adopt
    job=lib.Adoption.job

    def submit(self,enabled=True,immediate=False):
        self.open=self.env.enter_context(patch.object(s.os,'startfile'))
        self.env.enter_context(patch.object(s,'quota',side_effect=lambda *a,**k:(self.account,self.q)))
        self.config(wakeStalled=enabled,openAfter=immediate)
        self.adopt()
        self.store.execute(self.job())
        self.f.queued=[dict(clientUserMessageId=self.job()['client'])]
        self.assertEqual(len(self.f.writes),1)
    def step(self):
        self.clock.return_value=self.job()['checkAt']
        with self.store.tx() as db:job=self.store.next_check(db)
        self.store.check_launch(job)
        self.assertEqual(len(self.f.writes),1)
        return self.job()
    def done(self):
        self.assertNotIn('checkAt',self.job())
        with self.store.tx() as db:self.assertIsNone(self.store.next_check(db))
    def started(self,activity=False):
        self.f.queued=[]
        self.f.turn.update(id=lib.uid(),status='interrupted',completedAt=None,startedAt=lib.stamp+21,error=None,
                           items=[dict(type='userMessage',clientId=self.job()['client'])])
        if activity:self.f.turn['items'].append(dict(type='agentMessage'))
    def test_stalled_restart_and_activity(self):
        self.submit();j=self.job()
        self.assertEqual(j['checkAt'],lib.stamp+20)
        self.clock.return_value+=19
        self.store.check_launch(j);self.open.assert_not_called()
        self.store=s.Store(self.folder);result=self.step()
        self.open.assert_called_once_with('codex://threads/'+self.t['id'])
        self.assertEqual(result['openRequestedAt'],lib.stamp+20)
        self.store=s.Store(self.folder)
        self.started();self.assertEqual(self.step()['state'],'seen')
        self.f.turn['items'].append(dict(type='commandExecution'))
        self.assertIn('activityAt',self.step());self.done();self.open.assert_called_once()
    def test_concurrent(self):
        self.submit();j=self.job();self.clock.return_value=j['checkAt']
        with ThreadPoolExecutor(4) as pool:list(pool.map(self.store.check_launch,[dict(j) for _ in range(5)]))
        self.open.assert_called_once();self.assertEqual(len(self.f.writes),1)
    def test_already_active(self):
        self.submit();self.started(True);self.step();self.open.assert_not_called();self.done()
    def test_summary(self):
        self.submit();self.started();self.f.turn['itemsView']='summary'
        old=self.f.call;turn=lib.uid()
        def read(m,**kw):
            if m=='thread/items/list':return dict(data=[dict(turnId=turn,item=dict(type='commandExecution'))])
            return old(m,**kw)
        self.f.call=read
        self.assertNotIn('activityAt',self.step());turn=self.f.turn['id']
        self.assertIn('activityAt',self.step());self.open.assert_not_called();self.done()
    def test_terminal(self):
        self.submit();self.started()
        self.f.turn.update(status='completed',completedAt=lib.stamp+25)
        self.assertEqual(self.step()['state'],'completed');self.open.assert_not_called();self.done()
    def test_different_turn(self):
        self.submit();self.f.turn.update(id=lib.uid())
        self.step();self.open.assert_not_called();self.done()
    def test_foreign_queue(self):
        self.submit();self.f.queued.append(dict(clientUserMessageId=lib.uid()))
        for _ in range(4):self.step()
        self.done();self.open.assert_not_called()
    def test_immediate(self):
        self.submit(immediate=True);self.step();self.open.assert_called_once()
    def test_disabled(self):
        self.submit(False)
        for _ in range(4):self.step()
        self.done();self.open.assert_not_called()
    def test_revoked(self):
        self.submit();self.config(wakeStalled=False);self.step();self.open.assert_not_called()
    def test_quota_fell(self):
        self.submit();self.q=lib.limits(5);self.step();self.open.assert_not_called()
    def test_account_changed(self):
        self.submit();self.account='B';self.step();self.open.assert_not_called();self.done()
    def test_unknown(self):
        self.f.fail=True;self.submit()
        self.assertEqual(self.job()['state'],'unknown')
        for _ in range(4):self.step()
        self.done();self.open.assert_not_called()
    def test_expired_wake(self):
        self.submit();self.clock.return_value+=600;self.store.check_launch(self.job());self.done();self.open.assert_not_called()
    def test_open_error(self):
        self.submit();self.open.side_effect=OSError()
        for _ in range(4):self.step()
        self.done();self.open.assert_called_once();self.assertTrue(self.job()['openFailed'])
    def test_worker_drives_checks(self):
        import worker,monitor
        self.submit()
        self.clock.return_value=self.job()['checkAt']
        # Exercise the production worker loop and locks, with no real watcher.
        def observe(j):
            orig(j)
            if self.open.called:self.started(True)
            if self.job().get('checkAt'):self.clock.return_value=self.job()['checkAt']
            else:
                with self.store.tx() as db:self.store.stop_rules(db)
        orig=self.store.check_launch
        with patch.object(monitor.Monitor,'setup'),patch.object(worker,'sleep_until',side_effect=AssertionError),patch.object(self.store,'check_launch',side_effect=observe) as count,patch.object(worker.time,'time',side_effect=lambda:self.clock.return_value):
            worker.worker(self.store)
            self.assertEqual(count.call_count,2)
        self.assertEqual(len(self.f.writes),1)
        self.open.assert_called_once();self.done();self.assertIn('activityAt',self.job())
    def test_compact(self):
        url='http://127.0.0.1:15721/v1'
        msg=signals.COMPACT_PREFIX+'unexpected status 403 Forbidden: CC Switch local proxy failed while handling Codex endpoint /responses. Provider: OpenAI Official; model: local-model; cause: Codex 官方额度保护 (quota protection): 五小时 (5h): 95.00% ≥ 95%（重置 / reset: test）, url: '+url+'/responses'
        self.f.turn['error']=dict(message=msg,codexErrorInfo={'httpConnectionFailed':{'httpStatusCode':403}})
        self.f.thread['modelProvider']='custom'
        with patch.object(signals,'local_proxy',return_value=('custom',url)):
            self.refresh()
            self.assertTrue(self.t['compactProtection'])
            self.assertEqual(self.t['route'],'protected')
            self.assertEqual(self.t['cause'],'quota')
            self.assertEqual(self.t['protection']['floors'],{'short':5})
            self.assertEqual(diagnostics.failure(dict(message=msg,codex_error_info={'http_connection_failed':{'http_status_code':403}}),lib.uid(),lib.stamp)[0],'quota')
            p=dict(self.p,since=1,proxySince=1,compactSince=lib.stamp)
            self.assertFalse(policy.applies(p,self.t))
            self.assertTrue(policy.applies(p,self.t,True))
            self.assertTrue(policy.applies(p,dict(self.t,ended=lib.stamp+1)))
            for m in [msg.replace(url,'https://example.org'),msg.replace('OpenAI Official','Unverified'),msg.replace('95.00%','92.00%'),'quoted: '+msg,'unexpected status 403 Forbidden']:
                self.f.turn['error']['message']=m;self.refresh()
                self.assertEqual(self.t['errorClass'],'access_denied')
                self.assertIsNone(self.t['cause'])
if __name__=='__main__':unittest.main(verbosity=2)

