"""Display only. Current account thread allow-list, numeric HTTP metadata and token deltas.
No proxy, request replay, response bodies, authentication data or changes to Codex storage.
"""
from contextlib import closing
from collections import defaultdict
import hashlib
import re
import sqlite3
import time
from signals import threads
from tokens import path_for,parse

DAY=86400
MAX_EVENTS=32000
MAX_HTTP=6000
# Select only scalars within SQLite. No free-form log line or header is returned to Python.
HTTP_SQL = """
WITH events AS (
  SELECT id,ts,ts_nanos,thread_id,target,
    CASE WHEN instr(feedback_log_body,'turn_id=')>0
         THEN substr(feedback_log_body,instr(feedback_log_body,'turn_id=')+8,36) END AS turn,
    CASE WHEN instr(feedback_log_body,' model=')>0
         THEN substr(feedback_log_body,instr(feedback_log_body,' model=')+7,90) END AS m,
    CASE WHEN instr(feedback_log_body,' status=')>0 THEN
         substr(feedback_log_body,instr(feedback_log_body,' status=')+8,3) END AS code,
    CASE WHEN instr(feedback_log_body,'url=http://127.0.0.1:')>0 OR
              instr(feedback_log_body,'url=http://localhost:')>0 THEN 'local'
         WHEN instr(feedback_log_body,'url=https://chatgpt.com/')>0 OR
              instr(feedback_log_body,'url=https://api.openai.com/')>0 THEN 'official'
         ELSE 'other' END AS route,
    instr(feedback_log_body,'completed method=POST')>0 AS complete,
    instr(feedback_log_body,'pre_compression_bytes=')>0 AS prepared
  FROM logs WHERE ts>=? AND id>? AND id<=? AND thread_id IS NOT NULL
    AND target IN ('codex_http_client::client','codex_http_client::request')
    AND instr(feedback_log_body,'path="/responses"')>0
    AND instr(feedback_log_body,'method=POST')>0
    AND thread_id IN (SELECT value FROM json_each(?))
  ORDER BY id DESC LIMIT 14000
)
SELECT id,ts,ts_nanos,thread_id,target,turn,
  substr(m,1,instr(m||' ',' ')-1),code,route,complete,prepared FROM events ORDER BY id
"""
MODEL=re.compile(r'[a-zA-Z0-9][a-zA-Z0-9._/-]{0,79}')
TURN=re.compile(r'[a-f0-9-]{36}',re.I)

class Requests:
    def __init__(self,home):
        self.path=home/'logs_2.sqlite'
        self.rows=[]
        self.watermark=0
        self.pending={}
        self.ids=set()
        self.generation=None
    def scan(self, ids, since):
        import json
        if not self.path.is_file():return [],'本机没有可识别的请求诊断库'
        try:
            inode=self.path.stat().st_ino
            with closing(sqlite3.connect(self.path.as_uri()+'?mode=ro',uri=True,timeout=.15)) as db:
                db.execute('PRAGMA query_only=ON')
                top=db.execute('SELECT max(id) FROM logs').fetchone()[0] or 0
                if self.generation!=inode or top<self.watermark or self.ids!=ids:
                    self.pending.clear()
                    self.rows=[]
                    self.watermark=0
                    self.ids=set(ids)
                    self.generation=inode
                found=db.execute(HTTP_SQL,(since,self.watermark,top,json.dumps(list(ids)))).fetchall() if top!=self.watermark else []
            for i,ts,ns,tid,kind,turn,m,code,path,complete,prepared in found:
                if tid not in ids or type(ts)!=int:continue
                at=ts*1000+(ns or 0)//1000000
                model=m.strip('"}') if m else ''
                if not MODEL.fullmatch(model):model=''
                key=(tid,turn) if turn and TURN.fullmatch(turn) else None
                if kind.endswith('::request'):
                    if key and prepared:
                        prev=self.pending.get(key)
                        self.pending[key]=-at if prev and 0<=at-abs(prev)<=600000 else at
                    continue
                start=self.pending.pop(key,None) if key else None
                if not complete or not code or not re.fullmatch('[1-5][0-9]{2}',code):continue
                delay=at-start if start and 0<=at-start<=600000 else None
                self.rows.append([ts,tid,model,int(code),delay,path,i])
            self.watermark=top
            self.pending={k:t for k,t in self.pending.items() if abs(t)>=since*1000}
            self.rows=[r for r in self.rows[-MAX_HTTP:] if r[0]>=since and r[1] in ids]
            return self.rows,('仅保留最近可见的 HTTP 记录' if len(self.rows)>=MAX_HTTP else '')
        except (OSError,ValueError,sqlite3.Error,TypeError):
            return [],'本机诊断库暂不可读或格式已变化'

def checkpoint(path,pos):
    with path.open('rb') as f:
        f.seek(max(0,pos-128))
        return hashlib.blake2s(f.read(min(pos,128))).digest()

# Show the tail immediately. Reconstruct the earlier model context and the
# cumulative-token baseline in bounded steps, using only numeric usage records.
# Never combine two overlapping snapshots: promote the forward pass atomically.
BATCH = 96 * 1024 * 1024
HISTORY_LIMIT = 2 * 1024 * 1024 * 1024

def _trim(state,previous,since):
    events=state['events']
    if previous:
        events=previous['events']+events
    state['events']=[e for e in events if e[0]>=since][-MAX_EVENTS:]
    return state

def _appendable(old,key):
    return (old is not None and key[:2]==old[0][:2] and key[2]>old[0][2]
            and old[2]==checkpoint(key[0],old[1]['position']))

class Ledger:
    def __init__(self,home):
        self.home=home
        self.scope=None
        self.states={}
        self.requests=Requests(home)
        self.records={};self.proof=None;self.more=False;self.checked=0
        self.history={}
        self.pending=False

    def _advance(self,tid,key,old,since):
        path,_,size,_=key
        start,prior,digest=self.history[tid]
        cursor=prior['position'] if prior else start
        if cursor>=size or (prior and digest!=checkpoint(path,cursor)):
            # A rewritten file invalidates any partial reconstruction.
            self.history.pop(tid,None)
            return old,0
        end=min(size,cursor+BATCH)
        block=parse(path,tid,end,end-cursor,previous=prior)
        state=_trim(block,prior,since)
        pos=state['position']
        if end==size:
            # A trailing partial line stays uncommitted. The normal append
            # reader will resume at the last complete newline.
            self.history.pop(tid,None)
            return (key,state,checkpoint(path,pos)),end-cursor
        if pos<=cursor:
            # No complete record in an entire page. Keep the marked partial
            # tail instead of spinning or joining an unverifiable boundary.
            self.history.pop(tid,None)
        else:
            self.history[tid]=(start,state,checkpoint(path,pos))
        return old,end-cursor

    def _load(self,tid,path,since,used):
        stat=path.stat()
        size=stat.st_size
        key=(path,stat.st_ino,size,stat.st_mtime_ns)
        old=self.states.get(tid)
        if old and old[0]==key:
            return old,0,False
        previous=old[1] if _appendable(old,key) else None
        if previous is None:
            self.history.pop(tid,None)
        # Read updates to files already on screen first. For large appends,
        # take a fresh bounded tail instead of reading an unbounded slice.
        delta=size-(previous['position'] if previous else 0)
        if delta>BATCH:
            previous=None
            self.history.pop(tid,None)
        if used>=BATCH or (used>=BATCH//4 and delta>BATCH-used):
            return (old if previous else None),0,True
        block=parse(path,tid,size,BATCH,previous=previous)
        state=_trim(block,previous,since)
        if previous is None and state['cut'] and len(state['events'])<MAX_EVENTS:
            if not state['baseline'] or state['baseline']>=since:
                self.history[tid]=(max(0,size-HISTORY_LIMIT),None,None)
        return (key,state,checkpoint(path,state['position'])),min(delta,BATCH),False
    def current(self,scope):
        from live import profile_stamp
        return (scope==self.scope and self.proof is not None and self.proof==profile_stamp()
                and time.monotonic()-self.checked<38)
    def pulse(self,scope):
        # Only stat the files that the last verified snapshot actually opened.
        if not self.current(scope):return dict(scope=scope,stale=True)
        if self.pending:return self.view(None,scope)
        for old in self.states.values():
            path=old[0][0]
            try:
                st=path.stat()
                changed=old[0]!=(path,st.st_ino,st.st_size,st.st_mtime_ns)
            except OSError:changed=True
            if changed:break
        else:return dict(scope=scope,same=True)
        return self.view(None,scope)

    def view(self,c,scope,now=None):
        at=now if now is not None else int(time.time())
        since=at-30*DAY
        if self.scope!=scope:
            self.states.clear()
            self.history.clear()
            self.pending=False
            self.requests=Requests(self.home)
            self.scope=scope
        if c is not None:
            from live import profile_stamp
            proof=profile_stamp()
            cursor=None
            records={}
            more=False
            for _ in range(12):
                page=threads(c,cursor=cursor)
                for row in page['data']:
                    if (row.get('updatedAt') or at)>=since:records[row['id']]=row
                cursor=page.get('nextCursor')
                if not cursor or all((r.get('updatedAt') or at)<since for r in page['data']):break
            else:more=bool(cursor)
            self.records=records;self.more=more;self.proof=proof;self.checked=time.monotonic()
        else:
            records=self.records;more=self.more
        used=skipped=forks=unavailable=0
        meta={};events=[];deferred=False;keep={}
        for tid,t in records.items():
            meta[tid]=[(t.get('name') or '未命名会话')[:88],t.get('modelProvider') or '',t.get('model') or '',bool(t.get('parentThreadId'))]
            if t.get('forkedFromId'):
                forks+=1
                continue
            try:
                path=path_for(self.home,t)
                cache,n,pending=self._load(tid,path,since,used)
                used+=n
                deferred=deferred or pending
                if cache is not None:keep[tid]=cache
            except (ValueError,AttributeError,KeyError,TypeError,OSError,OverflowError):
                skipped+=1;unavailable+=1
        # A verified list is reused while paging, without a new thread/list
        # or a model request per page. A change of account discards all pages.
        for tid in tuple(self.history):
            if tid not in keep:self.history.pop(tid,None)
        if not deferred and used<BATCH//4 and self.history:
            tid=next(iter(self.history))
            try:
                old=keep[tid]
                keep[tid],n=self._advance(tid,old[0],old,since)
                used+=n
            except (ValueError,AttributeError,KeyError,TypeError,OSError,OverflowError):
                self.history.pop(tid,None)
        # Mid-pass reads only advance the private cursor. Do not serialize
        # the same thousands of rows at every step. The last page always
        # publishes the new snapshot and clears the pending state.
        if (c is None and self.pending and self.history and not deferred
                and len(keep)==len(self.states)
                and all(self.states.get(tid) is row for tid,row in keep.items())):
            return dict(scope=scope,same=True,backfill=True,
                        historyPending=len(self.history),bytesRead=used)
        for tid,(_,state,_) in keep.items():
            if state['cut'] or state['gap']>=since or len(state['events'])>=MAX_EVENTS:skipped+=1
            for ts,m,eff,turn,delta,known,single,windows in state['events']:
                if not since<=ts<=at:continue
                i,cache,o,reason,write=delta
                events.append([ts,tid,m if m and MODEL.fullmatch(m) else '',i,cache if known else None,o,reason,eff if eff in ('low','medium','high','xhigh','max','minimal','ultra') else '',single,write,windows])
        self.pending=backfill=deferred or bool(self.history)
        self.states=keep
        http,warning=self.requests.scan(set(records),since)
        events.sort(reverse=True,key=lambda x:x[0])
        return dict(scope=scope,at=at,meta=meta,events=events[:MAX_EVENTS],http=list(reversed(http)),
                    skipped=skipped,unavailable=unavailable,readable=len(keep),forks=forks,more=more or len(events)>MAX_EVENTS,backfill=backfill,historyPending=len(self.history),
                    httpNote=warning,bytesRead=used)

