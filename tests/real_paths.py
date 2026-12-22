"""No connection to a live Codex account/Bridge. Real DB + desktop dispatch with scripted stdio boundary."""
import tempfile,runpy,os,time,sys,json,uuid
from unittest.mock import patch
from pathlib import Path
from contextlib import ExitStack
with tempfile.TemporaryDirectory() as tmp, ExitStack() as stack:
 os.environ['CODEX_HOME']=tmp
 app=runpy.run_path('Codex Bridge/Bridge.pyw')
 import workspace,schedule as s,conversations
 from test_adopt import Fixture,uid,limits,stamp
 from outcomes import LEGACY_NOTE,NEWER,UNCLEAR
 class Reader(Fixture):
  def close(self):pass
  def candidates(self,exact=None,**kwargs):
   return [dict(id=self.tid,name=self.thread['name'],cwd='mock')],None
  def verify(self,id,cwd):assert id==self.tid and cwd=='mock'
  def call(self,m,**kw):
   if m=='thread/turns/list' and kw.get('limit')==32 and hasattr(self,'older'):return {'data':[self.turn,self.older]}
   if m=='thread/items/list':return {'data':[]}
   return super().call(m,**kw)
 f=Reader();account='A'
 for mod in (workspace,s,conversations):stack.enter_context(patch.object(mod,'Codex',return_value=f))
 for mod in (workspace,s):stack.enter_context(patch.object(mod,'quota',side_effect=lambda *_,**kw:(account,limits())))
 launch=stack.enter_context(patch.object(workspace,'launch'))
 stack.enter_context(patch.object(workspace,'ring'))
 a=app['Application'](Path(tmp)/'kedu-desktop')
 def plan(op,**kw):return a.dispatch('plan',op,dict(scope=a.plans.scope,**kw))
 def desk(op,**kw):return a.dispatch('desk',op,dict(id=f.tid,**kw))
 def denied(fn):
  try:fn()
  except s.Problem:return
  raise AssertionError('Expected a rejected operation')
 d=plan('board');assert d['jobs']==[]
 d=plan('scan')
 p=dict(d['rules'],enabled=True,quota=True,network=True,confirmRoutes=True,confirmChannels=True,confirmed=True)
 denied(lambda:plan('configure',**p))
 review=plan('review',**p)
 assert not plan('rules')['enabled'] and review['effects']==[] and not launch.called
 p=plan('configure',**p,reviewed=review['reviewed'])
 t=d['items'][0]
 j,=plan('adopt',**t,confirmed=True,version=p['version'])
 def snapshot():
  with a.plans.store.tx() as db:
   return [db.execute('select * from '+name).fetchall() for name in ('policies','jobs','attempts')]
 before=snapshot();new=dict(p,confirmed=True,confirmRoutes=True,confirmChannels=True,text='换一句')
 preview=plan('review',**new)
 assert preview['effects'][0]['change']=='撤销' and snapshot()==before
 with patch.object(s,'now',return_value=stamp+15):
  f.older=f.turn
  f.turn=dict(id=uid(),startedAt=stamp-6,completedAt=None,status='interrupted',items=[])
  f.thread['model']='different'
  a.plans.store.execute(a.plans.store.jobs('A')[0])
  outcome,=plan('activity')['jobs']
  assert outcome['state']=='skipped' and outcome['note']==NEWER and outcome['outcome']['started']==stamp-6
  assert not f.writes
  denied(lambda:plan('configure',**new,reviewed=preview['reviewed']))
  with a.plans.store.tx() as db:
   old=a.plans.store.lookup(db,j['key']);old.pop('outcome');a.plans.store.update(db,old,'skipped',LEGACY_NOTE)
  before=snapshot();outcome,=plan('activity')['jobs'];assert outcome['note']==NEWER and snapshot()==before
  f.turn['startedAt']=stamp+16;a.plans.explained.clear()
  assert plan('activity')['jobs'][0]['note']==UNCLEAR
 account='B';denied(lambda:plan('review',**new));account='A'
 print('PASS review rollback, compare-and-swap, account change, new turn before route, no writes, historical time boundary')
 data=dict(mode='message',anchor='custom',due=stamp+1800,grace=900,text='demo',confirmed=True,batch=uid(),targets=[dict(id=f.tid,turn=f.turn['id'])])
 jobs=plan('save',**data);denied(lambda:plan('save',**data))
 j=next(x for x in jobs if x['mode']=='message')
 for action in ['pause','edit','resume','cancel']:
  jobs=plan('change',action=action,key=j['key'],version=j['version'],due=stamp+2400,text='adjusted')
  j=next(x for x in jobs if x['mode']=='message')
  if action=='edit':assert j['state']=='paused' and j['text']=='adjusted'
 assert j['state']=='cancelled' and not f.writes
 print('PASS schedule, duplicate, pause, edit, resume and cancel')
 requestId=uid();message=dict(requestId=requestId,input='demo')
 assert desk('history')['thread']['id']==f.tid
 f.fail=True;denied(lambda:desk('send',**message));assert len(f.writes)==1
 assert desk('send',**message)['duplicate']
 f.queued=f.writes
 assert desk('delivery',requestId=requestId)['status']=='queued'
 f.queued=[];f.turn['items']=[dict(type='userMessage',clientId=f.writes[0]['clientUserMessageId'])]
 assert desk('delivery',requestId=requestId)['status']=='seen'
 f.turn.update(status='completed',completedAt=stamp+17)
 assert desk('delivery',requestId=requestId)['status']=='completed' and len(f.writes)==1
 print('PASS ambiguous receipt, duplicate, queued, seen then completed; exactly one simulated write')
