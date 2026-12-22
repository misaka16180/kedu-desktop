"""Read-only workbench snapshots. Slow subscription I/O runs on its own lane."""
from collections import OrderedDict
import time
import uuid
from pathlib import Path
import os

from signals import threads, latest, unknown_quota
from bridge_core import Problem


class Roster:
    """A small metadata cache. A delivered message is always rechecked outside this cache."""
    def __init__(self):
        self.cache = OrderedDict()

    def list(self, client, data):
        query = str(data.get('query') or '').strip()[:180]
        try:
            exact = str(uuid.UUID(query.removeprefix('codex://threads/').strip('/')))
        except ValueError:
            exact = None
        cursor = data.get('cursor')
        pages = min(10, max(1, int(data.get('pages', 1))))
        rows, routes, missed = {}, {}, 0
        now = time.monotonic()
        for _ in range(pages):
            page = threads(client, exact, query, cursor)
            for row in page['data']:
                tid = row['id']
                stamp = tuple(row.get(k) for k in (
                    'updatedAt','model','reasoningEffort','modelProvider','name','cwd',
                    'canAcceptDirectInput','parentThreadId','source'))
                cached = self.cache.get(tid)
                if (cached and stamp[0] and stamp == cached[0] and now-cached[1] < 60
                        and cached[2]['state'] != '尚无终态' and (not data.get('force') or now-cached[1]<8)):
                    rows[tid] = cached[2]
                    continue
                try:
                    meta = latest(client, row, routes)
                except Problem as exc:
                    if exc.status in (503, 504):
                        raise
                    missed += 1
                    continue
                rows[tid] = meta
                self.cache[tid] = (stamp, now, meta)
                self.cache.move_to_end(tid)
                if len(self.cache) > 500:
                    self.cache.popitem(last=False)
            cursor = page.get('nextCursor')
            if not cursor:
                break
        return dict(items=list(rows.values()), cursor=cursor, missed=missed)


def profile_stamp():
    # File metadata only. Never open the login file.
    root=Path(os.getenv('CODEX_HOME') or Path.home()/'.codex')
    def stamp(name):
        try:
            st=(root/name).stat()
            return st.st_ino,st.st_mtime_ns,st.st_size
        except OSError:return None
    return stamp('auth.json'),stamp('config.toml')


def identity_for_view(desk,client,quota):
    from signals import active_key
    before=profile_stamp()
    hit=getattr(desk,'read_hint',None)
    if hit and before[0] and hit[0]==before and time.monotonic()-hit[2]<180:
        key=active_key(client,{})
        if key and key==hit[1] and profile_stamp()==before:
            return key,unknown_quota('local')
    key,identity=quota(client,identity_only=True)
    if before!=profile_stamp():raise Problem('登录状态正在变化，即将重新同步。')
    desk.read_hint=(before,key,time.monotonic()) if key and not key.startswith('api:') else None
    return key,identity


def snapshot(desk, client, quota, data):
    account, identity = identity_for_view(desk,client,quota)
    if not account:
        raise Problem('暂时无法核对登录账号。')
    if account != desk.account:
        desk.account, desk.scope = account, str(uuid.uuid4())
        desk.rows.clear()
        desk.explained.clear()
        desk.roster = Roster()
        desk.snap = None
    result = dict(scope=desk.scope)
    if data.get('roster'):
        result.update(desk.roster.list(client, data))
        desk.rows.update({t['id']: t for t in result['items']})
    # No subscription query, historical turn reconstruction, or delivery on idle sync.
    result.update(jobs=desk.listing(client if data.get('force') else None),
                  rules=desk.store.rules(account, desk.rows.values()),
                  default=desk.store.pref(account), syncedAt=int(time.time()))
    if data.get('scope') != desk.scope:
        result.update(quota=identity if identity.get('unavailable')=='api' else unknown_quota('loading'),
                      usage={})
    return result


def meter(desk, client, data):
    scope, account = desk.scope, desk.account
    if data.get('scope') != scope or not account:
        return dict(changedAccount=True)
    active, q, stats = desk.sampler.sample(client)
    if active != account or desk.scope != scope or desk.account != account:
        return dict(changedAccount=True)
    return dict(scope=scope, quota=q, usage=stats, sampling=desk.sampler.status(active))

