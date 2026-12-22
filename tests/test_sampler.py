"""Controlled clock and account reads, real encrypted temporary store."""
import sys, tempfile, threading, unittest
from pathlib import Path
from unittest.mock import patch
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, str(Path('Codex Bridge/engine/planner').resolve()))
import workspace, signals, schedule
from sampler import Sampler, KEY

class MeterTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.store = schedule.Store(Path(tmp.name)/'planner')
        self.t = 10000
        self.key = 'one'
        self.reset = 20000
        self.requests = 0
        self.offline = False
        self.api = False
        self.m = self.new()

    def new(self):
        return Sampler(self.store, lambda:self, self.read, lambda:self.t)

    def __enter__(self):return self
    def __exit__(self,*args):pass
    def read(self, c, identity_only=False):
        if identity_only:return 'api:key' if self.api else self.key, {}
        self.requests += 1
        if self.offline:raise OSError('private')
        if self.api:return 'api:key', signals.unknown_quota('api')
        return self.key, dict(at=self.t, short=dict(left=40,reset=self.reset),
                              week=dict(left=75,reset=100000))

    def points(self, key='one', kind='short'):
        with self.store.tx() as db:
            row = db.execute('SELECT body FROM accountprefs WHERE id=?', ('usage:'+key,)).fetchone()
            self.assertNotIn(b'points',row[0])
            return schedule.read(row)[kind]['points']

    def test_default_spacing_and_no_catchup(self):
        self.assertEqual(self.m.status(None)['nextAt'],10300)
        self.t += 299
        self.assertFalse(self.m.tick())
        self.t += 1
        self.assertTrue(self.m.tick())
        self.assertEqual(self.points(),[[10300,40]])
        self.t += 5000
        self.assertTrue(self.m.tick())
        self.assertFalse(self.m.tick())
        self.assertEqual(self.requests,2)
        self.assertEqual(self.points(),[[15300,40]])
        self.assertFalse(self.store.jobs(self.key))

    def test_foreground_defers_background_and_reuses_verified_sample(self):
        self.t += 299
        self.m.sample(self)
        self.t += 1
        self.assertFalse(self.m.tick())
        self.t += 299
        self.assertTrue(self.m.tick())
        self.assertEqual(self.m.sample(self)[1]['at'],10599)
        self.assertEqual(self.requests,2)
        self.key = 'two'
        self.assertEqual(self.m.sample(self)[0],'two')
        self.assertEqual(self.requests,3)
        self.assertIsNone(self.m.status('two')['background'])
        self.assertEqual(len(self.points('two')),1)
        self.assertEqual(len(self.points()),2)

    def test_interval_and_disable_survive_restart(self):
        for n in [1,2,5,10,0]:
            self.m.configure(n,self.key)
            self.assertEqual(self.new().minutes,n)
        for bad in (True,False,None,-1,3,0.5,'5',30):
            self.assertRaises(schedule.Problem,self.m.configure,bad,self.key)
        self.t += 10000
        self.assertFalse(self.m.tick())
        self.assertEqual(self.requests,0)
        self.m.configure(1,self.key)
        self.assertEqual(self.m.due(),self.t+60)

    def test_backoff_recovery(self):
        self.offline = True
        for delay in [600,1200,1800,1800]:
            self.t = self.m.due()
            self.assertTrue(self.m.tick())
            self.assertFalse(self.m.tick())
            self.assertEqual(self.m.due(),self.t+delay)
            self.assertNotIn('private',str(self.m.status(None)))
        self.offline = False
        self.m.sample(self)
        self.assertEqual(self.m.failures,0)
        self.assertEqual(self.m.due(),self.t+300)

    def test_reset_only_affects_its_window(self):
        self.m.sample(self)
        self.t += 300
        self.reset += 18000
        self.m.tick()
        self.assertEqual(len(self.points()),1)
        self.assertEqual(len(self.points(kind='week')),2)

    def test_api_pauses_usage_until_login_returns(self):
        self.api = True
        self.t += 300
        self.assertTrue(self.m.tick())
        self.assertEqual(self.m.due(),self.t+300)
        self.t += 900
        self.assertFalse(self.m.tick())
        self.assertEqual(self.requests,1)
        self.api = False
        self.t+=300
        self.assertTrue(self.m.tick())
        self.assertEqual(self.m.due(),self.t+300)

    def test_single_read_and_close(self):
        self.t += 300
        with ThreadPoolExecutor(8) as pool:
            self.assertEqual(sum(pool.map(lambda _:self.m.tick(),range(30))),1)
        self.assertEqual(self.requests,1)
        self.m.close()
        self.t += 300
        self.assertFalse(self.m.tick())

    def test_bad_preference_fails_closed(self):
        with self.store.tx() as db:
            db.execute('REPLACE INTO accountprefs VALUES(?,?)',(KEY,b'corrupt'))
        m = self.new()
        self.assertIsNone(m.due())
        self.assertTrue(m.error)
        m.configure(5,None)
        self.assertEqual(m.due(),10300)

    def test_configure_cannot_mutate_jobs_or_rules(self):
        desk = workspace.Workspace(self.store)
        desk.scope,desk.account = 'x','one'
        with patch.object(workspace,'Codex',side_effect=AssertionError):
            self.assertRaises(schedule.Problem,desk.run,'sampleInterval',dict(scope='y',minutes=0))
            self.assertEqual(desk.run('sampleInterval',dict(scope='x',minutes=2))['minutes'],2)
        with self.store.tx() as db:
            for t in ('jobs','policies','launch_checks','attempts'):
                self.assertFalse(db.execute('SELECT 1 FROM '+t).fetchone())

if __name__ == '__main__':unittest.main()
