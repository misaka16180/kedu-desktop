import unittest,json
from test_tokens import line,reading,counts,NOW,tokens
import workspace,test_ledger

class Proof(unittest.TestCase):
    def setUp(self):
        self.week=dict(used_percent=10,window_minutes=10080,resets_at=NOW+53000)
        self.short=dict(used_percent=30,window_minutes=300,resets_at=NOW+1000)
        self.sample=dict(limit_id="codex",primary=self.week,secondary=None,plan_type=None,credits={"private":"SENSITIVE"})
    def test_redact_and_reject(self):
        proof=lambda **kw:tokens.allowance(dict(self.sample,**kw),NOW)
        self.assertEqual(proof(),[None,NOW+53000,"",None,90])
        self.assertEqual(proof(plan_type="prolite"),[None,NOW+53000,"prolite",None,90])
        self.assertEqual(proof(primary=self.short,secondary=self.week),[NOW+1000,NOW+53000,"",70,90])
        self.assertEqual(proof(primary=self.week,secondary=self.short),[NOW+1000,NOW+53000,"",70,90])
        self.assertEqual(proof(primary=dict(self.short,used_percent=3.45)),[NOW+1000,None,"",96.55,None])
        self.assertEqual(proof(plan_type="SENSITIVE")[2],"other")
        self.assertIsNone(proof(limit_id="other"))
        self.assertIsNone(proof(secondary=self.week))
        for invalid in [None,{},dict(self.week,used_percent=101),dict(self.week,resets_at=NOW-190),dict(self.week,window_minutes=1440),dict(self.week,used_percent=True)]:
            self.assertIsNone(proof(primary=invalid))
        self.assertNotEqual(workspace.estimate_profile('a'),workspace.estimate_profile('b'))
    def test_incremental_evidence(self):
        c=test_ledger.TestLedger()
        c.setUp();self.addCleanup(c.doCleanups)
        last=counts(235200,234668,886)
        total=counts(235280,234703,891)
        raw=line(50,'token_count',info=dict(total_token_usage=total,last_token_usage=last),rate_limits=self.sample)
        c.read()
        with c.path.open("ab") as f:f.write(raw)
        s=c.read()
        self.assertEqual(s['events'][0][10],[None,NOW+53000,"",None,90])
        self.assertEqual(s['bytesRead'],len(raw))
        self.assertNotIn("SENSITIVE",json.dumps(s))
        with c.path.open("ab") as f:f.write(reading(40,counts(235380,234753,1001),counts(100,50,110)))
        self.assertIsNone(c.read()['events'][0][10])
        with c.path.open("ab") as f:f.write(line(10,'token_count',info=dict(total_token_usage=counts(235580,234903,1251),last_token_usage=counts(100,40,110)),rate_limits=self.sample))
        self.assertIsNone(c.read()['events'][0][10])
if __name__=="__main__":unittest.main()

