import os,sys,time,sqlite3,tempfile,json,runpy
from pathlib import Path
from unittest.mock import patch
from contextlib import closing
with tempfile.TemporaryDirectory() as tmp:
 os.environ['CODEX_HOME']=tmp
 app=runpy.run_path('Codex Bridge/Bridge.pyw')
 from control_room import reference
 from schedule import seal
 import workspace
 root=Path(tmp)/'kedu-desktop'
 a=app['Application'](root)
 now=int(time.time())
 def insert(db,k,age,state,acct='A'):
  body=dict(key=k,target=dict(name='private-title',id='private-thread'),mode='auto',state=state,account=acct,note='private-note',text='private-message',updated=now-age,due=now-age)
  db.execute('INSERT INTO jobs VALUES(?,?,?,?)',(k,state,now-age,seal(body)))
 with a.plans.store.tx() as db:
  for i in range(14):insert(db,str(i),i+80,'skipped')
  insert(db,'exact',3600,'completed')
  insert(db,'day',86400,'failed')
  insert(db,'waiting',-120,'waiting')
  insert(db,'else',3900,'unknown','B')
 with patch('time.time',return_value=now):
  q=a.dispatch('desk','overview',{})['queue']
  assert len(q['series'])==24 and q['series'][-1]=={'skipped':14} and q['series'][-2]=={'completed':1,'unknown':1}
  assert q['upcoming'][0]['ref']==reference('waiting') and 'private' not in json.dumps(q)
  def timeline(t,h,kind,o=0):return a.dispatch('desk','timeline',dict(end=t,hours=h,filter=kind,offset=o))
  first=timeline(now,1,'skip')
  second=timeline(now,1,'skip',10)
  assert first['total']==14 and len(second['rows'])==4 and 'private' not in json.dumps(first)
  assert len({r['ref'] for r in first['rows']+second['rows']})==14
  assert timeline(now-3600,1,'done')['total']==1 and timeline(now,24,'review')['total']==1
  try:timeline(now,25,'all');raise AssertionError('range')
  except app['Problem']:pass
 class Client:
  def __enter__(self):return self
  def __exit__(self,*args):pass
 with patch.object(workspace,'Codex',Client),patch.object(workspace,'quota',return_value=('A',{})):
  j=a.dispatch('plan','activity',dict(ref=reference('exact')))['job']
  assert j['key']=='exact' and 'account' not in j
  try:a.dispatch('plan','activity',dict(ref=reference('else')));raise AssertionError('account')
  except app['Problem']:pass
 print('PASS hourly boundaries, status, pagination, private projection and account-bound record')
