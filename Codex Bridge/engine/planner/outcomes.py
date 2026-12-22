"""Describe what prevented a wakeup, never infer that a later turn was successful."""
from bridge_core import Problem

LEGACY_NOTE = '线路、保护状态或模型已改变，未自动投递。'
NEWER = '已有新轮次，未重复发送。'
UNCLEAR = '旧版未记录具体差异，无法确认是否更换线路。'

class NotSent(Problem):
    def __init__(self, code, reason, *, started=None, next_turn=None):
        super().__init__(reason,409)
        self.outcome = dict(code=code)
        if isinstance(started,int) and started>0:
            self.outcome.update(started=started,nextTurn=next_turn)

def check_identity(original, fresh):
    # No comparisons between a failed turn's protection record and a new turn.
    if not fresh.get('turn'):
        raise NotSent('no_evidence','未找到原轮次，未发送。')
    if fresh['turn']!=original.get('turn'):
        if fresh.get('started') and original.get('ended') and fresh['started']>=original['ended']:
            raise NotSent('newer_turn',NEWER,started=fresh['started'],next_turn=fresh['turn'])
        raise NotSent('turn_changed','当前轮次与原轮次不同，未重复发送。')

def check_route(original, fresh):
    for keys,code,reason in (
        (('model',),'model','同一轮次记录的模型已改变。'),
        (('protection',),'protection','同一轮次的额度保护信息不一致。'),
        (('route','destination','routeStamp'),'route','原轮次的线路或提供方配置已改变。'),
        (('routeModel',),'route_model','原轮次的实际路由模型记录不一致。'),
        (('retryAt',),'retry_time','渠道建议的重试时间已变化。'),
    ):
        if any(fresh.get(k)!=original.get(k) for k in keys):
            raise NotSent(code,reason+'未自动投递。')

def explain_legacy(c,job):
    """Read-only reconstruction. Limit to metadata and the immediate successor.
    The job is a response copy, not a write to the encrypted schedule journal.
    """
    target=job['target']
    if job.get('state')!='skipped' or job.get('mode')!='auto' or job.get('note')!=LEGACY_NOTE:
        return
    job.update(note=UNCLEAR,outcome={'code':'legacy','reconstructed':True})
    from signals import threads
    if not target.get('turn') or not target.get('ended') or not job.get('updated'):return
    try:
        matches=threads(c,target['id'])['data']
        if len(matches)!=1 or matches[0]['id']!=target['id'] or matches[0].get('cwd')!=target.get('cwd'):return
        data=c.call('thread/turns/list',threadId=target['id'],itemsView='notLoaded',
                    sortDirection='desc',limit=32)['data']
        i=next((i for i,row in enumerate(data) if row.get('id')==target['turn']),None)
        if not i or data[i].get('completedAt')!=target['ended']:return
        successor=data[i-1]
        start=successor.get('startedAt')
        # Same-second ordering cannot be reconstructed from these timestamps.
        if not (type(start) is int and target['ended']<=start<job['updated'] and successor.get('id')):return
        job.update(note=NEWER,outcome=dict(code='newer_turn',reconstructed=True,
                   started=start,nextTurn=successor['id']))
    except (Problem,OSError,ValueError,KeyError,TypeError,AttributeError):
        return
