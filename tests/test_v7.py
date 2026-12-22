"""Fresh snapshots, recovery in the same encrypted job, no live Codex writes."""
import time, unittest, tempfile
from unittest.mock import patch
from pathlib import Path
import test_adopt as lib
from test_adopt import s, signals, app, stamp
import monitor
import windows_quota as windows


def slot(length, left=95, reset=stamp+86400):
    return dict(windowDurationMins=length,usedPercent=100-left,resetsAt=reset)


def snapshot(first, second=None, *, at=stamp, allowed=True, plan="prolite", **kw):
    return windows.parse(dict(primary=first, secondary=second, planType=plan,**kw),allowed,at)


class Windows(unittest.TestCase):
    def gate(self,q):
        with patch.object(s,"now",return_value=stamp):
            return s.gate(q,dict(short=5,week=5),dict(route='protected', protection=dict(floors={'short':5})))[0]

    def test_primary_is_not_always_five_hours(self):
        for plan in ('prolite','plus','pro','future'):
            q=snapshot(slot(10080),plan=plan)
            self.assertEqual(q['active'],['week'])
            self.assertEqual(q['week']['left'],95)
            self.assertEqual(q['short']['state'],'absent')
            self.assertFalse(self.gate(q))
            self.assertFalse(self.gate(snapshot(None,slot(10080),plan=plan)))
            self.assertFalse(self.gate(snapshot(slot(300),plan=plan)))
            self.assertIn('每周',self.gate(snapshot(slot(10080,5),plan=plan)))
            for pair in [(slot(300,5),slot(10080)),(slot(10080),slot(300,5))]:
                self.assertIn('5 小时',self.gate(snapshot(*pair,plan=plan)))
            self.assertFalse(self.gate(snapshot(slot(10080),slot(300,6),plan=plan)))

    def test_uncertain_never_passes(self):
        weekly=slot(10080)
        for q in [snapshot(None),snapshot({},weekly),snapshot(slot(43200),weekly),
            snapshot(weekly,weekly), snapshot(slot(300,reset=stamp),weekly),
            snapshot(slot(300,102),weekly), snapshot(slot(300,-1),weekly),
            snapshot(weekly,allowed=None),snapshot(weekly,allowed=False),
            snapshot(weekly,rateLimitReachedType='weekly'),
            snapshot(weekly,spendControlReached=True),
            snapshot(weekly,at=stamp-61),snapshot(weekly,at=stamp+2),
            windows.parse(dict(primary=weekly),True,stamp),
            signals.unknown_quota('offline')]:
            self.assertTrue(self.gate(q),q)
        for v in (None,False,'4',float('nan'),float('inf')):
            self.assertTrue(self.gate(snapshot(dict(weekly,usedPercent=v))))
        self.assertFalse(s.gate(signals.unknown_quota('offline'),{},dict(route='third'))[0])

    def test_directory_events_cannot_postpone_work_forever(self):
        with tempfile.TemporaryDirectory() as tmp,patch('time.time',return_value=100) as t:
            m=monitor.Monitor(s.Store(Path(tmp)/'planner'),Path(tmp))
            for i in range(8):
                t.return_value=100+i
                m.schedule(['same'])
            self.assertEqual(m.delay(),108)
            m.version='v'
            m.restart=1000
            m.sweep=405
            p=dict(enabled=True,version='v')
            t.return_value=405
            m.setup(p)
            self.assertEqual(m.queue[None],405)
            self.assertEqual(m.sweep,705)


class Recovery(unittest.TestCase):
    config=lib.Adoption.config
    job=lib.Adoption.job
    refresh=lib.Adoption.refresh
    def setUp(self):
        lib.Adoption.setUp(self)
        self.env.enter_context(patch.object(s,'quota',side_effect=lambda *a,**kw:(self.account,self.q)))
        self.env.enter_context(patch.object(app,'quota',side_effect=lambda *a,**kw:(self.account,self.q)))
        self.config(minShort=5,minWeek=5,spread=[30,30])
    def run_due(self):
        j=self.job()
        self.clock.return_value=j['due']
        self.store.execute(j)
        return self.job()
    def start(self):
        self.q=snapshot(slot(300,5,stamp+14400),slot(10080),plan='plus')
        self.store.adopt_historical('A',self.t,self.q,self.p['version'])
        j=self.job()
        self.assertEqual(j['due'],stamp+300)
        self.assertEqual(j['estimatedResetCheck'],stamp+14435)
        return j
    def test_upgrade_during_wait(self):
        first=self.start()
        self.q=snapshot(slot(10080),at=first['due'])
        draw=self.run_due()
        self.assertEqual(draw['waitUntil'],stamp+330)
        self.assertFalse(self.f.writes)
        self.q=snapshot(slot(10080),at=draw['due'])
        self.store=s.Store(self.folder)
        current=self.run_due()
        self.assertEqual(current['state'],'queued')
        self.assertEqual(current['quotaWindows'],['week'])
        self.assertEqual(first['client'],current['client'])
        self.store.execute(first)
        self.store.execute(draw)
        self.store.execute(current)
        self.assertEqual(len(self.f.writes),1)
        self.assertEqual(self.f.writes[0]['input'],[dict(type='text',text='继续')])
    def test_offline_recovery_and_newer_turn(self):
        j=self.start()
        self.q=signals.unknown_quota('offline')
        for delay in (60,120,300,600,600):
            j=self.run_due()
            self.assertEqual(j['state'],'waiting')
            self.assertEqual(j['due']-self.clock.return_value,delay)
        self.q=snapshot(slot(10080),at=j['due'])
        j=self.run_due()
        self.assertIn('waitUntil',j)
        self.f.turn.update(id=lib.uid(),startedAt=j['due']-10,status='inProgress',completedAt=None)
        self.assertEqual(self.run_due()['state'],'skipped')
        self.assertFalse(self.f.writes)
    def test_account_changed_during_check(self):
        j=self.start()
        self.q=snapshot(slot(10080),at=j['due'])
        self.run_due()
        with patch.object(s,'quota',side_effect=lambda c,identity_only=False:('B' if identity_only else 'A',self.q)):
            self.assertEqual(self.run_due()['state'],'paused')
        self.assertFalse(self.f.writes)
    def test_hard_bounds(self):
        j=self.start()
        for attr in ('start','waitUntil','retryAt'):
            k={**j,'target':dict(j['target'])}
            (k['target'] if attr=='retryAt' else k)[attr]=stamp+4000
            self.assertEqual(windows.recheck(k,stamp,stamp+7000),stamp+4000)
    def test_live_refresh_no_delivery_and_cache(self):
        scope=self.desk.scope
        current=self.desk.run('sync',dict(scope=scope,roster=True))
        self.assertEqual(current['items'][0]['turn'],self.t['turn'])
        self.assertNotIn('quota',current)
        count=self.f.reads
        self.desk.run('sync',dict(scope=scope,roster=True))
        self.assertEqual(self.f.reads-count,1)
        self.f.thread.update(updatedAt=stamp+1)
        self.f.turn.update(status='completed')
        self.assertEqual(self.desk.run('sync',dict(scope=scope,roster=True))['items'][0]['state'],'已结束')
        self.account='B'
        moved=self.desk.run('sync',dict(scope=scope))
        self.assertNotEqual(moved['scope'],scope)
        self.assertFalse(self.desk.rows or moved['jobs'] or self.f.writes)
        self.assertEqual(self.desk.run('readMeter',dict(scope=scope)),dict(changedAccount=True))
    def test_weekly_reset_time_checked_server_side(self):
        q=self.q=snapshot(slot(10080))
        req=dict(mode='message',confirmed=True,batch=lib.uid(),targets=[dict(id=self.t['id'])],anchor='reset',text='hello',resetKey='week',grace=3600,due=q['week']['reset']+35)
        with self.assertRaises(s.Problem):self.desk.run('save',{**req,'resetKey':'short'})
        with self.assertRaises(s.Problem):self.desk.run('save',{**req,'due':req['due']+5})
        self.desk.run('save',req)
        self.assertEqual(self.job()['start'],q['week']['reset']+35)
        self.assertFalse(self.f.writes)


if __name__=='__main__':unittest.main(verbosity=2)
