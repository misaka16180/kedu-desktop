import os,tempfile,json,sqlite3
from contextlib import closing
from pathlib import Path
from unittest.mock import patch
from test_policy import Fake,turn,turns,row,uid,net,s,signals,monitor,applies

model='gpt-6.3-astra'
relay='ccs-relaycore/'+model
tid=uid()
turns[tid]=turn(err=net,at=1100)
original=Fake.call
def current():return signals.latest(Fake(),signals.threads(Fake(),tid)['data'][0],{})
def call(self,method,**kw):
    result=original(self,method,**kw)
    if method=='thread/list':
        for t in result['data']:t.update(model=selected,path=str(path))
    return result

def record(m,turn_id):
    with path.open('w',encoding='utf8') as f:
        for kind,payload in [('session_meta',dict(id=tid)),('turn_context',dict(turn_id=turn_id,model=m))]:
            print(json.dumps(dict(type=kind,payload=payload,timestamp='2026-12-13T00:00:00Z')),file=f)

with tempfile.TemporaryDirectory(prefix="chatcontinue-routes-") as tmp,patch.object(Fake,'provider','custom'),patch.object(Fake,'call',call),patch.object(Fake,'writes',[]),patch.object(s,'now',return_value=1000) as clock:
    root=Path(tmp).resolve();home=root/'.codex';cc=root/'.cc-switch';cc.mkdir();(home/'sessions').mkdir(parents=True)
    path=home/'sessions'/('rollout-2026-12-13T00-00-00-'+tid+'.jsonl')
    cat=home/'cc-switch-model-catalog.json'
    cat.write_text(json.dumps(dict(models=[dict(slug=m) for m in [model,relay,'other']])))
    (home/'config.toml').write_text('''model_provider="custom"
model_catalog_json='''+"'"+str(cat)+"'"+'''
[model_providers.custom]
requires_openai_auth=true
wire_api="responses"
base_url="http://127.0.0.1:15721/v1"
''',encoding='utf8')
    (cc/'codex-official-models.json').write_text(json.dumps(dict(account=dict(models=[dict(slug=model)]))))
    (cc/'live-state.json').write_text(json.dumps(dict(apps=dict(codex=dict(mode='proxy',attached=True,proxy_route='codex-official')))))
    with closing(sqlite3.connect(cc/'cc-switch.db')) as db:
        db.executescript('''CREATE TABLE proxy_config AS SELECT 'codex' app_type,1 enabled,1 proxy_enabled,0 auto_failover_enabled,'127.0.0.1' listen_address,15721 listen_port;
        CREATE TABLE providers AS SELECT 'codex' app_type,'codex-official' id,'official' category,1 is_current;''')
    with patch.dict(os.environ,CODEX_HOME=str(home)),patch.object(Path,'home',return_value=root):
        store=s.Store(root/'bridge'/'planner');selected=model
        record(relay,turns[tid]['id']);assert current()['route']=='relay' and current()['autoOk']
        record(model,uid());assert current()['route']=='unverified' and current()['autoConfig']
        record(model,turns[tid]['id']);assert current()['autoOk']
        selected='other';record('other',turns[tid]['id']);assert current()['route']=='unverified' and current()['autoConfig']
        selected=relay;record(relay,turns[tid]['id']);assert current()['autoConfig'] and current()['autoOk'] and current()['routeModel']==relay
        p=store.configure('A',dict(store.rules('A'),confirmed=True,enabled=True,network=True,overrides={tid:dict(text='继续',quota=None,network=True)}),{tid:current()})
        selected=model;record(model,turns[tid]['id']);assert not applies(p,current())
        p=store.configure('A',dict(p,confirmed=True,confirmRoutes=True),{tid:current()})
        with store.tx() as db:p=store.policy(db,'A')
        assert applies(p,current()) and not applies(dict(p,routeSince=1100),current())
        clock.return_value=1200;monitor.discover(store,p,[tid]);job=store.jobs('A')[0]
        selected=relay;record(relay,turns[tid]['id']);store.execute(job);assert job['state']=='skipped' and not Fake.writes
        selected=model;turns[tid]=turn(err=net,at=1300);record(model,turns[tid]['id']);clock.return_value=1400
        monitor.discover(store,p,[tid]);job=next(j for j in store.jobs('A') if j['state']=='ready')
        store.execute(job);store.execute(job);assert len(Fake.writes)==1
        with closing(sqlite3.connect(cc/'cc-switch.db')) as db:db.execute('UPDATE proxy_config SET auto_failover_enabled=1');db.commit()
        assert current()['route']=='unverified' and current()['autoConfig'] and not applies(p,current())
        # Switch the CC default to a third party that uses an unprefixed name.
        with closing(sqlite3.connect(cc/'cc-switch.db')) as db:
            db.execute("UPDATE providers SET id='external-1', category='external'");db.commit()
        (cc/'live-state.json').write_text(json.dumps(dict(apps=dict(codex=dict(mode='proxy',attached=True,proxy_route='external-1')))))
        x=current();assert x['route']=='third' and x['destination'] and x['autoOk']
        print('PASS CC Switch plain model third-party default')
        print('PASS official via proxy, relay conditional override, turn/model mismatch, consent boundary, switch before dispatch, once, unconfirmed channel grant blocked')
