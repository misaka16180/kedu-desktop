"""Subscription window contract shared by the desktop and the dispatch worker.

Only the complete Codex bucket can declare a window absent. A read failure,
missing slot, malformed counter or expired reset is never that declaration.
"""
from math import isfinite

KEYS = {300: 'short', 10080: 'week'}
LABEL = {'short': '5 小时', 'week': '每周'}


def parse(bucket, allowed, stamp):
    q = {k: dict(left=None, reset=None, state='unknown') for k in LABEL}
    q.update(at=stamp, allowed=allowed if type(allowed) is bool else None,
             blocked=bool(bucket.get('rateLimitReachedType') or bucket.get('spendControlReached')),
             plan=bucket.get('planType') if isinstance(bucket.get('planType'), str) else None)
    active = []
    problem = ''
    for slot in ('primary', 'secondary'):
        if slot not in bucket:
            problem = '返回的额度信息不完整'
            continue
        row = bucket[slot]
        if row is None:
            continue
        if not isinstance(row, dict) or type(row.get('windowDurationMins')) is not int:
            problem = '额度周期无效'
            continue
        key = KEYS.get(row['windowDurationMins'])
        if not key or key in active:
            problem = '出现未知或重复的额度周期'
            continue
        active.append(key)
        used, reset = row.get('usedPercent'), row.get('resetsAt')
        if type(used) not in (int,float) or not 0 <= used <= 100 or not isfinite(used):
            problem = LABEL[key] + '用量无效'
        elif type(reset) is not int or reset <= stamp:
            problem = LABEL[key] + '重置时间待更新'
        else:
            q[key] = dict(left=round(100-used, 6), reset=reset, state='valid')
    if not active or problem or q['allowed'] is None:
        q.update(unavailable='invalid', reason=problem or '未取得完整的额度与使用许可')
    else:
        q['active'] = [k for k in LABEL if k in active]
        for key in LABEL:
            if key not in active:
                q[key]['state'] = 'absent'
    return q


def keys(q):
    # Older local snapshots had no declaration. Never waive a limit for them.
    return q.get('active', list(LABEL))


def fresh(q, stamp):
    active = keys(q)
    return (not q.get('unavailable') and bool(active)
            and all(k in LABEL and type(q[k].get('reset')) is int and q[k]['reset'] > stamp
                    and type(q[k].get('left')) in (float, int) and 0 <= q[k]['left'] <= 100
                    for k in active))


def check(q, limits, protected, stamp):
    if q.get('unavailable'):
        return q.get('reason') or ('当前使用 API 渠道，无法核验订阅额度' if q['unavailable']=='api'
                                    else '暂时无法读取订阅额度'), 0
    if 'active' in q and (not fresh(q, stamp) or not 0 <= stamp-q['at'] <= 60):
        return '等待有效的新额度读数', 0
    reasons, retry = [], 0
    for key in keys(q):
        label = LABEL[key]
        w = q.get(key) or {}
        left, reset, limit = w.get('left'), w.get('reset'), limits[key]
        if type(left) not in (float, int) or not 0 <= left <= 100:
            reasons.append(label+'额度未知')
        elif left <= limit:
            reasons.append(f'{label}剩 {left:g}%，须高于 {limit:g}%')
            if type(reset) is int and reset > stamp:
                retry = max(retry, reset + (305 if protected else 35))
    if not reasons and (q.get('allowed') is not True or q.get('blocked') is not False):
        reasons.append('服务端尚未允许使用普通额度')
    return '；'.join(reasons), retry


def recheck(job, stamp, reset=0):
    """Reset is an estimate. User times, provider Retry-After and jitter are hard bounds."""
    earliest = max(job['start'], job.get('waitUntil', 0), (job['target'].get('retryAt') or 0) if job['mode']=='auto' else 0)
    if reset > stamp:
        # Near a reset keep the existing small grace period for the proxy to catch up.
        due = min(reset, stamp + 300)
        if reset - due <= (305 if job['target'].get('protection') else 35):
            due = reset
    else:
        due = stamp + (60, 120, 300, 600)[min(3, max(0, job.get('tries', 1)-1))]
    return max(earliest, min(due, job['expires']))

