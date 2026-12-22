from pathlib import Path
import sys,tempfile,os,runpy
with tempfile.TemporaryDirectory() as tmp:
 os.environ['CODEX_HOME']=tmp
 app=runpy.run_path('Codex Bridge/Bridge.pyw')
 root=Path(tmp)/'kedu-desktop'
 a=app['Application'](root)
 print(a.dispatch('desk','overview',{})['queue'])
 assert not a.dispatch('desk','state',{})['targets']
 try:a.dispatch('desk','planner',{});raise AssertionError
 except app['Problem']:pass
 assert not list(Path('Codex Bridge').rglob('Quota.exe'))
 print('PASS clean start, no second-UI endpoint')
