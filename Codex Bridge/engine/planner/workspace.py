import sys,os,ctypes as ct,subprocess,json,threading,time,uuid
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
from schedule import Store,Lease,Bell,ring,launch,Codex,Problem,quota,threads,latest,require,get_target,ACTIVE,now
from ctypes import wintypes as wt
from control_room import register,held
from doorbell import k
from sampler import Sampler
import live
HOME=Path(os.getenv('CODEX_HOME') or Path.home()/'.codex').resolve()
BASE=(HOME/'kedu-desktop').resolve()

def estimate_profile(account):
    import hashlib
    return hashlib.sha256(('kedu:valuation:1:'+account).encode()).hexdigest()[:24]

class Workspace:
    def __init__(self,store):
        from tokens import Monitor as TokenMonitor
        self.tokens=TokenMonitor(HOME);self.explained={}
        self.store=store;self.account=None;self.scope=None;self.rows={};self.snap=None
        from telemetry import Ledger
        self.ledger=Ledger(HOME)
        self.roster=live.Roster()
        self.sampler=Sampler(store,lambda:Codex(),lambda *a,**kw:quota(*a,**kw))
    def scan(self,d):
        query=d.get('query','').strip()[:180]
        try:tid=str(uuid.UUID(query.removeprefix('codex://threads/').strip('/')))
        except ValueError:tid=None
        with Codex() as c:
            acct,q,stats=self.sampler.sample(c)
            require(acct,'账号标识不可用，无法绑定排班。')
            page=threads(c,tid,query,d.get('cursor'))
            results=[];missed=0;routes={}
            for t in page['data']:
                try:results.append(latest(c,t,routes))
                except Problem:missed+=1
            if acct!=self.account:self.rows.clear();self.scope=str(uuid.uuid4());self.explained.clear()
            self.account=acct;self.snap=q
            jobs=self.listing(c)
        self.rows.update({x['id']:x for x in results})
        return dict(scope=self.scope,rules=self.store.rules(acct,self.rows.values()),items=results,cursor=page.get('nextCursor'),missed=missed,quota=q,usage=stats,sampling=self.sampler.status(acct),default=self.store.pref(acct),jobs=jobs)
    def listing(self,c=None):
        from outcomes import explain_legacy, LEGACY_NOTE, UNCLEAR
        jobs=[{k:v for k,v in j.items() if k!='account'} for j in self.store.jobs(self.account)]
        budget=3
        for j in reversed(jobs):
            if j.get('mode')!='auto' or j.get('state')!='skipped' or j.get('note')!=LEGACY_NOTE:continue
            key=(self.scope,j['key'],j.get('version'))
            if key in self.explained:
                j.update(self.explained[key])
            elif c and budget:
                budget-=1
                explain_legacy(c,j)
                if j.get('outcome',{}).get('code')=='newer_turn':
                    self.explained[key]=dict(note=j['note'],outcome=j['outcome'])
            else:
                j.update(note=UNCLEAR,outcome=dict(code='legacy',reconstructed=True))
        return jobs
    def diagnose(self,d):
        from diagnostics import identifier,report
        account,scope=self.account,self.scope
        require(account and scope and d.get('scope')==scope,'账号已变化，请刷新后重试。')
        try:tid=identifier(d.get('id'))
        except ValueError:tid=None
        require(tid,'找不到会话。')
        key=d.get('receiptKey')
        receipt='receiptKey' in d
        if receipt:
            require(isinstance(key,str) and key,'请先核对投递记录。')
            with self.store.tx() as db:j=self.store.lookup(db,key)
            require(j.get('account')==account and j['target']['id']==tid,'投递记录已变化，请刷新后重试。')
            focus=j.get('turnId')
            require(focus,'这条投递还没有关联轮次，无法判断本次执行情况。')
        else:
            seen=self.rows.get(tid)
            require(seen,'会话清单已变化，请刷新后重试。')
            focus=seen.get('turn')
        try:
            with Codex() as c:
                require(quota(c)[0]==account,'账号已变化，请刷新后重试。')
                matches=[t for t in threads(c,tid)['data'] if t['id']==tid]
            require(len(matches)==1,'当前账号找不到此会话，无法读取诊断。')
            result=report(HOME,matches[0],focus,account)
        except Problem:
            raise
        except Exception:
            raise Problem('无法核对本机记录：记录可能缺失、已变化，或超出诊断读取上限。') from None
        require((account,scope)==(self.account,self.scope),'账号已变化，请刷新后重试。')
        if receipt:return dict(selected=result['selected'],partial=result['partial'])
        return {k:result[k] for k in ('selected','partial','lastAudioCompleted','lastAudioRejected','firstAudioRejected','lastQuota','lastFailure','lastCompactFailure')}
    def run(self,op,d):
        if op in ('pulse','ccfeed'):
            scope=self.scope
            require(scope and scope==d.get('scope') and self.account,'等待账号同步。')
            if not self.ledger.current(scope):return dict(scope=scope,stale=True)
            if op=='pulse':
                result=self.ledger.pulse(scope)
                if 'events' in result:result['profile']=estimate_profile(self.account)
            else:
                from ccfeed import read as receive
                result=dict(scope=scope,**receive(self.ledger.records,d.get('mark')))
            if scope!=self.scope or not self.ledger.current(scope):return dict(scope=scope,stale=True)
            return result
        if op=='ledger':
            scope=self.scope;account=self.account
            require(scope and scope==d.get('scope') and account,'等待账号同步。')
            with Codex() as c:
                key,_=live.identity_for_view(self,c,quota)
                require(key==account,'账号已变化，等待同步。')
                before=live.profile_stamp()
                result=self.ledger.view(c,scope)
                result["profile"]=estimate_profile(account)
                if before!=live.profile_stamp():
                    self.ledger.proof=None
                    raise Problem('登录状态已变化，等待重新核对。')
            require(scope==self.scope and account==self.account,'账号已切换。')
            return result
        if op=='sync':
            with Codex() as c:return live.snapshot(self,c,quota,d)
        if op=='readMeter':
            with Codex() as c:return live.meter(self,c,d)
        if op=='scan':return self.scan(d)
        if op in ('activity','board'):
            from control_room import reference
            from schedule import read
            with Codex() as c:
                if op=='board':acct,q,stats=self.sampler.sample(c)
                else:acct,q=quota(c,identity_only=True)
                require(acct,'请先在 Codex 中核对账号。')
                if self.account!=acct:
                    self.scope=str(uuid.uuid4());self.account=acct;self.rows.clear();self.snap=None;self.explained.clear()
                if op=='board' or d.get('ref') is None:jobs=self.listing(c)
            if op=='board':
                self.snap=q
                return dict(scope=self.scope,jobs=jobs,rules=self.store.rules(acct,self.rows.values()),
                            quota=q,usage=stats,sampling=self.sampler.status(acct),default=self.store.pref(acct))
            ref=d.get('ref')
            if ref is None:return dict(scope=self.scope,jobs=jobs)
            require(isinstance(ref,str) and len(ref)==64,'无效记录。')
            with self.store.tx() as db:
                key=next((key for key, in db.execute('SELECT id FROM jobs') if reference(key)==ref),None)
                require(key,'记录已过期或已移除。')
                job=self.store.lookup(db,key)
            require(job.get('account')==acct,'此记录不属于当前账号。请切回对应账号再查看。')
            return dict(scope=self.scope,job={k:v for k,v in job.items() if k!='account'})
        if op=='diagnostic':return self.diagnose(d)
        if op=='tokens':
            from radar import load
            try:
                with Codex() as c:report=self.tokens.scan(c,d.get('span',900))
            except Exception:raise Problem('暂时无法读取本机用量，请检查 Codex 后刷新。') from None
            return dict(report,radar=load(self.store.root))
        if op=='openUsage':
            tid=str(uuid.UUID(d['id']))
            with Codex() as c:require(any(x['id']==tid for x in threads(c,tid)['data']),'会话已变化，请刷新用量。')
            os.startfile('codex://threads/'+tid)
            return True
        if op=='radarLocal':
            from radar import load
            return load(self.store.root)
        if op=='radar':
            from radar import load
            try:return load(self.store.root,True)
            except Exception:raise Problem('ModelDial 更新失败，保留现有参考快照。') from None
        if op=='pauseAll':
            self.store.pause_all()
            return self.listing() if self.account else []
        require(self.account,'请先刷新额度。')
        if op=='adopt':
            from policy import verified_input
            require(d.get('confirmed') is True and d.get('scope')==self.scope,'请在当前账号核对并确认接管。')
            tid=str(uuid.UUID(d['id']));seen=self.rows.get(tid)
            require(seen and seen.get('autoOk') and seen.get('cause') in ('quota','network') and
                    all(d.get(k)==seen.get(k) for k in ('turn','ended','cause','model','route','routeModel','protection','cwd','provider','routeStamp','destination','retryAt')),
                    '会话状态已变化，请刷新后重新核对。')
            with self.store.tx() as db:
                p=self.store.policy(db,self.account)
                require(p['enabled'] and d.get('version')==p['version'],'规则已变化，请重新核对。')
            with Codex() as c:
                acct,q=quota(c);require(acct==self.account,'账号已变化，请刷新。')
                fresh=get_target(c,seen,'auto')
                reason,cid=verified_input(c,fresh);require(not reason,reason)
                self.store.adopt_historical(acct,fresh,q,d['version'],cid)
            try:launch(self.store.root.parent)
            except Exception:raise Problem('已保存接管记录，但未确认后台启动。请重新打开面板核对待执行，勿重复提交。') from None
            ring(self.store.root,'changed')
            return self.listing()
        if op=='sampleInterval':
            require(d.get('scope')==self.scope,'请刷新账号。')
            return self.sampler.configure(d.get('minutes'),self.account)
        if op=='meter':
            require(d.get('scope')==self.scope,'请刷新账号。')
            with Codex() as c:acct,q,stats=self.sampler.sample(c)
            if not acct or acct!=self.account:
                self.scope=None;self.account=None;self.rows.clear();self.snap=None
                return dict(changedAccount=True)
            self.snap=q
            return dict(quota=q,usage=stats,sampling=self.sampler.status(acct))
        if op=='rules':return self.store.rules(self.account,self.rows.values())
        if op in ('change','default','open','review','configure'):
            with Codex() as c:require(quota(c,identity_only=True)[0]==self.account,'当前账号已经变化，请先刷新。')
        if op=='review':
            return self.store.configure(self.account,d,self.rows,preview=True)
        if op=='configure':
            require(d.get('scope')==self.scope,'账号已变化，请刷新。')
            self.store.configure(self.account,d,self.rows)
            ring(self.store.root,'plan')
            if d['enabled']:launch(self.store.root.parent)
            return self.store.rules(self.account,self.rows.values())
        if op=='save':
            targets=d['targets']
            require(0<len(targets)<=12 and len({i['id'] for i in targets})==len(targets),'请检查所选会话。')
            with Codex() as c:
                acct,q=quota(c)
                require(acct==self.account,'账号已变化，请刷新。')
                rows=[]
                for i in targets:
                    t=self.rows.get(i['id'])
                    require(t and t['direct'] and (d['mode']=='message' or i['turn']==t['turn']),'所选会话已变化，请重新选择。')
                    rows.append(get_target(c,t,d['mode']))
                if d.get('anchor')=='reset':
                    from windows_quota import fresh, keys
                    key=d.get('resetKey','short')
                    require(fresh(q,now()) and key in keys(q) and q[key]['reset']+35==d['due'],'重置窗口或时间已变化，请重新确认。')
                self.store.add(acct,rows,d)
            launch(self.store.root.parent)
        elif op=='change':
            self.store.change(self.account,d)
            ring(self.store.root,'plan')
            if d['action'] in ('resume','edit'):launch(self.store.root.parent)
        elif op=='default':return self.store.pref(self.account,d['value'])
        elif op=='receipt':self.store.receipt(self.account,d['key'])
        elif op=='open':
            tid=str(uuid.UUID(d['id']))
            require(tid in self.rows or tid in self.store.rules(self.account)['overrides'] or any(j['target']['id']==tid for j in self.listing()),'找不到会话。')
            os.startfile('codex://threads/'+tid)
        elif op!='jobs':raise Problem('未知操作。')
        return self.listing()
