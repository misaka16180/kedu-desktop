"""Optional CC Switch meter. Only read existing Codex proxy receipts for known threads."""
from contextlib import closing
from decimal import Decimal,InvalidOperation
import json,math,re,sqlite3,time
from pathlib import Path

CAP=20000
MODEL=re.compile('[a-zA-Z0-9][a-zA-Z0-9._/-]{0,79}')
SQL="""
SELECT l.rowid, l.created_at, l.session_id, l.model, l.input_tokens,
       l.cache_read_tokens, l.cache_creation_tokens, l.output_tokens,
       l.total_cost_usd, l.first_token_ms, l.latency_ms, l.status_code,
       l.input_token_semantics, l.cost_multiplier,
       CASE WHEN instr(p.name,'@') OR instr(p.name,'://') OR instr(p.name,'sk-')
          THEN '已隐藏名称' ELSE substr(p.name,1,50) END,
       CASE WHEN l.provider_id='codex-official' AND p.id='codex-official' THEN 1 ELSE 0 END
  FROM proxy_request_logs l
  LEFT JOIN providers p ON l.provider_id=p.id AND p.app_type='codex'
 WHERE l.app_type='codex' AND l.data_source='proxy'
   AND l.created_at>=? AND l.created_at<=? AND l.rowid>? AND l.rowid<=?
   AND l.session_id IN (SELECT value FROM json_each(?))
 ORDER BY l.created_at DESC,l.rowid DESC LIMIT ?
"""
def number(x):
    try:
        v=float(Decimal(str(x)))
        if math.isfinite(v) and 0<=v<1e9:return v
    except (ValueError,InvalidOperation,OverflowError):pass
    return None

def stamp(x):
    return x if type(x)==int and 0<=x<=86400000 else None

def read(allowed,after=None,now=None,path=None):
    path=path or Path.home()/'.cc-switch'/'cc-switch.db'
    at=int(time.time()) if now is None else now
    ids={prefix+tid:tid for tid in allowed for prefix in ('','codex_')}
    if not path.is_file():return dict(error='未找到本机 CC Switch 记录，可切换到 Codex 独立统计。')
    try:
        inode=path.stat().st_ino
        with closing(sqlite3.connect(path.as_uri()+'?mode=ro',uri=True,timeout=.15)) as db:
            db.execute('PRAGMA query_only=ON')
            db.execute('PRAGMA trusted_schema=OFF')
            db.execute('BEGIN')
            top=db.execute('SELECT max(rowid) FROM proxy_request_logs').fetchone()[0] or 0
            mark=str(inode)+':'+str(top)
            start=0
            if isinstance(after,str) and after.startswith(str(inode)+':') and after.split(':')[-1].isdigit():
                cursor=int(after.split(':')[-1])
                if 0<cursor<=top:start=cursor
            if mark==after:return dict(mark=mark,same=True,at=at)
            raw=db.execute(SQL,(at-30*86400,at+2,start,top,json.dumps(list(ids)),CAP+1)).fetchall()
        rows=[]
        skipped=0
        for idx,t,sid,m,i,c,w,o,cost,first,latency,code,sem,mult,name,official in raw[:CAP]:
            if sid not in ids or sem!=1 or any(type(n)!=int or n<0 or n>=2**53 for n in (i,c,w,o,t)) or i<c+w:
                skipped+=1
                continue
            if type(code)!=int or not 100<=code<=599:code=None
            model=m if isinstance(m,str) and MODEL.fullmatch(m) else ''
            label=name if isinstance(name,str) and re.fullmatch(r'[\w .·()（）+-]{1,50}',name) else '其他渠道'
            if official:label='OpenAI 官方'
            usd=number(cost)
            if usd==0 and i+o>0:usd=None
            f,d=stamp(first),stamp(latency)
            if d is not None and f is not None and f>d:f=None
            rows.append([t,ids[sid],model,i,c,o,usd,f,d,code,label,w,number(mult),idx,bool(official)])
        return dict(rows=rows,mark=mark,at=at,append=bool(start),limited=len(raw)>CAP,skipped=skipped)
    except (OSError,TypeError,ValueError,sqlite3.Error,OverflowError):
        return dict(error='暂时不能读取 CC Switch 日志，可能正在更新或格式有变化。')

