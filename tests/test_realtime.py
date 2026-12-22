from pathlib import Path
from unittest.mock import patch
from test_tokens import NOW,counts,reading
import test_ledger,unittest,tempfile,time,sqlite3,json,uuid,ccfeed,telemetry

class TestFeed(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory();self.addCleanup(tmp.cleanup)
        self.path=Path(tmp.name).resolve()/'usage.db'
        self.tid=str(uuid.uuid4())
        self.db=sqlite3.connect(self.path)
        self.addCleanup(self.db.close)
        self.db.executescript("""
         create table providers(id text,app_type text,name text, settings_config text);
         insert into providers values('A','codex','Test (hidden@example.com)','secret-123');
         create table proxy_request_logs(session_id text,app_type text,data_source text,created_at integer,provider_id text,model text,input_tokens int,cache_read_tokens int,cache_creation_tokens int,output_tokens int,total_cost_usd text,first_token_ms int,latency_ms int,status_code int,input_token_semantics int,cost_multiplier text,error_message text);
        """)
    def add(self,sid=None,app='codex',source='proxy',inp=234420,cost='0.1438232',sem=1):
        self.db.execute("insert into proxy_request_logs values(?,?,?,?,'A','gpt-6.3-astra',?,232718,0,928,?,18224,47016,200,?,'1','secret-123')",(sid or 'codex_'+self.tid,app,source,NOW,inp,cost,sem))
        self.db.commit()
    def read(self,**kw):
        return ccfeed.read([self.tid],now=NOW,path=self.path,**kw)
    def test_allowlist_and_sync(self):
        self.add()
        self.add(app='claude');self.add(source='codex_session')
        self.add(sid='other_'+self.tid);self.add(sid='codex_'+str(uuid.uuid4()))
        x=self.read()
        self.assertEqual(len(x['rows']),1)
        r=x['rows'][0]
        self.assertEqual((r[3]-r[4],r[5],round(r[6]*6.8,2)),(1702,928,.98))
        self.assertEqual(r[7:10],[18224,47016,200])
        self.assertNotIn('@',str(r));self.assertNotIn('secret',str(x))
        self.assertTrue(self.read(after=x['mark'])['same'])
        self.add(cost='0');y=self.read(after=x['mark'])
        self.assertTrue(y['append']);self.assertIsNone(y['rows'][0][6])
        self.assertEqual(len(y['rows']),1)
        self.assertEqual(self.db.execute('select count(*) from proxy_request_logs').fetchone()[0],6)
        self.db.execute("delete from proxy_request_logs");self.db.commit()
        self.assertFalse(self.read(after=y['mark'])['append'])
    def test_bad_schema(self):
        self.add(sem=0);self.add(inp=1);self.assertEqual(self.read()['skipped'],2)
        self.db.execute('drop table providers');self.assertIn('error',self.read())
        self.assertIn('error',ccfeed.read([],path=self.path.with_name('missing.sqlite')))
    def test_no_repeated_reads(self):
        case=test_ledger.TestLedger();case.setUp();self.addCleanup(case.doCleanups)
        with patch.object(telemetry.time,'time',return_value=NOW):
            x=case.read()
            self.assertTrue(x['events'][0][8])
            with patch.object(telemetry,'threads',side_effect=AssertionError):
                self.assertTrue(case.ledger.pulse('1')['same'])
                self.assertTrue(case.ledger.pulse('2')['stale'])
                raw=reading(1,counts(180,105,20),counts(100,70,15))
                with case.path.open('ab') as f:f.write(raw)
                y=case.ledger.pulse('1')
                self.assertEqual(y['bytesRead'],len(raw));self.assertTrue(y['events'][0][8])
                self.assertEqual(len(y['events']),2)
                with case.path.open('ab') as f:f.write(reading(0,counts(300,178,40),counts(50,20,10)))
                self.assertFalse(case.ledger.pulse('1')['events'][0][8])
                self.assertTrue(case.ledger.pulse('1')['same'])
                case.ledger.checked-=40
                self.assertTrue(case.ledger.pulse('1')['stale'])
if __name__=='__main__':unittest.main()

