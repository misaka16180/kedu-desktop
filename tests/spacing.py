import test_adopt as lib
from unittest.mock import patch
import unittest

class Spacing(unittest.TestCase):
    setUp=lib.Adoption.setUp
    refresh=lib.Adoption.refresh
    config=lib.Adoption.config
    adopt=lib.Adoption.adopt
    job=lib.Adoption.job
    def run_once(self):
        self.store.execute(self.job());return self.job()
    def test_once_after_quota_and_reload(self):
        self.config(spread=[30,180]);self.q=lib.limits(5);self.adopt()
        with patch.object(lib.s.secrets,'randbelow',return_value=150) as draw:
            self.assertNotIn('waitUntil',self.job())
            self.clock.return_value=self.job()['due'];self.q=lib.limits(76)
            j=self.run_once();self.assertEqual(j['waitUntil'],self.clock.return_value+180)
            self.assertEqual(j['state'],'waiting');self.assertFalse(self.f.writes)
            self.store=lib.s.Store(self.folder)
            self.config(spread=[15,60]);self.clock.return_value=j['waitUntil']-1
            self.run_once();self.assertFalse(self.f.writes)
            self.clock.return_value+=1;self.run_once();self.run_once()
            self.assertEqual(len(self.f.writes),1);self.assertEqual(draw.call_count,1)
    def test_new_turn_during_delay(self):
        self.config(spread=[20,20]);self.adopt()
        j=self.run_once();self.assertEqual(j['waitSeconds'],20)
        self.f.turn.update(id=lib.uid(),status='interrupted',startedAt=lib.stamp+14,completedAt=None)
        self.f.thread['model']='new';self.clock.return_value+=21
        j=self.run_once();self.assertEqual(j['outcome']['code'],'newer_turn');self.assertFalse(self.f.writes)
    def test_single_off(self):
        self.config(spread=[10,300],overrides={self.t['id']:dict(text='',quota=None,network=None,spread=[])})
        self.adopt();self.run_once();self.assertEqual(len(self.f.writes),1)
    def test_single_only_minimum(self):
        self.config(overrides={self.t['id']:dict(text='',quota=None,network=None,spread=[1,15])})
        self.adopt()
        with patch.object(lib.s.secrets,'randbelow',return_value=0):
            self.assertEqual(self.run_once()['waitSeconds'],1)
        self.assertFalse(self.f.writes)
    def test_pause_and_resume(self):
        self.config(spread=[90,90]);self.adopt();job=self.run_once()
        for action in ['pause','resume']:
            self.store.change('A',dict(key=job['key'],version=self.job()['version'],action=action))
        self.assertEqual(self.job()['due'],job['waitUntil'])
        self.clock.return_value=job['waitUntil'];self.f.queued=[{'clientUserMessageId':lib.uid()}]
        self.run_once();self.assertFalse(self.f.writes)
    def test_expiration(self):
        self.config(spread=[100,100]);self.adopt()
        self.clock.return_value=self.job()['expires']-20
        self.assertEqual(self.run_once()['state'],'paused');self.assertFalse(self.f.writes)
    def test_invalid_range(self):
        for v in [[0,15],[1,1801],[2,1],[1.5,20],'120',[True,4],[5]]:
            with self.assertRaises(lib.s.Problem):self.config(spread=v)
    def test_final_read_has_newer_turn(self):
        self.adopt();old=self.f.call
        def read(method,**kw):
            if method=='thread/turns/list' and kw.get('itemsView')=='summary':
                return dict(data=[dict(id=lib.uid(),startedAt=lib.stamp)])
            return old(method,**kw)
        self.f.call=read
        self.assertEqual(self.run_once()['outcome']['code'],'newer_turn')
        self.assertFalse(self.f.writes)
if __name__=='__main__':unittest.main(verbosity=2)
