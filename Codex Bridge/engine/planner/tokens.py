"""Read-only, bounded current-account token telemetry. No message contents retained."""
from datetime import datetime
from pathlib import Path
import os,json,time,re,uuid
from signals import threads

FIELDS=('input_tokens','cached_input_tokens','output_tokens','reasoning_output_tokens','cache_write_input_tokens')
MAX_BYTES=16*1024*1024
ZERO=(0,)*5

def numbers(d):
    if not isinstance(d,dict):return None
    nums=tuple(d.get(key,0) for key in FIELDS)
    if not all(type(n)==int and 0<=n<2**53 for n in nums):return None
    i,c,o,r,w=nums
    if 'input_tokens' not in d or 'output_tokens' not in d or c>i or r>o or d.get('total_tokens',i+o)!=i+o:return None
    return nums

def path_for(home,t):
    raw=t.get('path') or ''
    if os.name=='nt':raw=raw.removeprefix('\\\\?\\')
    if raw.startswith(('\\\\','//')):raise ValueError('not local')
    root=(home/'sessions').resolve(strict=True);p=Path(raw)
    if not p.is_absolute() or not p.is_relative_to(root):raise ValueError('not session')
    p=p.resolve(strict=True);tid=str(uuid.UUID(t['id']))
    if not p.is_relative_to(root) or not re.fullmatch(r'rollout-[\dT:-]+-'+re.escape(tid)+r'(?:_[a-f0-9-]{36})?\.jsonl',p.name,re.I):raise ValueError('wrong path')
    return p

def allowance(limits,stamp):
    """Keep only the quota window evidence present on this generation, never a previous one."""
    if not isinstance(limits,dict) or limits.get('limit_id')!='codex':return None
    ends={};left={}
    for key in ('primary','secondary'):
        r=limits.get(key)
        if r is None:continue
        if not isinstance(r,dict):return None
        n,reset,used=r.get('window_minutes'),r.get('resets_at'),r.get('used_percent')
        if (type(n)!=int or n not in (300,10080) or n in ends or type(reset)!=int
            or not stamp-30<=reset<=stamp+n*60+180 or type(used) not in (int,float) or not 0<=used<=100):return None
        ends[n]=reset;left[n]=round(100-used,6)
    if not ends:return None
    plan=limits.get('plan_type')
    if plan is None:plan=''
    else:
        from usage import plan_key
        plan=plan_key(plan) or ('other' if plan else '')
    # Fixed slot order even when the API presents the weekly window first.
    # The last two optional slots are display-only observations. No extra I/O.
    return [ends.get(300),ends.get(10080),plan,left.get(300),left.get(10080)]

def parse(path,tid,size,limit=None,previous=None):
    if limit is None:limit=MAX_BYTES
    events=[];model=effort=None;prior=None;active=False;last=0;started=None;turn=None
    gap=0;baseline=0;prior_known=False;cut=False;changed=0
    with path.open('rb') as stream:
        head=json.loads(stream.readline(2**21))
        if head.get('type')!='session_meta' or head['payload']['id']!=tid:raise ValueError('identity')
        if previous:
            stream.seek(previous['position'])
            model,effort,prior,active,last,started,turn,gap,baseline,prior_known,cut,changed=(
                previous[k] for k in ('model','effort','prior','active','last','started','turn','gap','baseline','prior_known','cut','changed'))
        else:
            offset=max(stream.tell(),size-limit)
            if offset>stream.tell():
                stream.seek(offset-1);stream.readline(limit)
                cut=True
        position=stream.tell()
        while position<size:
            line=stream.readline(min(2097153,size-position))
            if not line.endswith(b'\n'):
                if len(line)<2097153:break
                while stream.tell()<size and not line.endswith(b'\n'):
                    line=stream.readline(min(2097153,size-stream.tell()))
                if not line.endswith(b'\n'):break
                position=stream.tell()
                continue
            position=stream.tell()
            if not (b'"turn_context"' in line[:100] or b'"event_msg"' in line[:100]):continue
            if b'"event_msg"' in line[:100] and not any(tag in line[:220] for tag in (b'"token_count"',b'"task_started"',b'"task_complete"',b'"turn_aborted"',b'"model_reroute"')):continue
            stamp=None
            try:
                if len(line)>2**21:raise ValueError('oversize')
                obj=json.loads(line);p=obj['payload'];stamp=int(datetime.fromisoformat(obj['timestamp']).timestamp())
                kind=p['type'] if obj['type']=='event_msg' else obj['type']
                if kind=='task_started':
                    active=True;turn=p.get('turn_id');started=changed=stamp;model=effort=None;last=stamp
                elif kind=='turn_context':
                    if (model,effort)!=(p.get('model'),p.get('effort')):changed=stamp
                    if p.get('turn_id') and p['turn_id']!=turn:active=None;started=None
                    model=p.get('model');effort=p.get('effort');turn=p.get('turn_id') or turn;last=stamp
                elif kind=='model_reroute':model=p.get('to_model');changed=last=stamp
                elif kind in ('task_complete','turn_aborted'):
                    if not turn or not p.get('turn_id') or p['turn_id']==turn:active=False;last=stamp
                elif kind=='token_count':
                    info=p.get('info')
                    if not info:continue
                    value=info.get('total_token_usage');current=numbers(value)
                    if current is None:gap=max(gap,stamp);continue
                    known='cached_input_tokens' in value
                    if prior and (current[0],current[2])==(prior[0],prior[2]):continue
                    if not baseline:baseline=stamp
                    if prior is None or current[0]<prior[0] or current[2]<prior[2]:
                        sub=info.get('last_token_usage');delta=numbers(sub)
                        if prior is not None or current!=delta or cut:gap=max(gap,stamp)
                        if cut and prior is None:delta=None
                        if delta and (delta[0]>current[0] or delta[2]>current[2]):delta=None
                        cache_known=bool(delta and 'cached_input_tokens' in sub)
                    else:
                        delta=tuple(x-y for x,y in zip(current,prior))
                        cache_known=known and prior_known
                    prior=current;prior_known=known
                    if delta is None:continue
                    i,c,o,r,w=delta
                    if not 0<=c<=i or not 0<=r<=o or w<0:gap=max(gap,stamp);cache_known=False
                    delta=(i,c if cache_known else 0,o,r if 0<=r<=o else 0,max(w,0))
                    if not delta[0]+delta[2]:continue
                    last=stamp
                    # Confirm single-generation usage only if the counters agree.
                    single=cache_known and numbers(info.get('last_token_usage'))==delta and 'cached_input_tokens' in info['last_token_usage']
                    events.append((stamp,model,effort,turn,delta,cache_known,single,allowance(p.get("rate_limits"),stamp) if single else None))
            except (KeyError,ValueError,TypeError,AttributeError,OverflowError,OSError):
                gap=max(gap,stamp or 2**53-1)
                if b'"token_count"' not in line[:220]:model=effort=None;active=None
    return dict(events=events,position=position,prior=prior,prior_known=prior_known,active=active,last=last,started=started,turn=turn,model=model,effort=effort,
                gap=gap,changed=changed,cut=cut,baseline=baseline)

def total(events):
    data=[sum(col) for col in zip(*(x[4] for x in events))] if events else list(ZERO)
    return dict(input=data[0],cached=data[1],output=data[2],reasoning=data[3],write=data[4],tokens=data[0]+data[2],cacheKnown=all(x[5] for x in events))

def pace(state,recent,at):
    # Only complete minutes from the current turn and model. Keep silent minutes in the denominator.
    start=max(state['changed'],state['started'] or at,state['gap'])
    count=min(5,(at-start)//60)
    if not state['active'] or count<3 or not recent or at-recent[-1][0]>120:return None
    bins=[[] for _ in range(count)]
    for e in recent:
        age=(at-e[0])//60
        if age<count and e[3]==state['turn'] and (e[1],e[2])==(state['model'],state['effort']):bins[age].append(e)
    if sum(bool(b) for b in bins)<2:return None
    weights=[count-i for i in range(count)]
    sums=[total(b) for b in bins]
    mean={key:sum(w*s[key] for w,s in zip(weights,sums))/sum(weights) for key in ('input','cached','output','write','tokens')}
    return dict(mean,minutes=count,cacheKnown=all(s['cacheKnown'] for s in sums),model=state['model'],effort=state['effort'])

def summarize(t,state,at,span):
    recent=[e for e in state['events'] if at-span<e[0]<=at]
    groups={};bins=[0]*15
    for e in recent:
        groups.setdefault(e[1:3],[]).append(e)
        bins[14-(at-e[0])*15//span]+=e[4][0]+e[4][2]
    detail=[dict(model=k[0],effort=k[1],**total(v)) for k,v in groups.items()]
    detail.sort(key=lambda d:-d['tokens'])
    active=state['active'];age=at-state['last']
    partial=state['gap']>at-span or (state['cut'] and (not state['baseline'] or state['baseline']>at-span))
    if not recent and not (active and 0<=age<300) and not partial:return None
    status='live' if active and 0<=age<150 else 'ended' if active is False and state['turn'] else 'pending'
    return dict(id=t['id'],name=(t.get('name') or '未命名会话')[:88],child=bool(t.get('parentThreadId')),provider=t.get('modelProvider'),
        model=state['model'] or t.get('model'),effort=state['effort'] if state['model'] else t.get('reasoningEffort'),
        fromContext=bool(state['model']),status=status,last=state['last'],groups=detail,bins=bins,partial=partial,pace=pace(state,recent,at),
        turnTokens=total([e for e in recent if e[3] and e[3]==state['turn']])['tokens'],**total(recent))

class Monitor:
    def __init__(self,home):self.home=home;self.cache={}
    def scan(self,c,span,now=None):
        if span not in (900,3600,18000):raise ValueError('range')
        at=int(time.time()) if now is None else now
        page=threads(c);items=[];skipped=0;cache={};seen=set();budget=64*1024*1024
        for t in page['data']:
            if t['id'] in seen or (t.get('updatedAt') or 0)<at-span-300:continue
            seen.add(t['id'])
            try:
                p=path_for(self.home,t);st=p.stat();key=(t['id'],p,st.st_size,st.st_mtime_ns)
                data=self.cache.get(key)
                if data is None:
                    if budget<min(st.st_size,MAX_BYTES):skipped+=1;continue
                    budget-=min(st.st_size,MAX_BYTES);data=parse(p,t['id'],st.st_size)
                cache[key]=data
                item=summarize(t,data,at,span)
                if item:items.append(item)
            except (OSError,KeyError,TypeError,ValueError,AttributeError):skipped+=1
        self.cache=cache
        items.sort(key=lambda v:-v['tokens'])
        return dict(at=at,span=span,items=items,skipped=skipped,more=bool(page.get('nextCursor') and page['data'] and (page['data'][-1].get('updatedAt') or 0)>=at-span))
