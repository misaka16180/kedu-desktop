import sqlite3,unittest,tempfile,uuid,json
from pathlib import Path
from unittest.mock import patch
from test_tokens import counts,line,reading,NOW
import telemetry,live
class TestLedger(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory();self.addCleanup(tmp.cleanup)
        self.home=Path(tmp.name).resolve()
        self.tid=str(uuid.uuid4())
        self.other=str(uuid.uuid4())
        self.turn=str(uuid.uuid4())
        self.db=sqlite3.connect(self.home/'logs_2.sqlite');self.addCleanup(self.db.close)
        self.db.execute('create table logs(id integer primary key,ts int,ts_nanos int,thread_id text,target text,feedback_log_body text)')
        self.path=self.home/'sessions'/f'rollout-2026-12-12T17-59-33-{self.tid}.jsonl'
        self.path.parent.mkdir()
        self.path.write_bytes(line(100,'session_meta',id=self.tid)+line(80,'turn_context',turn_id=self.turn,model="gpt-6.3-astra",effort="high")+reading(70,counts(80,35,5))+line(50,'response_item',text='SENSITIVE-TEXT'))
        self.row=dict(id=self.tid,name="current",path=str(self.path),updatedAt=NOW)
        self.rows=[self.row,dict(self.row,id=self.other,forkedFromId=self.tid)]
        self.ledger=telemetry.Ledger(self.home)
    def call(self,method,**kw):
        self.assertEqual(method,'thread/list')
        self.assertTrue(kw['currentAccountOnly'])
        self.assertFalse(kw['archived'])
        return dict(data=self.rows)
    def add(self,prepare=False,code=200,tid=None,path='/responses',ts=NOW-8):
        kind='request' if prepare else 'client'
        body=f'turn_id={self.turn} model=gpt-6.3-astra '+('pre_compression_bytes=900 ' if prepare else 'completed ')+f'method=POST path="{path}" url=http://127.0.0.1:1234/ status={code} Authorization=DO-NOT-EXPORT'
        self.db.execute('insert into logs(ts,ts_nanos,thread_id,target,feedback_log_body) values(?,?,?,?,?)',(ts,0,tid or self.tid,'codex_http_client::'+kind,body))
        self.db.commit()
    def read(self,scope='1'):return self.ledger.view(self,scope,NOW)
    def test_http_isolation(self):
        self.add(True,ts=NOW-11);self.add(False,502)
        self.add(False,404,tid=str(uuid.uuid4())); self.add(False,999); self.add(path='/else')
        x=self.read()
        self.assertEqual(len(x['http']),1)
        self.assertEqual(x['http'][0][3:6],[502,3000,"local"])
        self.assertNotIn('DO-NOT-EXPORT',json.dumps(x))
        self.assertNotIn('SENSITIVE-TEXT',json.dumps(x))
        self.assertEqual(self.read()['http'],x['http'])
        self.add(False,200)
        self.assertEqual(len(self.read()['http']),2)
        self.rows=[]
        v=self.read('new')
        self.assertEqual((v['http'],v['events'],v['meta']),([],[],{}))
    def test_rotation(self):
        self.add();self.assertTrue(self.read()['http'])
        self.db.execute('delete from logs');self.db.commit()
        self.assertFalse(self.read()['http'])
        self.db.execute('drop table logs')
        self.assertTrue(self.read()['httpNote'])
    def test_ambiguous(self):
        self.add(True);self.add(True);self.read()
        self.add(True);self.add()
        self.assertIsNone(self.read()['http'][0][4])
    def test_incremental(self):
        a=self.read()
        self.assertEqual(a['forks'],1)
        self.assertEqual(len(a['events']),1)
        self.assertEqual(self.read()['bytesRead'],0)
        b=reading(5,counts(180,105,20,3))
        with self.path.open('ab') as f:f.write(b[:-12])
        self.assertEqual(self.read()['events'],a['events'])
        with self.path.open('ab') as f:f.write(b[-12:])
        x=self.read()
        self.assertEqual(x['bytesRead'],len(b))
        self.assertEqual(x['events'][0][2:7],['gpt-6.3-astra',100,70,15,3])
        self.assertEqual(x['events'],self.read()['events'])
    def test_account_hint(self):
        desk=type("Desk",(),{})()
        with patch.object(live,'profile_stamp',return_value=((42,1,20),None)),patch('signals.active_key',return_value="one") as key:
            def auth(c,identity_only):return 'one',{}
            self.assertEqual(live.identity_for_view(desk,None,auth)[0],'one')
            self.assertEqual(live.identity_for_view(desk,None,None)[0],'one')
            key.return_value='two'
            self.assertEqual(live.identity_for_view(desk,None,lambda *a,**kw:('two',{}))[0],'two')
if __name__=='__main__':unittest.main()

