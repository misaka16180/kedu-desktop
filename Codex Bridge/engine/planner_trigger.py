"""Only launch a worker if user-confirmed scheduled work exists."""
from pathlib import Path
import sqlite3, subprocess, sys, os
from contextlib import closing
from doorbell import ring
from runtime import Lease,replace
import time,json

def launch(root):
    root=Path(root)
    folder=root/'planner'
    db=folder/'schedule.db'
    if not db.is_file():return
    from control_room import held
    with closing(sqlite3.connect(db,timeout=2)) as con:
        if held(con):return
        checking=con.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='launch_checks'").fetchone() and con.execute('SELECT 1 FROM launch_checks LIMIT 1').fetchone()
        if not checking and not con.execute("SELECT 1 FROM jobs WHERE state IN ('ready','waiting') LIMIT 1").fetchone():
            if not con.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='policies'").fetchone():return
            if not con.execute('SELECT 1 FROM policies WHERE enabled=1').fetchone():return
    ring(folder,'plan')
    test=Lease(folder/'worker.lock')
    if not test.acquire():return
    test.close()
    py=Path(sys.executable).with_name('pythonw.exe')
    script=Path(__file__).resolve().parent/'planner'/'worker.py'
    env=dict(os.environ,CODEX_HOME=str(root.parent))
    for name in ('CODEX_THREAD_ID','CODEX_TURN_ID','CODEX_BRIDGE_TOKEN'):env.pop(name,None)
    subprocess.Popen([str(py),'-I','-B','-X','utf8',str(script),'worker'],
        cwd=script.parent,env=env,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,
        creationflags=subprocess.CREATE_NO_WINDOW|subprocess.CREATE_NEW_PROCESS_GROUP)

