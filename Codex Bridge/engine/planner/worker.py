import sys,os,ctypes as ct,subprocess,json,threading,time,uuid
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
from schedule import Store,Lease,Bell,ring,launch,Codex,Problem,quota,threads,latest,require,get_target,ACTIVE,now
from ctypes import wintypes as wt
from control_room import register,held
from doorbell import k
from usage import observe
HOME=Path(os.getenv('CODEX_HOME') or Path.home()/'.codex').resolve()
BASE=(HOME/'kedu-desktop').resolve()

def sleep_until(bell,due,event=None):
    # Absolute Windows timer includes time spent asleep. Don't wake the machine.
    k.CreateWaitableTimerW.argtypes=[wt.LPVOID,wt.BOOL,wt.LPCWSTR]
    k.CreateWaitableTimerW.restype=wt.HANDLE
    k.SetWaitableTimer.argtypes=[wt.HANDLE,ct.POINTER(ct.c_longlong),wt.LONG,wt.LPVOID,wt.LPVOID,wt.BOOL]
    k.WaitForMultipleObjects.argtypes=[wt.DWORD,ct.POINTER(wt.HANDLE),wt.BOOL,wt.DWORD]
    k.WaitForMultipleObjects.restype=wt.DWORD
    h=k.CreateWaitableTimerW(None,True,None)
    if not h:raise ct.WinError()
    try:
        handles=[bell.h,h]
        if due!=float('inf'):
            tick=ct.c_longlong(int((due+11644473600)*10000000))
            if not k.SetWaitableTimer(h,ct.byref(tick),0,None,None,False):raise ct.WinError()
        if event:handles.append(event)
        result=k.WaitForMultipleObjects(len(handles),(wt.HANDLE*len(handles))(*handles),False,0xffffffff)
        if result>=len(handles):raise ct.WinError()
        return result
    finally:k.CloseHandle(h)

def worker(store):
    from monitor import Monitor
    lease=Lease(store.root/'worker.lock')
    if not lease.acquire():
        time.sleep(.08)
        if not lease.acquire():return
    capability=Lease(store.root/'routes39.lock')
    adoption=Lease(store.root/'adopt392.lock')
    channels=Lease(store.root/'channels310.lock')
    supervisor=Lease(store.root/'control40.lock')
    spacing=Lease(store.root/'spacing60.lock')
    wake=Lease(store.root/'wake61.lock')
    dynamic=Lease(store.root/'dynamic70.lock')
    try:
        for token in (capability,adoption,channels,supervisor,spacing,wake,dynamic):
            if not token.acquire():
                time.sleep(.08)
                if not token.acquire():raise RuntimeError('无法确认排班后台版本。')
    except Exception:
        dynamic.close();wake.close();spacing.close();supervisor.close();channels.close();adoption.close();capability.close();lease.close();raise
    register(store.root,'worker')
    mon=Monitor(store,store.root.parent.parent)
    try:
        with Bell(store.root,'plan') as bell:
            while True:
                with store.tx() as db:
                    j=store.next(db);p=store.policy(db);check=store.next_check(db)
                    if held(db) or (not j and not check and not p['enabled']):
                        dynamic.close();wake.close();spacing.close();supervisor.close();channels.close();adoption.close();capability.close();lease.close();return
                mon.setup(p)
                if j and j['due']<=time.time():
                    store.execute(j);ring(store.root,'changed');continue
                if check and check['checkAt']<=time.time():
                    store.check_launch(check);ring(store.root,'changed');continue
                if mon.delay()<=time.time():mon.check(p);continue
                due=min(j['due'] if j else float('inf'),mon.delay(),check['checkAt'] if check else float('inf'))
                if sleep_until(bell,due,mon.directory.event if mon.directory else None)==2:
                    try:mon.schedule(mon.directory.take())
                    except OSError:mon.problem()
    finally:mon.close();dynamic.close();wake.close();spacing.close();supervisor.close();channels.close();adoption.close();capability.close();lease.close()


if __name__=='__main__':worker(Store(BASE/'planner'))
