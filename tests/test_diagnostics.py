"""Offline fixtures for the branch reader and panel. No network, no user conversations."""
import sys, tempfile, hashlib, json, uuid, unittest, os
from pathlib import Path
from contextlib import ExitStack
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parent/'..'/'Codex Bridge'/'engine'/'planner'))
import workspace as app
app.Desk=app.Workspace
import  diagnostics as diag
from test_adopt import uid, Fixture, limits

ACCOUNT = hashlib.sha256(b'account-local').hexdigest()
AUDIO = dict(type='input_audio',audio_url='data:audio/wav;base64,QVVESU8=')
IMAGE = dict(type='input_image',image_url='data:image/png;base64,QUJD')
ERROR = 'unexpected status 400 Bad Request: CC Switch local proxy failed while handling Codex endpoint /responses. Provider: OpenAI Official; model: test; cause: Audio input is not supported by this model. sensitive-text'

def line(kind, **payload):
    return (json.dumps(dict(timestamp='2026-12-13T01:02:03Z',type=kind,payload=payload))+'\n').encode()

def event(kind, turn, **kwargs):return line('event_msg',type=kind,turn_id=turn,**kwargs)

def start(turn, trigger='composer'):
    return event('task_started',turn,turn_attribution=dict(turn_trigger=trigger))+line('turn_context',turn_id=turn,model='test-model')

def close(turn, err=None):return event('task_complete',turn,error=err)

def ref(part, data, ordinal=0):
    return dict(thread_id=part,end_ordinal_exclusive=ordinal+data.count(b'\n'),end_byte_offset=len(data))

class Sample(unittest.TestCase):
    def setUp(self):
        self.env=ExitStack();self.addCleanup(self.env.close)
        self.home=Path(self.env.enter_context(tempfile.TemporaryDirectory(prefix="chatcontinue-diagnostics-"))).resolve()
        self.folder=self.home/'sessions'/'2026'/'12'/'13';self.folder.mkdir(parents=True)
        self.tid=uid();self.part=uid();self.other=uid();self.a=uid();self.b=uid();self.last=uid()
        self.t=dict(id=self.tid,path=str(self.path(self.tid)))
    def path(self,part):
        return self.folder/('rollout-2026-12-13T12-01-02-'+self.tid+('' if part==self.tid else '_'+part)+'.jsonl')
    def head(self,base=None,**kw):
        data=dict(id=self.tid,creator_account_id='account-local',creator_user_id='user-private',cli_version='1.2.3',history_base=base)
        return line('session_meta',**dict(data,**kw))
    def put(self,part,data):
        path=self.path(part);path.write_bytes(data);self.t['path']=str(path)
    def report(self,focus=None):return diag.report(self.home,self.t,focus,ACCOUNT)
    def sample(self):
        first=self.head()+start(self.a)+line('response_item',type='function_call_output',output=[AUDIO,IMAGE])+close(self.a)
        self.put(self.tid,first+start(self.other)+close(self.other,dict(message=ERROR)))
        second=self.head(ref(self.tid,first))+start(self.b)+close(self.b,dict(codex_error_info='usage_limit_exceeded'))
        self.put(self.part,second+start(self.other)+line('response_item',type='message',role='user',content=[AUDIO])+close(self.other))
        third=self.head(ref(self.part,second,first.count(b'\n')))+start(self.last,'resume_interrupted_task')+close(self.last,dict(message='Error running remote compact task: '+ERROR))
        self.put(uid(),third)
    def test_branch_and_privacy(self):
        self.sample();result=self.report(self.b)
        self.assertEqual((result['parts'],result['partial']),(3,0));self.assertEqual(result['counts']['audioRejections'],1)
        self.assertEqual(result['selected'],result['lastQuota']);self.assertEqual(result['selected']['turnId'],self.b)
        self.assertEqual(result['lastAudioCompleted']['turnId'],self.a);self.assertEqual(result['counts']['audio'],1)
        bad=result['firstAudioRejected'];self.assertEqual(bad['turnId'],self.last);self.assertEqual(bad['http'],400)
        self.assertEqual(bad['route'],'official_proxy');self.assertEqual(bad['trigger'],'resume_interrupted_task');self.assertEqual(bad,result['lastCompactFailure'])
        self.assertEqual(bad['model'],'test-model');self.assertTrue(bad['remoteCompact']);self.assertIsNone(self.report(self.other)['selected'])
        for private in ('sensitive-text','account-local','user-private',self.other,str(self.folder),'QVVESU8','data:image','Provider:'):
            self.assertNotIn(private,json.dumps(result))
    def test_audio_recovery_keeps_last_quota_event(self):
        raw=self.head()+start(self.a)+close(self.a,dict(codex_error_info='usage_limit_exceeded'))
        raw+=start(self.b)+close(self.b,dict(message=ERROR))
        raw+=start(self.last)+line('response_item',type='function_call_output',output=[AUDIO])+close(self.last)
        self.put(self.tid,raw);result=self.report(self.last)
        self.assertEqual(result['lastQuota']['turnId'],self.a)
        self.assertEqual(result['lastAudioCompleted'],result['selected'])
        self.assertEqual(result['lastAudioRejected']['turnId'],self.b)
        self.assertIsNone(result['firstAudioRejected'])
    def test_media_origin_and_no_inference_from_missing_start(self):
        raw=self.head()+start(self.a)+line('response_item',type='message',role='user',content=[AUDIO,IMAGE])
        raw+=line('response_item',type='function_call_output',output=[AUDIO,IMAGE])
        raw+=line('response_item',type='custom_tool_call_output',output=[AUDIO])+close(self.a)
        raw+=start(self.b)+close(self.b,dict(message=ERROR))+close(self.last,dict(message=ERROR))
        self.put(self.tid,raw);result=self.report(self.a)
        self.assertEqual(tuple(result['selected'][k] for k in ['audio','image','toolAudio','toolImage']),(3,2,2,1))
        self.assertEqual(result['firstAudioRejected']['toolAudio'],0)
        self.assertNotIn('toolAudio',result['lastAudioRejected'])
    def test_text_cannot_spoof_media_or_failure(self):
        text=json.dumps([AUDIO,IMAGE,ERROR]);data=self.head()+start(self.a)
        for kind,kw in [('function_call_output',dict(output=text)),('message',dict(role='assistant',content=[AUDIO,IMAGE])),('message',dict(role='user',content=[dict(type='input_text',text=text),dict(type='input_audio',audio_url='not-inline')]))]:
            data+=line('response_item',type=kind,**kw)
        self.put(self.tid,data+close(self.a));r=self.report(self.a)
        self.assertEqual(r['counts'],{'completed':1});self.assertIsNone(r['lastAudioCompleted']);self.assertIsNone(r['lastFailure'])
    def test_missing_loop_duplicate(self):
        root=self.head();base=ref(self.tid,root)
        self.put(self.part,self.head(base));self.assertRaises(ValueError,self.report)
        self.put(self.part,self.head(dict(base,thread_id=self.part)));self.assertRaises(ValueError,self.report)
        self.put(self.tid,root);self.put(self.part,self.head(base));self.assertEqual(self.report()['parts'],2)
        self.path(self.tid).with_name(self.path(self.tid).name.replace('12-01-02','12-03-04')).write_bytes(root)
        self.assertRaises(ValueError,self.report)
    def test_current_and_predecessor_identity(self):
        for kw in [dict(id=uid()),dict(session_id=uid()),dict(creator_account_id=None),dict(creator_account_id='wrong')]:
            self.put(self.tid,self.head(**kw));self.assertRaises(ValueError,self.report)
        root=self.head();self.put(self.tid,root)
        self.put(self.part,self.head(ref(self.tid,root),creator_user_id='new-owner'));self.assertRaises(ValueError,self.report)
        self.t['path']=str(self.home/self.path(self.tid).name);Path(self.t['path']).write_bytes(root);self.assertRaises(ValueError,self.report)
    def test_bad_bounds_and_oversize(self):
        root=self.head()+start(self.a)+close(self.a);base=ref(self.tid,root);self.put(self.tid,root)
        for kw in [dict(end_byte_offset=len(root)-1),dict(end_byte_offset=len(root)+1),dict(end_byte_offset=True),dict(end_ordinal_exclusive=2),dict(end_ordinal_exclusive=0)]:
            self.put(self.part,self.head(dict(base,**kw)));self.assertRaises(ValueError,self.report)
        tail=self.head(base);self.put(self.part,tail)
        with patch.object(diag,'MAX_BYTES',len(root)+len(tail)-1):self.assertRaises(ValueError,self.report)
        with patch.object(diag,'MAX_BYTES',len(root)+len(tail)):self.assertEqual(self.report()['parts'],2)
    def test_history_replaced_between_reads(self):
        root=self.head();self.put(self.tid,root)
        chain=diag.lineage(self.home,self.t,ACCOUNT)
        with patch.object(diag,'lineage',return_value=chain):
            self.put(self.tid,self.head(creator_account_id='account-other'));self.assertRaises(ValueError,self.report)
            temp=self.folder/'other.tmp';temp.write_bytes(root);os.replace(temp,self.path(self.tid));self.assertRaises(ValueError,self.report)
    def test_partial_line_or_bad_json(self):
        raw=self.head()+start(self.a)+line('response_item',type='function_call_output',output='x'*1200)+b'{oops}\n'+close(self.a)+b'{"timestamp":'
        self.put(self.tid,raw)
        with patch.object(diag,'MAX_LINE',450):
            result=self.report(self.a);self.assertEqual(result['partial'],3);self.assertEqual(result['selected']['status'],'completed')
    def test_reroute_and_cancel(self):
        raw=self.head()+start(self.a)+event('model_reroute',self.a,to_model='new-model')+event('turn_aborted',self.a)
        self.put(self.tid,raw);ev=self.report(self.a)['selected'];self.assertEqual(ev['model'],'new-model');self.assertEqual(ev['status'],'interrupted');self.assertIsNone(ev['errorClass'])
    def panel(self):
        self.sample();self.f=Fixture();self.f.tid=self.tid;self.f.thread=self.t.copy();self.acct=ACCOUNT;enter=self.env.enter_context
        enter(patch.object(app,'HOME',self.home));enter(patch.object(app,'Codex',return_value=self.f));enter(patch.object(app,'quota',side_effect=lambda c:(self.acct,limits())))
        self.d=app.Desk(app.Store(self.home/'planner'));self.d.account=ACCOUNT;self.d.scope=uid();self.d.rows={self.tid:dict(turn=self.b)}
        self.req=dict(id=self.tid,scope=self.d.scope,path='arbitrary',turnId=self.a,turn=self.last)
    def run_check(self,**kw):return self.d.run('diagnostic',dict(self.req,**kw))
    def test_scope_account_and_target(self):
        self.panel();self.assertEqual(self.run_check()['selected']['turnId'],self.b)
        for args in [dict(scope='invalid'),dict(id=uid()),dict(id=None),dict(receiptKey=uid())]:self.assertRaises(app.Problem,self.run_check,**args)
        self.f.thread=dict(self.t,id=uid());self.assertRaises(app.Problem,self.run_check)
        self.f.thread=self.t;self.acct='alternate';self.assertRaises(app.Problem,self.run_check)
        self.assertTrue(self.d.run('meter',self.req)['changedAccount']);self.assertFalse(self.d.rows);self.assertIsNone(self.d.scope)
        self.assertRaises(app.Problem,self.run_check);self.assertFalse(self.f.writes)
    def test_receipt_uses_only_linked_turn(self):
        self.panel();key=uid();job=dict(key=key,account=ACCOUNT,target=dict(id=self.tid),turnId=self.a)
        def update(**kw):
            with self.d.store.tx() as db:self.d.store.update(db,dict(job,**kw),'seen','test')
        update();data=self.run_check(receiptKey=key);self.assertEqual(set(data),{'selected','partial'});self.assertEqual(data['selected']['turnId'],self.a)
        update(turnId=uid());self.assertIsNone(self.run_check(receiptKey=key)['selected'])
        for kw in [dict(turnId=None),dict(account='other'),dict(target=dict(id=uid()))]:
            update(**kw);self.assertRaises(app.Problem,self.run_check,receiptKey=key)
        self.assertFalse(self.f.writes)
    def test_change_during_read(self):
        self.panel();original=diag.report
        def flip(*args):
            result=original(*args);self.d.scope=uid();return result
        with patch.object(diag,'report',side_effect=flip):self.assertRaises(app.Problem,self.run_check)

if __name__=='__main__':unittest.main(verbosity=2)
