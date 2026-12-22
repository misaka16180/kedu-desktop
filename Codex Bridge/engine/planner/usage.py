"""Account-local meter. Forecasts are informational; never a dispatch condition."""
import math
from statistics import median

WINDOWS={'short':(300,900,2700,7200,18000), 'week':(300,900,2700,7200,21600,43200,86400)}
MAX_GAP=12*60
RESET_SKEW=90  # align the displayed series only, never change the official reset

def extend(previous,window,stamp,kind):
    left=window.get('left');reset=window.get('reset')
    good=type(left) in (int,float) and 0<=left<=100
    if not good or type(reset)!=int or reset<=stamp:return {}
    points=previous.get('points',[]).copy()
    if points and stamp<points[-1][0]:return previous
    # Relative reset timestamps can drift by tens of seconds. Compare to a
    # fixed anchor so a chain of small shifts cannot mask a new period.
    anchor=previous.get('anchor',previous.get('reset',reset))
    if (not points or anchor<=stamp or abs(anchor-reset)>RESET_SKEW or left>points[-1][1]
            or stamp-points[-1][0]>MAX_GAP):
        points=[];anchor=reset
    # A refresh burst must not get more statistical weight than elapsed time.
    # Preserve the first observation of each drop, even in a manual refresh burst.
    if points and (stamp==points[-1][0] or len(points)>1 and points[-1][0]-points[-2][0]<10 and points[-1][1]==points[-2][1]==left):
        points.pop()
    points.append([stamp,left])
    cutoff=stamp-WINDOWS[kind][-1]
    while len(points)>2 and points[1][0]<=cutoff:points.pop(0)
    return dict(reset=reset,anchor=anchor,points=points)

def fit(points,horizon):
    end=points[-1][0];begin=end-horizon
    pts=[p for p in points if p[0]>=begin]
    if len(pts)<4:return None
    span=end-pts[0][0]
    if span<180:return None
    # Continuous-time least-squares slope on linearly joined samples.
    # The integrated regression kernel downweights the first and last step.
    def kernel(t):
        u=(t-pts[0][0])/span
        return u*u*(3-2*u)
    slope=0;changes=0;biggest=0
    for (a,x),(b,y) in zip(pts,pts[1:]):
        changes+=x>y;biggest=max(biggest,x-y)
        slope+=(kernel(b)-kernel(a))*(x-y)/(b-a)
    drop=pts[0][1]-pts[-1][1]
    average=drop*3600/span
    return dict(rate=.65*slope*3600+.35*average,span=span,drop=drop,changes=changes,
                biggest=biggest,average=average,count=len(pts))

def cadence_rate(pts,span):
    """Estimate integer debit cadence independently of repeated flat samples.
    Anchor on actual transitions, not arbitrary edges of the observation window.
    Ignore bursty debits, long pauses and widely spaced reads.
    """
    times=[];end=pts[-1][0]
    for (a,x),(b,y) in zip(pts,pts[1:]):
        if b<end-span or x==y:continue
        if b-a>90 or x-y!=1:return None
        times.append((a+b)/2)
    if len(times)<5:return None
    steps=[b-a for a,b in zip(times,times[1:])]
    mean=(times[-1]-times[0])/len(steps)
    if mean<20 or end-times[-1]>1.4*mean or max(steps)>2.2*mean:return None
    if median(abs(g-mean) for g in steps)>.39*mean:return None
    return 3600/mean

def predict(row,kind):
    pts=row.get('points',[])
    if not pts:return dict(state='unknown',points=[])
    at,left=pts[-1];span=at-pts[0][0];drop=pts[0][1]-left
    base=dict(points=pts,count=len(pts),span=span,drop=drop)
    if type(row.get('reset'))!=int or row['reset']<=at:return dict(base,state='unknown')
    if drop>0:base['lastDrop']=next((b for (a,x),(b,y) in reversed(list(zip(pts,pts[1:]))) if x>y),None)
    if left<=0:return dict(base,state='empty')
    if span<180 or len(pts)<4:return dict(base,state='warming')
    if not drop:return dict(base,state='flat')
    fits=[]
    for sec in WINDOWS[kind]:
        f=fit(pts,sec)
        if f and (not fits or f['span']!=fits[-1]['span']):fits.append(f)
    if not fits:return dict(base,state='warming')
    if fits[-1]['changes']<2:return dict(base,state='sparse')
    # Prefer the shortest reliable scale. Sparse weekly data needs longer baselines.
    ix=next((i for i,v in enumerate(fits) if v['drop']>=4 and v['changes']>=3),len(fits)-1)
    f=fits[ix];slower=fits[min(ix+1,len(fits)-1)]
    rate=f['rate'];other=slower['rate']
    gap=at-next(pts[i][0] for i in range(len(pts)-1,0,-1) if pts[i-1][1]>pts[i][1])
    fast=fits[ix-1] if ix else f
    # Follow sustained load changes. A single large step is weak evidence.
    dominant=f['biggest']>.65*f['drop']
    weight=.45 if dominant else .20 if abs(rate-other)<.35*rate else .08
    rate=rate*(1-weight)+other*weight
    if fast['changes']>=2 and fast['drop']>=2 and fast['rate']<rate*.65:
        rate=.16*rate+.84*fast['rate']
    # Recent regular drops are useful even when the latest debit falls at
    # the very edge of a regression window. Reject a mismatch after a rate switch.
    cadence=cadence_rate(pts,f['span'])
    if cadence is not None and not dominant and abs(cadence-rate)<=.25*rate:
        rate=.55*cadence+.45*rate
    if gap>max(150,1.35*3600/f['average']):
        rate*=max(.25,1-gap/f['span'])
    # Do not extrapolate an old burst across an extended plateau. Estimate
    # the step cadence during the active part, not across the pause itself.
    if gap>=max(360,2.5*(f['span']-gap)/f['drop']):return dict(base,state='idle')
    # Sensitivity range, not a statistical confidence interval. Include a full
    # integer step of quantization and disagreement across adjacent time scales.
    uncertainty=max(3600/f['span'],abs(rate-other)*.65,abs(rate-f['average']),rate*.10)
    if dominant:uncertainty=max(uncertainty,.65*rate)
    if fast['changes']>=2:uncertainty=max(uncertainty,abs(rate-fast['rate'])*.75)
    base.update(lastDrop=at-gap,changes=f['changes'],fitDrop=f['drop'],majorStep=dominant,
                margin=round(uncertainty,3),gap=gap)
    soon=at+max(0,left-1)*3600/(rate+uncertainty)
    late=at+(left+1)*3600/(rate-uncertainty) if rate>uncertainty else math.inf
    eta=at+left*3600/rate
    reset=row['reset']
    state='depletes' if round(eta)<reset else 'reset' if round(soon)>=reset else 'border'
    weak=f['changes']<3 or f['drop']<4 or uncertainty>.4*rate or f['count']<6 or min(eta,reset)-at>12*f['span']
    return dict(base,state=state,rate=round(rate,3),fitSeconds=f['span'],weak=weak,
                early=round(soon) if round(soon)<reset else None,late=round(late) if late<reset-.5 else None,
                eta=round(eta) if state=='depletes' else None,budget=round(left*3600/(reset-at),3))

def report_window(row,kind):
    from bisect import bisect_right
    result=predict(row,kind)
    pts=result['points']
    if not result.get('rate') or result['span']<1200:return result
    # Up to six non-overlapping five-minute holdouts. Never feed a held-out
    # observation into its own prediction or interpolate across its boundary.
    times=[p[0] for p in pts];end=len(pts)-1;errors=[]
    for _ in range(6):
        start=bisect_right(times,times[end]-300,0,end)-1
        if start<3:break
        seconds=times[end]-times[start]
        if seconds<=390:
            past=predict(dict(points=pts[:start+1],reset=row['reset']),kind)
            if past.get('rate'):
                expected=min(pts[start][1],past['rate']*seconds/3600)
                errors.append(abs(expected-(pts[start][1]-pts[end][1]))*300/seconds)
        end=start
    if len(errors)>=3:
        mae=sum(errors)/len(errors)
        result.update(checks=len(errors),error5=round(mae,2))
        if mae>max(1,result['rate']/24):result['weak']=True
        # Holdout errors are in points/5min. They can widen, never shrink, the range.
        if 12*mae>result['margin']:
            result['margin']=round(12*mae,3)
            at,left=pts[-1];r=result['rate'];u=result['margin']
            early=round(at+max(0,left-1)*3600/(r+u))
            late=round(at+(left+1)*3600/(r-u)) if r>u else None
            result.update(early=early if early<row['reset'] else None,
                          late=late if late and late<row['reset'] else None)
            if result['state']=='reset' and result['early']:result['state']='border'
    return result

def forecast(data):
    trends={k:report_window(data[k],k) for k in WINDOWS}
    short,week=trends['short'],trends['week']
    # A separate scenario: resume immediately after each assumed 5h reset.
    # Do not turn a simulated wait into a dispatch time.
    at=data['at']
    if week.get('eta') and short.get('rate'):
        first=data['short']['reset']
        run=min(first-at,data['short']['points'][-1][1]*3600/short['rate'])
        still=week['eta']-at-run
        if still>0:
            capacity=min(18000,100*3600/short['rate'])
            gaps=max(0,math.ceil(still/capacity)-1)
            end=round(first+still+gaps*(18000-capacity))
            if end>week['eta']:
                week.update(waitAdjusted=end if end<data['week']['reset'] else None)
    for kind,other in [('short','week'),('week','short')]:
        if trends[kind].get('eta') and (trends[other].get('state')=='empty' or
            (trends[other].get('eta') or math.inf)<trends[kind]['eta']):
            trends[kind]['limitedBy']=other
    return trends

# A plan may change while the weekly reset timestamp stays the same.
# Keep only plan identifiers and the bounds of consecutive verified snapshots.
# This history belongs to the desktop. The scheduler never reads it.
def plan_key(value):
    if not isinstance(value,str) or not value:return None
    slug=value.lower().replace('_','').replace('-','').replace(' ','')
    return {'plus':'plus','pro':'pro','prolite':'prolite','promax':'promax',
            'pro100':'prolite','pro200':'pro','pro500':'promax'}.get(slug,'other')

def _append_period(rows, sample):
    stamp=sample.get('at')
    plan=plan_key(sample.get('plan'))
    if type(stamp)!=int or not plan:return
    ends={k:(sample.get(k) or {}).get('reset') for k in WINDOWS}
    if not any(ends.values()):return
    for k,end in ends.items():
        if end is not None and (type(end)!=int or not stamp<end<=stamp+(18000 if k=='short' else 604800)+180):
            return
    last=rows[-1] if rows else None
    if last and stamp<last['last']:return
    if (last and plan==last['plan'] and all(
            (end is None and last[k] is None) or (end and last[k] and last[k]>stamp and
             abs(last[k]-end)<=RESET_SKEW) for k,end in ends.items())):
        last['last']=stamp
    else:
        rows.append(dict(plan=plan,first=stamp,last=stamp,**ends))

def _record_periods(db,account,previous,sample):
    from schedule import read,seal
    key='planPeriods87:'+account
    stored=db.execute('SELECT body FROM accountprefs WHERE id=?',(key,)).fetchone()
    old=read(stored) if stored else []
    rows=[dict(r) for r in old if sample['at']-31*86400<=r['last']<=sample['at']]
    # Bootstrap a verified previous observation on first launch after 8.6.
    if sample['at']-31*86400<=previous.get('at',0)<=sample['at']:
        _append_period(rows,previous)
    _append_period(rows,sample)
    rows=rows[-256:]
    if old!=rows:
        db.execute('REPLACE INTO accountprefs VALUES(?,?)',(key,seal(rows)))
    return rows

def observe(store,account,q,report=True,history=None):
    from schedule import seal,read
    if not account or q.get('unavailable'):return {}
    try:
        key='usage:'+account;stamp=q['at']
        with store.tx() as db:
            stored=db.execute('SELECT body FROM accountprefs WHERE id=?',(key,)).fetchone()
            old=read(stored) if stored else {}
            if old.get('at',0)>stamp:return {}
            if history is not None:
                try:history.extend(_record_periods(db,account,old,q))
                except (ValueError,KeyError,TypeError,AttributeError,OSError):
                    # Ledger attribution must not prevent a valid quota reading.
                    history.clear()
            if plan_key(q.get('plan'))!=plan_key(old.get('plan')):old={}
            data={k:extend(old.get(k,{}),q[k],stamp,k) for k in WINDOWS}
            data['at']=stamp
            data['plan']=q.get('plan')
            db.execute('REPLACE INTO accountprefs VALUES(?,?)',(key,seal(data)))
        if report:return forecast(data)
    except Exception:
        # An unavailable meter cannot block queue delivery or allow a stale send.
        return {}
