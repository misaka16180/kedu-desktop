"""Public ModelDial backend reference only. No user parameters go on the wire."""
import json,math,os,re,tempfile,time,urllib.request
from datetime import datetime
from pathlib import Path

BUILTIN=Path(__file__).with_name('radar.json')
BASE='https://modeldial.com/'

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args):return None

def public(path):
    req=urllib.request.Request(BASE+path,headers={'User-Agent':'ChatContinue-Desktop/8.9 (local ModelDial comparison)','Accept':'application/json'})
    with urllib.request.build_opener(NoRedirect()).open(req,timeout=8) as response:
        raw=response.read(4_000_001)
    if len(raw)>4_000_000:raise ValueError('oversize')
    return json.loads(raw)

def download():
    index=public('api/v1/radar/latest.json')
    entry=index['batch']
    costs={r['id']:r.get('estimatedReferenceCostUsd') for r in index['rankings']}
    if len(costs)!=entry['entryCount']:raise ValueError('incomplete rankings')
    doc=public('data/reference-snapshots/latest.json')
    if (doc['batch_id']!=entry['id'] or doc['batch_sha256']!=entry['sha256'] or
            doc['pricing_snapshot_id']!=entry['pricingSnapshotId'] or doc['status']!='complete' or
            doc['published_at']!=entry['publishedAt'] or len(doc['entries'])!=entry['entryCount']):raise ValueError('snapshot changed')
    rows={}
    for row in doc['entries']:
        c=row['model_configuration'];name=c['raw_model_id'];effort=c.get('reasoning_effort')
        if not (c['provider_id']=='codex-local' and c['route_type']=='custom_endpoint' and
                re.fullmatch(r'gpt-[a-z0-9.-]{1,55}',name) and effort in ('minimal','low','medium','high','xhigh','max','ultra') and
                row['model_configuration_id']==f'codex-local:{name}:{effort}' and row.get('cost_coverage')=='complete'):continue
        u=row.get('cost_usage') or row['usage'];cost=row['estimated_api_cost_usd']
        inp,out,cached=[u.get(k) for k in ('input_tokens','output_tokens','cached_input_tokens')]
        if not all(type(v)==int and 0<=v<10**13 for v in (inp,out,cached)) or not 0<inp>=cached:continue
        if type(cost) not in (int,float) or not 0<cost<100000 or not math.isfinite(cost):continue
        if costs.get(row['model_configuration_id'])!=cost or name+':'+effort in rows:
            raise ValueError('cost mismatch')
        rows[name+':'+effort]=dict(input=inp,cached=cached,output=out,usd=cost)
    if not rows:raise ValueError('no comparable examples')
    return dict(checked=int(time.time()),api=BASE+'api/v1/radar/latest.json',entryCount=entry['entryCount'],batch=doc['batch_id'],published=doc['published_at'],pricing=doc['pricing_snapshot_id'],source=BASE+'data/reference-snapshots/latest.json',items=rows)

def load(root,refresh=False):
    path=root/'radar.json'
    if refresh:
        data=download()
        before=load(root)
        def stamp(obj):return datetime.fromisoformat(obj['published'].replace('Z','+00:00')).timestamp()
        if stamp(data)>time.time()+300 or (before and stamp(data)<stamp(before)):
            raise ValueError('unexpected publication time')
        with tempfile.NamedTemporaryFile(dir=root,delete=False) as tmp:tmp.write(json.dumps(data).encode())
        try:os.replace(tmp.name,path)
        finally:Path(tmp.name).unlink(missing_ok=True)
        return data
    for f in (path,BUILTIN):
        try:
            obj=json.loads(f.read_bytes())
            if isinstance(obj['items'],dict) and obj['published']:return obj
        except (KeyError,ValueError,OSError,TypeError):pass
    return None

if __name__=='__main__':
    obj=download();BUILTIN.write_text(json.dumps(obj,indent=2),encoding='utf8')
    print(obj['published'],len(obj['items']),'model/effort rows')
