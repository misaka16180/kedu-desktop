"""Single desktop lifetime. No per-page windows, navigation files or HTTP management endpoints."""
import sys,os,json,threading,subprocess,ctypes as ct,time
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from ctypes import wintypes as wt

ROOT=Path(__file__).resolve().parent
sys.path[:0]=[str(ROOT/'engine'),str(ROOT/'engine/planner')]
from runtime import Settings,Runtime,Lease,replace
from control_room import register,identity
from conversations import Conversations
from workspace import Workspace
from schedule import Store
from bridge_core import Problem
from doorbell import Bell
from subscription_feed import SubscriptionFeed
from subscription_http import PAGE, LICENSE
ROUTES=('home','auto','plan','jobs','usage','chat','agents','access','settings','restore','mini','requests','realtime')
OPS={
 'source':set('status connect refresh auto clear'.split()),
 'desk':set('sourceLicense subscriptionGuide overview timeline control list pin history send delivery state switch bind remove rotate key web agents tree childHistory simulate routeCreate routeEdit routeKey routeSwitch routeRemove dmView dmSend dmCancel dmNudge childRequestInfo childPreview childRequest childRequestStatus'.split()),
 'plan':set('ccfeed pulse ledger sync readMeter scan board review activity meter sampleInterval jobs rules configure save change default receipt diagnostic adopt tokens open openUsage radar radarLocal pauseAll'.split())}

def activate(root,index):
    user=ct.windll.user32
    user.PostMessageW.argtypes=(wt.HWND,wt.UINT,wt.WPARAM,wt.LPARAM)
    for _ in range(35):
        info=identity(root/'surface.process.json')
        if info:
            try:
                hwnd=int((root/'desktop-v5.hwnd').read_text(encoding='ascii'))
                pid=wt.DWORD()
                user.GetWindowThreadProcessId(wt.HWND(hwnd),ct.byref(pid))
                if pid.value==info['pid']:
                    user.AllowSetForegroundWindow(info['pid'])
                    if user.PostMessageW(hwnd,0x8000+117,index,0):return
            except (OSError,ValueError):pass
            found=[]
            @ct.WINFUNCTYPE(wt.BOOL,wt.HWND,wt.LPARAM)
            def match(hwnd,unused):
                pid=wt.DWORD()
                user.GetWindowThreadProcessId(wt.HWND(hwnd),ct.byref(pid))
                if pid.value==info['pid']:
                    title=ct.create_unicode_buffer(128)
                    user.GetWindowTextW(wt.HWND(hwnd),title,128)
                    if title.value=='刻度 · Codex 工作台':found.append(hwnd)
                return True
            user.EnumWindows(match,0)
            if found:
                user.AllowSetForegroundWindow(info['pid'])
                if user.PostMessageW(found[0],0x8000+117,index,0):return
        time.sleep(.08)
    raise RuntimeError('instance not ready')

class Application:
    def __init__(self,root):
        self.root=root
        self.desk=Conversations(root)
        self.plans=Workspace(Store(root/'planner'))
        self.rt=Runtime(self.desk.cfg)
        self.feed=SubscriptionFeed(root)
        self.pipe=threading.Lock()
        self.stopped=False
    def dispatch(self,ns,op,data):
        if not isinstance(data,dict) or op not in OPS.get(ns,()):raise Problem('操作不受支持。')
        if ns=='source':return self.feed.handle(op,data)
        if ns=='desk' and op in ('subscriptionGuide','sourceLicense'):
            if data:raise Problem('只接受固定的订阅参考页面。')
            try:os.startfile(PAGE if op=='subscriptionGuide' else LICENSE)
            except OSError:raise Problem('无法打开浏览器，请检查系统的默认浏览器。')
            return True
        if ns=='plan':
            if op not in ('sync','scan','board','activity','tokens','radar','radarLocal') and (not self.plans.scope or data.get('scope')!=self.plans.scope):
                raise Problem('账号已变化，请刷新。')
            if op=='configure' and not data.get('reviewed'):raise Problem('请先核对规则影响。')
            return self.plans.run(op,data)
        return self.desk.run(op,data)
    def emit(self,obj):
        raw=json.dumps(obj,ensure_ascii=False,separators=(',',':')).encode()+b'\n'
        with self.pipe:
            if self.stopped:return
            try:self.host.stdin.write(raw);self.host.stdin.flush()
            except (OSError,ValueError):self.stopped=True
    def serve(self,req):
        reply=dict(id=req['id'])
        try:reply['value']=self.dispatch(req['ns'],req['op'],req.get('data',{}))
        except Problem as e:reply['error']=str(e);reply['code']=e.status
        except Exception:reply['error']='无法完成操作，请检查本机连接和登录状态。'
        self.emit(reply)
    def changes(self):
        with Bell(self.root/'planner','changed') as bell:
            while not self.stopped and bell.wait(4000000):self.emit(dict(changed=True))
    def run(self,index,quiet):
        exe=ROOT/'desktop/BridgeDesk.exe'
        self.host=subprocess.Popen([str(exe),str(self.root/'surface-v5'),str(index),'quiet' if quiet else 'show'],cwd=exe.parent,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,creationflags=subprocess.CREATE_NO_WINDOW)
        register(self.root,'surface',self.host.pid)
        self.desk.center.host=self.host.pid;self.desk.center.tray=True
        try:
            self.rt.start()
            self.plans.sampler.start(self.emit)
            threading.Thread(target=self.changes,daemon=True).start()
            threading.Thread(target=self.feed.watch,args=(self.emit,),daemon=True).start()
            with ThreadPoolExecutor(1) as plan,ThreadPoolExecutor(3) as desk,ThreadPoolExecutor(1) as meter,ThreadPoolExecutor(1) as subscription,ThreadPoolExecutor(1) as source:
                for line in self.host.stdout:
                    if len(line)>19000000:continue
                    try:req=json.loads(line)
                    except ValueError:continue
                    if not isinstance(req,dict) or type(req.get('id'))!=int:continue
                    if req.get('id')==0 and type(req.get('window'))==int:
                        replace(self.root/'desktop-v5.hwnd',str(req['window']).encode())
                        continue
                    if req.get('ns')=='plan':lane=subscription if req.get('op')=='readMeter' else meter if req.get('op') in ('pulse','ccfeed','ledger','tokens','radar','radarLocal') else plan
                    elif req.get('ns')=='source':lane=source
                    else:lane=desk
                    lane.submit(self.serve,req)
        finally:
            self.stopped=True;self.feed.stop();self.plans.sampler.close();self.host.stdin.close();self.desk.close();self.rt.close()
            self.host.wait(timeout=5)

def main():
    root=(Path(os.getenv('CODEX_HOME') or Path.home()/'.codex')/'kedu-desktop').resolve()
    root.mkdir(exist_ok=True,parents=True)
    name=next((r for r in sys.argv[1:] if r in ROUTES),'restore')
    quiet='--tray' in sys.argv
    lock=Lease(root/'desktop-v5.lock')
    if not lock.acquire():
        if not quiet:activate(root,ROUTES.index(name))
        return
    try:Application(root).run(ROUTES.index('home' if name=='restore' else name),quiet)
    finally:lock.close()
if __name__=='__main__':
    try:main()
    except Exception:
        if '--tray' not in sys.argv:ct.windll.user32.MessageBoxW(None,'无法打开刻度，请检查程序文件与 WebView2。','刻度 · Codex 工作台',16)
