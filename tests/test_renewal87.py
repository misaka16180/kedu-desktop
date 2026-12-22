"""Exercise the unchanged worker on encrypted temporary jobs. No live service."""
import unittest
import test_v7 as v7
from test_v7 import stamp, snapshot, slot


class QueueRenewal(unittest.TestCase):
    def setUp(self):
        self.r = v7.Recovery()
        self.addCleanup(self.r.doCleanups)
        self.r.setUp()
        self.reset = stamp + 3600
        self.r.q = self.reading(0, "prolite", 5)
        self.r.store.adopt_historical("A",self.r.t,self.r.q,self.r.p["version"])
        self.initial = self.r.job()
        self.assertEqual(self.initial["due"],stamp+300)
        self.assertFalse(self.r.f.writes)

    def reading(self,delta,plan,left,reset=None,allowed=True):
        return snapshot(slot(10080,left,reset or self.reset),plan=plan,at=stamp+delta,allowed=allowed)

    def verify_one(self,j,plan,left,reset=None):
        r=self.r
        self.assertFalse(r.f.writes)
        self.assertEqual(j["waitUntil"],j["due"])
        r.q=self.reading(j["due"]-stamp,plan,left,reset)
        r.store=v7.s.Store(r.folder)
        item=r.run_due()
        self.assertEqual(item["state"],"queued")
        self.assertEqual(item["quotaWindows"],["week"])
        self.assertEqual(self.initial["client"],item["client"])
        for replay in [self.initial,j,item]:r.store.execute(replay)
        self.assertEqual(len(r.f.writes),1)
        self.assertEqual(r.f.writes[0]["input"],[dict(type="text",text="继续")])

    def test_same_week_small_then_large_plan(self):
        r=self.r
        r.q=self.reading(300,"pro",5)
        wait=r.run_due()
        self.assertEqual(wait["state"],"waiting")
        self.assertEqual(wait["due"],stamp+600)
        self.assertFalse(r.f.writes)
        r.q=self.reading(600,"pro",24)
        draw=r.run_due()
        self.assertEqual(draw["due"],stamp+630)
        self.verify_one(draw,"pro",24)

    def test_weekly_new_window(self):
        r=self.r
        self.reset=stamp+300
        r.q=self.reading(300,"prolite",96,self.reset+604800)
        draw=r.run_due()
        self.verify_one(draw,"prolite",96,self.reset+604800)

    def test_later_downgrade_before_dispatch(self):
        r=self.r
        r.q=self.reading(300,"pro",64)
        draw=r.run_due()
        self.assertEqual(draw["due"],stamp+330)
        r.q=self.reading(330,"prolite",1)
        wait=r.run_due()
        self.assertEqual(wait["state"],"waiting")
        self.assertFalse(r.f.writes)

    def test_incomplete_authorization(self):
        r=self.r
        r.q=self.reading(300,"pro",60,allowed=False)
        self.assertEqual(r.run_due()["state"],"waiting")
        self.assertFalse(r.f.writes)


if __name__=="__main__":unittest.main()
