"""Run every offline planner fixture in a clean interpreter and profile.
Legacy script tests replace fake transport functions at import time, so do
not load them into unittest discovery together with real transport tests.
"""
from pathlib import Path
import os
import subprocess
import sys
import tempfile

root=Path(__file__).resolve().parent.parent
paths=[root/"tests",root/"Codex Bridge"/"engine"/"planner",root/"Codex Bridge"/"engine"]
runner="""import sys,unittest
sys.path[:0]=sys.argv[2:]
tests=unittest.defaultTestLoader.loadTestsFromName(sys.argv[1])
ok=unittest.TextTestRunner().run(tests).wasSuccessful()
print('CASES',tests.countTestCases())
raise SystemExit(0 if ok else 1)"""

def main():
    total=0
    scripts=0
    for path in sorted(paths[0].glob("test_*.py"))+[paths[0]/"spacing.py"]:
        with tempfile.TemporaryDirectory(prefix="kedu-offline-") as tmp:
            env=dict(os.environ,CODEX_HOME=tmp)
            for key in ("CODEX_THREAD_ID","CODEX_TURN_ID","CODEX_BRIDGE_TOKEN"):
                env.pop(key,None)
            result=subprocess.run([sys.executable,"-I","-B","-X","utf8","-c",runner,path.stem,*map(str,paths)],
                                  cwd=root,env=env,capture_output=True,text=True,encoding="utf8",timeout=120)
        if result.returncode:
            print(path.name,result.stdout[-700:],result.stderr[-1500:])
            raise SystemExit(result.returncode)
        count=int(result.stdout.strip().split("CASES ")[-1])
        total+=count
        scripts+=int(not count)
        print(path.stem,count or "script","OK",flush=True)
    print("PASS",total,"test cases and",scripts,"standalone assertion scripts")
if __name__=="__main__":main()
