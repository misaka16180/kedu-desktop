"""Offline transitions using the real desktop meter and encrypted temporary preferences."""
import tempfile,unittest
from pathlib import Path
from unittest.mock import patch
import test_tokens,usage,schedule,sampler,tokens
from test_v7 import slot,snapshot
from test_adopt import stamp


class PlanHistory(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.store=schedule.Store(Path(folder.name)/'planner')
        self.start=stamp
        self.time=stamp
        self.week=stamp+400000
        self.user='a'
        self.n=0
        self.reset()
    def reset(self):
        def quota(client,identity_only=False):
            if not identity_only:self.n+=1
            return self.user,self.current
        self.m=sampler.Sampler(self.store,lambda:None,quota,lambda:self.time)
    def record(self,offset,plan,left,short=None):
        self.time=self.start+offset
        self.current=snapshot(slot(10080,left,self.week),
             slot(300,short,self.start+10000) if short is not None else None,at=self.time,plan=plan)
        user,q,trend=self.m.sample(None)
        self.assertEqual(self.user,user)
        self.assertEqual(q["at"],self.time)
        return q.get("planPeriods",[]),trend
    def test_plus_week_only_and_same_reset(self):
        self.record(0,"plus",44,4)
        old,stats=self.record(20,"plus",43,2)
        self.assertEqual(stats['week']['count'],2)
        periods,t=self.record(40,"prolite",72)
        self.assertEqual(len(old),1)
        self.assertEqual([(e['first']-stamp,e['last']-stamp,e['plan']) for e in periods],
                         [(0,20,'plus'),(40,40,'prolite')])
        self.assertEqual(t["week"]["count"],1)
        self.assertFalse(t['week'].get('rate'))
        self.assertFalse(t['short'].get('rate'))
        self.record(75,"pro_100",71)
        self.reset()
        periods,t=self.record(110,"pro",83)
        self.assertEqual(t["week"]["count"],1)
        self.assertEqual([r['plan'] for r in periods],['plus','prolite','pro'])
        self.assertEqual(periods[1]['last']-stamp,75)
        self.assertEqual(len({r['week'] for r in periods}),1)
        self.assertEqual(self.n,5)
        self.assertEqual(self.store.jobs(self.user),[])
        with self.store.tx() as db:
            body=db.execute("select body from accountprefs where id='planPeriods87:a'").fetchone()
            self.assertNotIn(b"prolite",body[0])
            self.assertEqual(schedule.read(body),periods)
    def test_weekly_reset_scope_and_expiry(self):
        self.week=stamp+100
        self.record(0,"prolite",8)
        self.record(80,"prolite",3)
        self.week=stamp+604900
        periods,t=self.record(100,"prolite",100)
        self.assertEqual(len(periods),2)
        self.assertEqual(t["week"]["count"],1)
        self.assertFalse(t['week'].get('rate'))
        self.user='b'
        other,t=self.record(130,"pro",100)
        self.assertEqual(len(other),1)
        self.assertEqual(other[0]['first'],stamp+130)
        self.user='a'
        self.week=stamp+33*86400
        periods,t=self.record(32*86400,"pro",98)
        self.assertEqual(len(periods),1)
        self.assertEqual(periods[0]['plan'],'pro')
    def test_unknown_then_plan(self):
        self.record(0,"plus",77,4)
        self.record(20,None,77,3)
        periods,t=self.record(40,"pro",75)
        self.assertEqual(t['week']['count'],1)
        self.assertEqual([x['plan'] for x in periods],['plus','pro'])
        self.assertEqual(tokens.allowance(dict(limit_id='codex',primary=dict(window_minutes=10080,
          used_percent=15,resets_at=self.week),plan_type="pro_200"),stamp)[2],"pro")
    def test_preserve_last_seen_before_update(self):
        usage.observe(self.store,'a',snapshot(slot(10080,68,self.week),plan='prolite',at=stamp))
        periods,_=self.record(300,"pro",80)
        self.assertEqual([s['plan'] for s in periods],['prolite','pro'])
        self.assertEqual(periods[0]['last'],stamp)
        self.assertEqual(self.n,1)
    def test_pause_and_tier_alias(self):
        self.record(0,"prolite",88)
        periods,t=self.record(30,"pro_100",87)
        self.assertEqual(len(periods),1)
        self.assertEqual(t['week']['count'],2)
        periods,t=self.record(1200,"proLite",86)
        self.assertEqual(len(periods),1)
        self.assertEqual(t['week']['count'],1)

if __name__=='__main__':unittest.main()
