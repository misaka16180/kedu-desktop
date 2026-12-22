from pathlib import Path
import sys,tempfile,statistics,random,math,json
from unittest.mock import patch
sys.path[:0]=[str(Path('Codex Bridge/engine/planner').resolve()),str(Path('Codex Bridge/engine').resolve())]
import workspace as app, schedule as s, usage as u
app.Desk=app.Workspace

def series(vals,kind='short',step=60,reset=18000):
    return u.report_window(dict(reset=reset,points=[[i*step,v] for i,v in enumerate(vals)]),kind)

def expect(state,vals,**kw):
    r=series(vals,**kw)
    assert r['state']==state,(state,r)
    if state!='depletes':assert not r.get('eta')
    return r

expect('unknown',[]);expect('empty',[0]);expect('warming',[90,80,70]);expect('flat',[80]*8)
expect('sparse',[90,90,60,60,60]);expect('idle',[90,87,84,81]+[81]*8)
expect('idle',[90,89,88]+[88]*12)
expect('reset',[90,89,88,87,86],reset=600)
expect('border',[90,89,88,87,86,85],reset=5200)
r=expect('depletes',list(range(97,59,-1)))
assert r['rate']==60 and r['checks']==6 and r['error5']==0 and r['eta']==97*60
assert r['early']<r['eta']<r['late'] and not r['weak']
assert abs(series([100-i//12 for i in range(121)],'week',reset=604800)['rate']-5)<.7
def paired(s_reset=10800,w_reset=604800):
    return u.forecast(dict(at=1800,short=dict(reset=s_reset,points=[[i*60,60-i] for i in range(31)]),
        week=dict(reset=w_reset,points=[[i*60,80-i/5] for i in range(31)])))
week=paired()['week']
assert week['limitedBy']=='short' and week['eta']==24000 and week['waitAdjusted']==10800+3*18000+2400,week
assert paired(w_reset=27000)['week']['waitAdjusted'] is None
print('PASS: pause-aware weekly estimates, reset before projected depletion')
accelerate=series([95-i//3 for i in range(31)]+[85-i*2 for i in range(1,7)])
slow=series([95-i*2 for i in range(21)]+[55-i//3 for i in range(1,8)])
print('20->120:',accelerate['rate'],'120->20:',slow['rate'])
assert 100<accelerate['rate']<=120 and 0<slow['rate']<50
assert series([90,89,89,89,88,55])['weak']
pts=[[i,100-i/60] for i in [0,30,99,123,203,245,322,470,540]]
assert u.predict(dict(reset=18000,points=pts),'short')['rate']==60
def point(row,stamp,left,reset=20000):return u.extend(row,dict(left=left,reset=reset),stamp,'short')
r={}
for stamp in range(0,300):r=point(r,stamp,90-stamp//60)
assert 30<=len(r['points'])<=40 and r['points'][-1][0]==299
assert point(r,299,86)==r and point(r,295,85)==r
for ts,left,reset in [(315,99,20000),(301,80,22000),(1200,80,20000)]:
    assert point(r,ts,left,reset)['points']==[[ts,left]]
for left,reset in [(None,20000),(20,None),(20,310),(101,800),(False,800)]:assert not point(r,310,left,reset)
print('PASS: monotonic windows, sampling, uncertainty, idle, forecast/reset, backtesting')
for period in (10,15,30,60):
    for cadence in (60,180):
        row={}
        for t in range(0,1801,period):row=point(row,t,98-t//cadence)
        result=u.report_window(row,'short')
        assert result['count']==1+1800//period and result['drop']==1800//cadence
        assert abs(result['rate']-3600/cadence)<2,(period,cadence,result['rate'])
        print('Interval',period,'s; actual',3600//cadence,'pp/h; estimate',result['rate'])
row={}
for t in range(500):row=point(row,t,99-(t>=102)-(t>=107))
assert [102,98] in row['points'] and [107,97] in row['points'] and len(row['points'])<60

class Reader:
    acct='alpha';methods=[]
    def __enter__(self):return self
    def __exit__(self,*a):pass
    def call(self,m,**k):
        self.methods.append(m)
        if m=='account/read':return dict(account=dict(type='chatgpt'),workspaceRouting=dict(chatgptAccountId=self.acct))
        assert m=='account/rateLimits/read'
        return dict(accountId=self.acct,ordinaryUsageAllowed=True,rateLimits=dict(limitId='codex',primary=dict(usedPercent=42,resetsAt=9000,windowDurationMins=300),secondary=dict(usedPercent=12,resetsAt=80000,windowDurationMins=10080)))

with tempfile.TemporaryDirectory() as tmp,patch.object(app,'Codex',Reader),patch('time.time',return_value=500):
    store=app.Store(Path(tmp)/'planner');account,q=app.quota(Reader())
    store.pref(account,'继续');desk=app.Desk(store);desk.account=account;desk.scope='a'
    for i in range(7):
        snap={**q,'at':80+i*60,'short':dict(left=65-i,reset=9000)}
        assert u.observe(store,account,snap)['short']['count']==i+1
    assert u.observe(store,'b',q)['short']['count']==1
    assert u.observe(store,account,{**q,'at':120})=={}
    desk.store=app.Store(store.root);Reader.methods.clear()
    value=desk.run('meter',dict(scope='a'))
    assert value['usage']['short']['rate']==60 and value['usage']['week']['state']=='flat'
    assert Reader.methods==['account/read','account/rateLimits/read'] and not store.jobs(account)
    assert desk.store.pref(account)=='继续'
    with store.tx() as db:
        raw=db.execute('SELECT body FROM accountprefs WHERE id=?',('usage:'+account,)).fetchone()
        assert b'points' not in raw[0] and s.read(raw)['short']['points'][-1]==[500,58]
    Reader.acct='beta';assert desk.run('meter',dict(scope='a'))==dict(changedAccount=True)
    try:desk.run('meter',dict(scope='b'));assert False
    except s.Problem:pass
    assert not store.jobs(account)
    print('PASS: account separation, DPAPI, restart, standalone read, change of account, no message or thread RPC')

rng=random.Random(2);errors=[];naive=[]
for rate in [10,20,40,60,80,100,120]:
    for trial in range(40):
        times=[0];phase=rng.random()
        while times[-1]<1500:times.append(times[-1]+rng.randrange(47,78))
        vals=[[t,98-math.floor(rate*t/3600+phase)] for t in times]
        result=u.report_window(dict(points=vals,reset=18000),'short')
        actual=rate*300/3600
        errors.append(abs(result['rate']/12-actual))
        naive.append(abs(300*(vals[-2][1]-vals[-1][1])/(times[-1]-times[-2])-actual))
        json.dumps(result,allow_nan=False)
print('Synthetic independent steady traces',len(errors),'5-minute error in points:',round(statistics.mean(errors),3),'last-interval:',round(statistics.mean(naive),3))
assert statistics.mean(errors)<.45 and statistics.mean(errors)<statistics.mean(naive)
