"""Desktop-only quota sampling. No queue, thread, routing or worker operations."""
import threading
import time
from bridge_core import Problem
from schedule import read, seal
from usage import observe
from windows_quota import fresh

KEY = 'desktopSampleMinutes62'
CHOICES = (0, 1, 2, 5, 10)


class Sampler:
    def __init__(self, store, client, quota, clock=None):
        self.store, self.client, self.quota, self.clock = store, client, quota, clock or time.time
        self.guard = threading.Condition()
        self.thread = None
        self.closed = False
        self.minutes = 0
        self.error = ''
        self.account = None
        self.last = self.background = self.backgroundError = None
        self.cached = None
        self.failures = 0
        self.api = False
        self.anchor = self.clock()
        try:
            with store.tx() as db:
                row = db.execute('SELECT body FROM accountprefs WHERE id=?', (KEY,)).fetchone()
                minutes = read(row) if row else 5
                self.validate(minutes)
                self.minutes = minutes
        except Exception:
            self.error = '无法读取采样设置，已暂停。请选择间隔重新保存。'

    @staticmethod
    def validate(minutes):
        if type(minutes) is not int or minutes not in CHOICES:
            raise Problem('请选择可用的后台采样间隔。')

    def due(self):
        if self.closed or not self.minutes:
            return None
        minutes=max(5,self.minutes) if self.api else self.minutes
        return self.anchor + 60 * min(30, minutes * 2 ** min(5, self.failures))

    def status(self, account):
        with self.guard:
            same = account == self.account
            due = self.due()
            return dict(minutes=self.minutes, last=self.last if same else None,
                        background=self.background if same else None, api=self.api,
                        nextAt=int(due) if due is not None else None,
                        error=self.error, failures=self.failures,
                        backgroundError=self.backgroundError if same else None)

    def configure(self, minutes, account):
        self.validate(minutes)
        with self.guard:
            try:
                with self.store.tx() as db:
                    db.execute('REPLACE INTO accountprefs VALUES(?,?)', (KEY, seal(minutes)))
            except Exception:
                raise Problem('未能保存后台采样间隔，已保留原设置。') from None
            self.minutes = minutes
            self.anchor = self.clock()
            self.failures = 0
            self.error = ''
            self.backgroundError = None
            self.guard.notify_all()
            return self.status(account)

    def failed(self, reason):
        self.cached = None
        self.anchor = self.clock()
        self.failures += 1
        self.error = reason
        self.guard.notify_all()

    def sample(self, client, background=False):
        # Serialize display reads only. The scheduler always gets a fresh, independent check.
        with self.guard:
            if not background and self.cached:
                account, q, stats = self.cached
                if (0 <= self.clock() - q['at'] < 6 and
                        fresh(q, self.clock())):
                    active, _ = self.quota(client, identity_only=True)
                    if active == account:
                        return account, q, stats
            self.cached = None
            try:
                account, q = self.quota(client)
            except Exception:
                self.failed('无法连接 Codex 或核对登录状态。')
                raise
            if self.account != account:
                self.account = account
                self.last = self.background = self.backgroundError = None
                self.failures = 0
            self.api = q.get('unavailable') == 'api'
            stats = {}
            if not self.api:
                if not fresh(q,self.clock()):
                    self.failed(q.get('reason') or '暂未取得有效的订阅额度。')
                    return account, q, stats
                periods = []
                stats = observe(self.store, account, q, history=periods)
                if periods:
                    q = dict(q, planPeriods=periods)
                if not stats:
                    self.failed('本机未能保存额度快照。')
                    return account, q, stats
                self.last = q['at']
                self.cached = (account, q, stats)
                if background:
                    self.background = self.last
            self.anchor = self.clock()
            self.failures = 0
            self.error = ''
            self.guard.notify_all()
            return account, q, stats

    def tick(self):
        with self.guard:
            due = self.due()
            if due is None or self.clock() < due:
                return False
            before = self.failures
            try:
                with self.client() as client:
                    if self.api:
                        active,_=self.quota(client,identity_only=True)
                        if active==self.account:
                            self.anchor=self.clock()
                            self.failures=0
                            self.error=''
                            return False
                    self.sample(client, background=True)
            except Exception:
                if before == self.failures:
                    self.failed('无法读取订阅额度，请检查 Codex 和登录状态。')
            self.backgroundError = dict(at=int(self.clock()), reason=self.error) if self.error else None
            return True

    def run(self, notify):
        while True:
            with self.guard:
                if self.closed:
                    return
                due = self.due()
                if due is None or due > self.clock():
                    self.guard.wait(None if due is None else max(0, due - self.clock()))
                    continue
            if self.tick():
                state = self.status(None)
                notify(dict(sampleReady=True, success=not state['failures'] and not state['api'],
                            sampling={k:state[k] for k in ('nextAt','minutes','api','error','failures')}))

    def start(self, notify):
        with self.guard:
            if self.thread is None:
                self.thread = threading.Thread(target=self.run, args=(notify,), daemon=True)
                self.thread.start()

    def close(self):
        with self.guard:
            self.closed = True
            self.guard.notify_all()
