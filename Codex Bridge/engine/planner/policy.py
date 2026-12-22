"""Rules are user-granted capabilities. Revoke pending work in the same transaction."""
import hashlib,uuid,time
from signals import require,failure,external

KINDS=('quota','network')
FLOORS={'short':'minShort','week':'minWeek'}

def threshold(value):
    require(type(value) is int and 0<=value<=99,'剩余额度门槛须为 0–99 的整数。')
    return value

def floors(p,t):
    row=p.get('overrides',{}).get(t['id'],{})
    proxy=(t.get('protection') or {}).get('floors',{})
    return {w:max(proxy.get(w,0),threshold(row[k] if row.get(k) is not None else p.get(k,0))) for w,k in FLOORS.items()}

def spread(value):
    if not value and value in (None, []):return []
    require(isinstance(value,list) and len(value)==2 and all(type(s) is int for s in value)
            and 1<=value[0]<=value[1]<=1800,'随机等待须为 1–1800 秒，最长不能小于最短。')
    return list(value)

def spacing(p,tid):
    pair=p.get('overrides',{}).get(tid,{}).get('spread')
    return spread(p.get('spread') if pair is None else pair)

def old_worker(root,capability='control40.lock'):
    from runtime import Lease
    worker=Lease(root/'worker.lock');current=Lease(root/capability)
    try:return not worker.acquire() and current.acquire()
    finally:current.close();worker.close()

def blank(account):
    return dict(account=account,spread=[],enabled=False,quota=False,network=False,minShort=5,minWeek=0,text='继续',openAfter=False,wakeStalled=False,overrides={},version='',since=0)

def effective(p,tid):
    row=p['overrides'].get(tid,{})
    return tuple(row[k] if row.get(k) is not None else p[k] for k in KINDS)+(row.get('text') or p['text'],p['openAfter'])

def applies(p,t,allow_past=False):
    if not p or not p['enabled'] or not t.get('autoOk') or t.get('cause') not in KINDS:return False
    if not t.get('turn') or type(t.get('ended'))!=int or t['ended']<=0:return False
    tid=t['id'];row=p['overrides'].get(tid,{})
    boundaries=[p['since'],row.get('since',0),p.get('removed',{}).get(tid,0)]
    if t.get('protection') or t.get('route')=='switch':boundaries.append(p.get('proxySince'))
    if t.get('compactProtection'):boundaries.append(p.get('compactSince',p['since']))
    if t.get('route')=='switch':boundaries.append(p.get('routeSince'))
    if external(t) or t.get('route')=='unverified' or t.get('timedLimit'):
        boundaries.append(p.get('channelsSince'))
    if p.get('account','').startswith('api:') and (
            not external(t) or 'api:'+str(t.get('routeStamp'))!=p['account']):return False
    # Explicit adoption waives only the dates, never an absent grant.
    if None in boundaries or not effective(p,tid)[KINDS.index(t['cause'])]:return False
    return allow_past or t['ended']>max(boundaries)

def expires_at(t):return t['ended']+(3600 if t['cause']=='network' else 8*86400)

def authorized(p,j):
    t=j['target']
    if not j.get('historical'):return applies(p,t)
    return (j.get('grantVersion')==p['version'] and applies(p,t,True)
            and effective(p,t['id'])[2:]==(j['text'],j['openAfter']))

def attempt_limit(db,p,t,stamp,cid=None):
    if cid and db.execute('SELECT 1 FROM attempts WHERE id=?',(cid,)).fetchone():return '自动续跑本身失败，不连锁唤醒'
    if db.execute('SELECT 1 FROM attempts WHERE target=? AND stamp>?',(target_key(p,t),stamp-1800)).fetchone():return '同会话 30 分钟内只尝试一次'
    if db.execute('SELECT count(*) FROM attempts WHERE stamp>?',(stamp-86400,)).fetchone()[0]>=12:return '本机 24 小时已达 12 次上限'

def verified_input(c,t):
    turns=c.call('thread/turns/list',threadId=t['id'],itemsView='summary',sortDirection='desc',limit=1)['data']
    a=turns[0] if turns else {};user=[i for i in a.get('items',[]) if i.get('type')=='userMessage']
    if a.get('id')!=t['turn']:
        from outcomes import check_identity
        check_identity(t,dict(turn=a.get('id'),started=a.get('startedAt')))
    if failure(a)!=t['cause'] or a.get('completedAt')!=t['ended']:return '终态已变化',None
    if len(user)!=1:return '不是单一用户消息轮次',None
    require(not c.call('thread/queue/list',threadId=t['id'],limit=1)['data'],'已有消息排队，不重复续跑。')
    return None,user[0].get('clientId')

def pending_jobs(db,stamp):
    from schedule import read
    return [read(r) for r in db.execute("SELECT body FROM jobs WHERE state IN ('ready','waiting','paused','unknown','queued','seen') OR due>?",(stamp-120,))]

def conflict(p,t,other):
    from schedule import ACTIVE
    return any(o['account']==p['account'] and o['target']['id']==t['id'] and
               (o['state'] in ACTIVE or o['state'] in ('unknown','queued','seen') and o['target'].get('turn')==t['turn']) for o in other)

def public(p):return {k:v for k,v in p.items() if k not in ('account','removed')}

def target_key(p,t):return hashlib.sha256((p['account']+':'+t['id']).encode()).hexdigest()

class Policy:
    def policy(self,db,account=None):
        from schedule import read
        row=db.execute('SELECT body FROM policies WHERE id=?',(account,)).fetchone() if account else db.execute('SELECT body FROM policies WHERE enabled=1').fetchone()
        if not row:return blank(account)
        p=read(row)
        p.setdefault('wakeStalled',False)
        if 'compactSince' not in p:
            start=db.execute("SELECT body FROM accountprefs WHERE id='compactSince61'").fetchone()
            p['compactSince']=read(start) if start else p['since']
        for k in FLOORS.values():p.setdefault(k,0)
        return p
    def rules(self,account,targets=()):
        from schedule import read
        from runtime import Lease
        with self.tx() as db:
            from control_room import held
            raw=self.policy(db,account);p=public(raw);p['held']=held(db)
            candidates=[t for t in targets if t.get('cause') in KINDS and t.get('autoOk')]
            if candidates:
                from schedule import now
                stamp=now();other=pending_jobs(db,stamp);legacy=old_worker(self.root)
                p['adoptions']={t['id']:self.adoption(db,raw,t,stamp,other,legacy) for t in candidates}
            row=db.execute("SELECT body FROM accountprefs WHERE id='monitor'").fetchone()
            status=read(row) if row else {}
        if status.get('version')==p['version']:
            p['monitorAt']=status.get('at')
            p['nextSweep']=status.get('nextSweep')
        if p['enabled']:
            lease=Lease(self.root/'worker.lock')
            if lease.acquire():lease.close();p['status']='监听未启动，请重新打开面板'
            else:p['status']=status.get('note') if status.get('version')==p['version'] else '正在启动'
        p['legacyWorker']=old_worker(self.root)
        p['noLaunchChecks']=old_worker(self.root,'wake61.lock')
        if p['legacyWorker']:p['status']='旧版后台运行中'
        if p['held']:p['status']='运行中心已暂停'
        return p
    def stop_rules(self,db):
        from schedule import read,seal
        for r in db.execute('SELECT body FROM policies WHERE enabled=1').fetchall():
            p=read(r);p.update(enabled=False,version=str(uuid.uuid4()))
            db.execute('UPDATE policies SET enabled=0,body=? WHERE id=?',(seal(p),p['account']))
        for r in db.execute("SELECT body FROM jobs WHERE state IN ('ready','waiting','paused')").fetchall():
            j=read(r)
            if j['mode']=='auto':self.update(db,j,'cancelled','已关闭自动续跑')
    def configure(self,account,d,rows,*,preview=False):
        from schedule import read,seal,now
        require(account and d.get('confirmed') is True,'请先核对自动规则。')
        p=blank(account);stamp=now()
        for k in (*KINDS,'enabled','openAfter'):
            require(type(d.get(k)) is bool,'请检查开关。');p[k]=d[k]
        p['text']=d['text'].strip()
        require(0<len(p['text'])<=8000 and len(d['overrides'])<=200,'请填写提示词，单独规则最多 200 条。')
        with self.tx() as db:
            # Same validation and transition for preview and apply. No worker I/O here.
            if preview:db.execute('SAVEPOINT review')
            old=self.policy(db,account)
            p['spread']=spread(d.get('spread',old.get('spread')))
            p['compactSince']=old.get('compactSince',stamp)
            p['wakeStalled']=d.get('wakeStalled',old.get('wakeStalled',False))
            require(type(p['wakeStalled']) is bool,'请核对唤醒方式。')
            if p['openAfter']:p['wakeStalled']=False
            if p['enabled'] and p['wakeStalled']:
                require(not old_worker(self.root,'wake61.lock'),'当前排班后台未升级，暂不能开启延迟唤醒。')
            def active():
                return {j['key']:j for j in (read(row) for row in db.execute(
                    "SELECT body FROM jobs WHERE state IN ('ready','waiting','paused')"))
                    if j.get('mode')=='auto' and j.get('account')==account}
            before_jobs=active()
            signature=hashlib.sha256(repr(sorted((key,j['version']) for key,j in before_jobs.items())).encode()).hexdigest()
            if not preview and 'reviewed' in d:
                require(signature==d['reviewed'],'待办已有变化，请重新核对影响范围。')
            require(old['version']==d['version'],'规则已变化，请刷新后重试。')
            switching=p['enabled'] and old_worker(self.root)
            if switching:
                require(d.get('switchWorker') is True and old['enabled'],'旧版后台仍在运行，请刷新并核对切换提示。')
                require(not db.execute("SELECT 1 FROM jobs WHERE state IN ('ready','waiting','paused') LIMIT 1").fetchone(),'尚有待执行或暂停的安排，未切换后台。请先核对安排，或重启电脑后重新打开面板。')
            for k in FLOORS.values():p[k]=threshold(d.get(k,old[k]))
            if p['enabled'] and 'minShort' in d:p['proxySince']=old.get('proxySince',stamp) if old['enabled'] else stamp
            if p['enabled'] and d.get('confirmRoutes') is True and 'proxySince' in p:
                p['routeSince']=old.get('routeSince',stamp) if old['enabled'] else stamp
            if p['enabled'] and d.get('confirmChannels') is True:
                p['channelsSince']=old.get('channelsSince',stamp) if old['enabled'] else stamp
            if p['enabled']:require(self.policy(db)['account'] in (None,account),'另一账号正在守护。请先在待执行页全部暂停。')
            p.update(version=str(uuid.uuid4()),since=old['since'] if old['enabled'] else stamp)
            p['removed']={k:v for k,v in old.get('removed',{}).items() if v>=stamp-8*86400}
            for tid,r in d['overrides'].items():
                before=old['overrides'].get(tid);t=rows.get(tid)
                require(str(uuid.UUID(tid))==tid and (before or t and (t.get('autoConfig') or t['autoOk'])),'请重新选择普通主会话。')
                o=dict(name=(before or t)['name'],text=r['text'].strip())
                require(len(o['text'])<=8000,'提示词过长。')
                for k in KINDS:
                    require(r[k] is None or type(r[k]) is bool,'无效的单独规则。');o[k]=r[k]
                for k in FLOORS.values():
                    value=r.get(k,(before or {}).get(k));o[k]=None if value is None else threshold(value)
                spec=r.get('spread',(before or {}).get('spread'))
                o['spread']=None if spec is None else spread(spec)
                p['overrides'][tid]=o
                o['since']=(before or {}).get('since',0) if effective(old,tid)==effective(p,tid) else stamp
            for tid in old['overrides'].keys()-p['overrides'].keys():
                if effective(old,tid)!=effective(p,tid):p['removed'][tid]=stamp
            if p['enabled'] and (p['spread'] or any(o.get('spread') for o in p['overrides'].values())):
                require(not old_worker(self.root,'spacing60.lock'),'当前后台尚不支持随机等待。请先在设置中核对后台版本。')
            changed_global=any(old[k]!=p[k] for k in (*KINDS,'text','openAfter'))
            if p['enabled']:
                require(any(p[k] or any(o[k] is True for o in p['overrides'].values()) for k in KINDS),'请至少开启一种全局或单独的条件。')
                if changed_global:p['since']=stamp
            if switching:
                # Previous workers exit on a plan signal with no enabled policy or work.
                # Stage disabled so a crash cannot leave it dispatching under stale rules.
                p.update(since=stamp,enabled=False)
            db.execute('REPLACE INTO policies VALUES(?,?,?)',(account,int(p['enabled']),seal(p)))
            for r in db.execute("SELECT body FROM jobs WHERE state IN ('ready','waiting','paused')").fetchall():
                j=read(r)
                if j['account']!=account or j['mode']!='auto':continue
                t=j['target'];tid=t['id']
                # Timestamps are second-resolution. Compare intent even for two saves in the same second.
                if changed_global or effective(old,tid)!=effective(p,tid) or not authorized(old,j):
                    self.update(db,j,'cancelled','规则变化，已撤销本次接管' if j.get('historical') else '规则变化，已撤销自动安排');continue
                if j.get('historical'):j['grantVersion']=p['version']
                if not authorized(p,j):self.update(db,j,'cancelled','规则变化，已撤销自动安排')
                elif not external(t) and floors(old,t)!=floors(p,t):
                    j['tries']=0
                    if j['state']=='paused':self.update(db,j,'paused',j['note'])
                    else:self.update(db,j,'ready','门槛已调整，等待核验',max(stamp,j['start']))
                elif j.get('historical'):self.update(db,j,j['state'],j['note'])
            if preview:
                effects=[]
                for key,previous in before_jobs.items():
                    current=self.lookup(db,key)
                    if previous['version']==current['version']:continue
                    change='撤销' if current['state']=='cancelled' else '保持暂停' if current['state']=='paused' else '重新核验' if current['version']!=previous['version'] and current.get('note')!=previous.get('note') else '更新规则版本'
                    effects.append(dict(name=current['target']['name'],id=current['target']['id'],change=change))
                db.execute('ROLLBACK TO review')
                db.execute('RELEASE review')
                return dict(reviewed=signature,effects=effects)
        if switching:
            from schedule import ring,Lease
            ring(self.root,'plan')
            lease=Lease(self.root/'worker.lock')
            try:
                for _ in range(60):
                    if lease.acquire():break
                    time.sleep(.05)
                else:require(False,'旧版后台仍在退出，规则已存为关闭状态。请刷新后重新开启。')
                with self.tx() as db:
                    require(self.policy(db,account)['version']==p['version'] and not self.policy(db)['enabled'],'规则已变化，请刷新核对。')
                    p.update(enabled=True,since=now(),version=str(uuid.uuid4()))
                    db.execute('REPLACE INTO policies VALUES(?,?,?)',(account,1,seal(p)))
            finally:lease.close()
        return public(p)
    def adoption(self,db,p,t,stamp,other,legacy,cid=None):
        from schedule import digest,ACTIVE
        result=dict(turn=t['turn'],eligible=False)
        if not p['enabled']:reason='自动续跑已关闭。请先保存启用规则。'
        elif legacy:reason='请先在全局规则中核对并保存，切换新版后台。'
        elif (external(t) or t.get('route')=='unverified') and p.get('channelsSince') is None:reason='请先核对并保存全渠道续跑规则。'
        elif not applies(p,t,True):reason='当前已保存规则未授权此类中断或线路。'
        elif self.marker(t).exists() or db.execute('SELECT 1 FROM jobs WHERE id=?',('auto:'+digest(t),)).fetchone():reason='本轮已有安排或处理记录，不重复接管。'
        elif applies(p,t):reason='本轮在监听范围内，无需接管。可刷新查看排班记录。'
        elif expires_at(t)<=stamp:reason='已超过接管期限（网络 1 小时，额度 8 天）。'
        elif t['ended']>stamp+5:reason='中断时间异常，请核对系统时间。'
        elif conflict(p,t,other):reason='此会话已有安排或本轮投递结果待核对。'
        elif sum(o['state'] in ACTIVE for o in other)>=100:reason='待办已达 100 条。'
        else:reason=attempt_limit(db,p,t,stamp,cid)
        if reason:return dict(result,reason=reason)
        return dict(result,eligible=True,expires=expires_at(t),limits=floors(p,t))

    def auto_add(self,p,t,q=None):
        from schedule import now,digest,ACTIVE
        stamp=now();key='auto:'+digest(t)
        if not applies(p,t) or expires_at(t)<=stamp or t['ended']>stamp+5:return False
        with self.tx() as db:
            if self.policy(db,p['account'])['version']!=p['version'] or self.marker(t).exists():return False
            if db.execute('SELECT 1 FROM jobs WHERE id=?',(key,)).fetchone():return False
            other=pending_jobs(db,stamp)
            if sum(j['state'] in ACTIVE for j in other)>=100:return False
            for o in other:
                if o['account']!=p['account'] or o['target']['id']!=t['id']:continue
                if o['state'] in ACTIVE and o['mode']=='auto' and o['target']['turn']!=t['turn']:
                    self.update(db,o,'skipped','已有更新轮次');continue
                if o['state'] in ACTIVE or (o['state'] in ('unknown','queued','seen') and (o['target'].get('turn')==t['turn'] or o['updated']>stamp-120)):
                    self.schedule_auto(db,p,t,q,stamp,skip=True);return True
            self.schedule_auto(db,p,t,q,stamp)
            return True

    def schedule_auto(self,db,p,t,q,stamp,historical=False,skip=False):
        from schedule import digest,gate
        due=max(t['ended']+(90 if t['cause']=='network' else 30),t.get('retryAt') or 0)
        if historical:due=max(due,stamp)
        expires=expires_at(t);_,_,text,op=effective(p,t['id'])
        j=dict(key='auto:'+digest(t),account=p['account'],target=t,mode='auto',text=text,start=due,
               expires=expires,openAfter=op,created=stamp,tries=0,client=str(uuid.uuid4()))
        j['spread']=spacing(p,t['id'])
        if historical:j.update(historical=True,grantVersion=p['version'])
        note,retry=gate(q,floors(p,t),t) if q else ('',0)
        if skip:self.update(db,j,'skipped','已有安排，自动续跑让位')
        elif due>=expires:self.update(db,j,'paused','渠道等待时间超出续跑期限，未投递。',expires)
        elif external(t):
            if t['cause']=='quota' and not t.get('retryAt'):
                self.update(db,j,'paused','渠道未返回恢复时间。确认额度恢复后，点「恢复」尝试一次。',due)
            else:
                note='按渠道返回时间等待' if t.get('retryAt') else '网络中断 · 等待客户端重连'
                self.update(db,j,'waiting' if t.get('retryAt') else 'ready',('历史接管 · ' if historical else '')+note,max(stamp,due))
        elif note:
            from windows_quota import recheck,keys
            j.update(checkedQuotaAt=stamp,quotaWindows=[] if q.get('unavailable') else keys(q))
            if retry>stamp:j['estimatedResetCheck']=retry
            self.update(db,j,'waiting',note,recheck(j,stamp,retry))
        else:
            note='历史中断 · 等待额度核验' if historical else ('网络波动 · 留出重连时间' if t['cause']=='network' else '额度中断 · 等待核验')
            self.update(db,j,'ready',note,max(stamp,due))
        return j

    def adopt_historical(self,account,t,q,version,cid=None):
        from schedule import now
        with self.tx() as db:
            p=self.policy(db,account);stamp=now()
            require(p['version']==version,'规则已变化，请重新核对。')
            decision=self.adoption(db,p,t,stamp,pending_jobs(db,stamp),old_worker(self.root),cid)
            require(decision['eligible'],decision.get('reason'))
            return self.schedule_auto(db,p,t,q,stamp,historical=True)

    def claim_auto(self,c,j):
        from schedule import now
        t=j['target']
        reason,cid=verified_input(c,t)
        with self.tx() as db:
            if self.lookup(db,j['key'])['version']!=j['version']:return False
            stamp=now();p=self.policy(db,j['account']);target=target_key(p,t)
            if not authorized(p,j) or stamp>=j['expires']:reason='已过期或规则变化'
            if not reason:
                reason=attempt_limit(db,p,t,stamp,cid)
                if conflict(p,t,(o for o in pending_jobs(db,stamp) if o['key']!=j['key'])):
                    reason='已有排班或本轮回执待确认，自动续跑让位'
            if reason:self.update(db,j,'skipped',reason);return False
            from control_room import held
            if held(db):return False
            db.execute('INSERT INTO attempts VALUES(?,?,?)',(j['client'],target,stamp))
            j.update(submittedAt=stamp,checkAt=stamp+20,wakeStalled=p.get('wakeStalled',False))
            self.update(db,j,'unknown','提交中或结果未知，只查回执，不重发。')
            return True
