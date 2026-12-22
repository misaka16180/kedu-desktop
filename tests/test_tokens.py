from datetime import datetime,timezone
from pathlib import Path
import sys,json,tempfile,uuid,unittest
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parent/'..'/'Codex Bridge'/'engine'/'planner'))
import workspace as app
app.Desk=app.Workspace
import monitor,radar,tokens

NOW=1800000000
def counts(i,c,o,r=0,w=0):
    d=dict(input_tokens=i,output_tokens=o,reasoning_output_tokens=r,cache_write_input_tokens=w,total_tokens=i+o)
    if c is not None:d['cached_input_tokens']=c
    return d
def line(age,kind,**params):
    direct=kind in ('turn_context','session_meta','response_item')
    return json.dumps(dict(timestamp=datetime.fromtimestamp(NOW-age,timezone.utc).isoformat(),
        type=kind if direct else 'event_msg',payload=params if direct else dict(type=kind,**params))).encode()+b'\n'
def reading(age,total,last=None):
    return line(age,'token_count',info=dict(total_token_usage=total,last_token_usage=last or total))

class Suite(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory();self.addCleanup(tmp.cleanup)
        self.home=Path(tmp.name).resolve();self.tid=str(uuid.uuid4());self.segment=str(uuid.uuid4())
        self.file=self.home/'sessions'/f'rollout-2026-12-12T17-59-33-{self.tid}_{self.segment}.jsonl'
        self.file.parent.mkdir();self.m=tokens.Monitor(self.home)
        self.row={'path':str(self.file),'id':self.tid,'updatedAt':NOW,'model':'configured','name':'test'}
        self.head=line(3600,'session_meta',id=self.tid)+line(3390,'task_started',turn_id='T')+line(3380,'turn_context',model='X',effort='low',turn_id='T')
    def call(self,m,**kw):
        self.assertEqual(m,'thread/list');self.assertTrue(kw['currentAccountOnly'] and not kw['archived'])
        return dict(data=[self.row,self.row])
    def scan(self,*lines):
        self.file.write_bytes(self.head+b''.join(lines))
        return self.m.scan(self,900,NOW)['items'][0]
    def test_delta_and_route(self):
        a=counts(100,90,10,3);b=counts(190,130,20,5);c=counts(210,150,29,9)
        x=self.scan(reading(900,a),reading(898,a),reading(850,b),line(82,'model_reroute',to_model='Y'),
            reading(75,b),reading(2,c),reading(1,c),line(0,'response_item',text='secret fixture'),reading(-5,counts(230,161,31)))
        self.assertEqual((x['tokens'],x['input'],x['cached'],x['output'],x['reasoning']),(129,110,60,19,6))
        self.assertEqual(x['turnTokens'],129);self.assertEqual(x['bins'][0],100);self.assertEqual(x['bins'][-1],29)
        self.assertEqual([(g['model'],g['tokens']) for g in x['groups']],[('X',100),('Y',29)])
        self.assertNotIn('secret fixture',str(self.m.cache));self.assertNotIn('secret fixture',str(x));self.assertIsNone(x['pace'])
    def test_velocity(self):
        lines=[reading(295-60*j,counts(100*(j+1),40*(j+1),10*(j+1))) for j in range(5)]
        x=self.scan(*lines);self.assertEqual(x['pace']['tokens'],110);self.assertEqual(x['status'],'live')
        with patch.object(tokens,'parse',side_effect=AssertionError):
            y=self.m.scan(self,900,NOW+230)['items'][0];self.assertEqual(y['status'],'pending');self.assertIsNone(y['pace'])
        y=self.scan(*lines,line(0,'task_complete',turn_id='T'));self.assertEqual(y['status'],'ended');self.assertIsNone(y['pace'])
        y=self.scan(*lines,line(42,'task_started',turn_id='Z'));self.assertEqual(y['turnTokens'],0);self.assertFalse(y['fromContext']);self.assertIsNone(y['pace'])
    def test_missing_and_reset(self):
        x=self.scan(reading(1100,counts(10,None,0)),reading(830,counts(50,15,4)),reading(300,counts(80,None,10)))
        self.assertFalse(x['cacheKnown']);self.assertEqual(x['tokens'],80)
        x=self.scan(reading(990,counts(900,810,10)),reading(60,counts(22,12,2),counts(15,8,2)),reading(50,counts(22,12,2)))
        self.assertTrue(x['partial']);self.assertEqual(x['tokens'],17)
        x=self.scan(reading(990,counts(100,90,10)),reading(400,counts(150,120,20)),reading(120,counts(250,310,8)),reading(10,counts(270,165,22)))
        self.assertTrue(x['partial']);self.assertEqual(x['tokens'],182)
        x=self.scan(reading(920,counts(10,5,0)),b'{"type":"event_msg","payload":{"type":"token_count"\n',reading(50,counts(20,9,1)))
        self.assertTrue(x['partial']);self.assertEqual(x['tokens'],11)
    def test_truncated_and_uncommitted(self):
        older=reading(45,counts(3000,2000,50),counts(500,350,5))
        newer=reading(25,counts(3400,2300,60));partial=reading(1,counts(4000,2520,70))[:-8]
        with patch.object(tokens,'MAX_BYTES',len(older+newer+partial)):
            x=self.scan(older,newer,partial);self.assertEqual(x['tokens'],410);self.assertTrue(x['partial'])
    def test_identity(self):
        self.assertEqual(monitor.PAT.search(self.file.name)[1],self.tid)
        self.assertEqual(monitor.PAT.search(self.file.name.replace('_'+self.segment,''))[1],self.tid)
        self.file.write_bytes(line(300,'session_meta',id=self.segment)+reading(10,counts(40,30,5)))
        self.assertEqual(self.m.scan(self,900,NOW)['skipped'],1)
        for path in ('relative','//abc/def',str(self.home/self.file.name)):
            with self.assertRaises(ValueError):tokens.path_for(self.home,dict(self.row,path=path))
        with self.assertRaises(ValueError):self.m.scan(self,123,NOW)
    def test_radar(self):
        good=radar.load(self.home);self.assertIn('gpt-6.3-astra:max',good['items'])
        small=dict(good,items={'one':{}})
        with patch.object(radar,'download',return_value=small):radar.load(self.home,True)
        with patch.object(radar,'public',side_effect=OSError):
            with self.assertRaises(OSError):radar.load(self.home,True)
        self.assertEqual(radar.load(self.home),small)
        index=dict(batch=dict(id='1',sha256='a',pricingSnapshotId='p',entryCount=1,publishedAt=good['published']),rankings=[dict(id='codex-local:gpt-6.3-astra:max',estimatedReferenceCostUsd=2)])
        sample=dict(batch_id='1',batch_sha256='b',pricing_snapshot_id='p',status='complete',entries=[{}])
        with patch.object(radar,'public',side_effect=[index,sample]) as api:
            with self.assertRaises(ValueError):radar.download()
            self.assertEqual([x.args[0] for x in api.call_args_list],['api/v1/radar/latest.json','data/reference-snapshots/latest.json'])

        row=dict(model_configuration_id=index['rankings'][0]['id'],model_configuration=dict(provider_id='codex-local',raw_model_id='gpt-6.3-astra',reasoning_effort='max',route_type='custom_endpoint'),cost_coverage='complete',usage=dict(input_tokens=500,cached_input_tokens=400,output_tokens=50),estimated_api_cost_usd=1)
        sample.update(batch_sha256='a',published_at=good['published'],entries=[row])
        with patch.object(radar,'public',side_effect=[index,sample]):
            with self.assertRaises(ValueError):radar.load(self.home,True)
        row['estimated_api_cost_usd']=2
        with patch.object(radar,'public',side_effect=[index,sample]):
            result=radar.load(self.home,True);self.assertTrue(result['checked'])
            self.assertEqual(result['items']['gpt-6.3-astra:max']['usd'],2)
        with patch.object(radar,'download',return_value=dict(result,published='2020-01-01T00:00:00Z')):
            with self.assertRaises(ValueError):radar.load(self.home,True)
        self.assertEqual(radar.load(self.home),result)

if __name__=='__main__':unittest.main(verbosity=2)
