import unittest,tempfile
from pathlib import Path
import test_tokens
import usage, workspace, schedule
class AllowanceTests(unittest.TestCase):
    def test_skew_no_drift_or_reset_bleed(self):
        d={}
        def append(t,reset,left):
            return usage.extend(d,dict(left=left,reset=reset),t,'week')
        for i in range(170):
            d=append(150+i*15,100000+(i*7)%50,98-(i//60))
        self.assertEqual(len(d['points']),170)
        self.assertGreater(usage.predict(d,'week')['rate'],0)
        self.assertEqual(len(append(2800,100090,96)['points']),171)
        self.assertEqual(len(append(2800,100091,96)['points']),1)
        self.assertEqual(len(append(2800,100005,99)['points']),1)
        self.assertEqual(len(append(4900,100005,96)['points']),1)
        d=dict(points=[[90,40]],anchor=100,reset=100)
        self.assertEqual(append(110,130,34)['points'],[[110,34]])
    def test_no_crossing_plans(self):
        with tempfile.TemporaryDirectory() as root:
            store=schedule.Store(Path(root)/"planner")
            def see(t,plan):
                return usage.observe(store,'user1',dict(at=t,plan=plan,short={},week=dict(left=56,reset=5000)))['week']
            self.assertEqual(see(500,'plus')['count'],1)
            self.assertEqual(see(520,'plus')['count'],2)
            self.assertEqual(see(540,'prolite')['count'],1)
            self.assertFalse(store.jobs('user1'))
if __name__=="__main__":unittest.main()
