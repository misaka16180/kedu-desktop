"""Single desktop lifetime. No per-page windows, navigation files or HTTP management endpoints."""
import sys,os,json,threading,subprocess,ctypes as ct,time,errno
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
ROUTES=('home','auto','plan','jobs','usage','chat','agents','access','settings','restore','mini','requests','realtime','activity')
OPS={
 'source':set('status connect refresh auto clear'.split()),
 'desk':set('bridgeInfo bridgePrepare bridgeEnable bridgeCheck bridgeFolder sourceLicense subscriptionGuide overview timeline control list pin history send delivery state switch bind remove rotate key web agents tree childHistory simulate routeCreate routeEdit routeKey routeSwitch routeRemove dmView dmSend dmCancel dmNudge childRequestInfo childPreview childRequest childRequestStatus'.split()),
 'plan':set('ccfeed pulse ledger sync readMeter scan board review activity meter sampleInterval jobs rules configure save change default receipt diagnostic adopt tokens open openUsage radar radarLocal pauseAll'.split())}

def activate(root,index,lock):
    # During a fast re-open the previous controller may still be draining
    # work even though the window no longer exists. Retry the same lease.
    user=ct.windll.user32
    user.PostMessageW.argtypes=(wt.HWND,wt.UINT,wt.WPARAM,wt.LPARAM)
    for _ in range(65):
        if lock.acquire():return False
        info=identity(root/'surface.process.json')
        if info:
            try:
                hwnd=int((root/'desktop-v5.hwnd').read_text(encoding='ascii'))
                pid=wt.DWORD()
                user.GetWindowThreadProcessId(wt.HWND(hwnd),ct.byref(pid))
                if pid.value==info['pid']:
                    user.AllowSetForegroundWindow(info['pid'])
                    if user.PostMessageW(hwnd,0x8000+117,index,0):return True
            except (OSError,ValueError):pass
            found=[]
            @ct.WINFUNCTYPE(wt.BOOL,wt.HWND,wt.LPARAM)
            def match(hwnd,unused):
                pid=wt.DWORD()
                user.GetWindowThreadProcessId(wt.HWND(hwnd),ct.byref(pid))
                if pid.value==info['pid']:
                    title=ct.create_unicode_buffer(128)
                    user.GetWindowTextW(wt.HWND(hwnd),title,128)
                    if title.value=='ChatContinue':found.append(hwnd)
                return True
            user.EnumWindows(match,0)
            if found:
                user.AllowSetForegroundWindow(info['pid'])
                if user.PostMessageW(found[0],0x8000+117,index,0):return True
        time.sleep(.08)
    raise TimeoutError('instance not ready')

def close_host_input(stream):
    # A buffered write can fail again on close() after Windows has already
    # closed the other end. Only tolerate disconnected-pipe errors here.
    try:stream.close()
    except OSError as exc:
        if (exc.errno not in (errno.EPIPE,errno.EINVAL,errno.ECONNRESET)
                and getattr(exc,'winerror',None) not in (109,232,233)):
            raise

_bridge_gate=threading.Lock()

def plugin_request(op,data):
    """Only local registration metadata at startup. Never take paths or CLI flags from the page."""
    import importlib.util
    if op in ('bridgePrepare','bridgeEnable'):
        if set(data)!={'confirmed'} or data['confirmed'] is not True:
            raise Problem('请先确认本次插件操作。')
    elif data or op not in ('bridgeInfo','bridgeCheck'):
        raise Problem('插件检测无需参数。')
    if not _bridge_gate.acquire(blocking=False):
        raise Problem('上一项插件操作尚未结束，请稍后检查。')
    try:
        path=ROOT.parent/'codex-plugin'/'manage.py'
        if not path.is_file() or path.resolve()!=path:
            if op=='bridgeInfo':return dict(state='incomplete',message='未找到随附的 Bridge。请重新完整解压 ChatContinue，保留 codex-plugin 文件夹。')
            raise Problem('未找到随附的 Bridge，请完整解压 ChatContinue。')
        spec=importlib.util.spec_from_file_location('_kedu_bridge_manager',path)
        manager=importlib.util.module_from_spec(spec)
        spec.loader.exec_module(manager)
        home=Path(os.getenv('CODEX_HOME') or Path.home()/'.codex')
        try:
            return manager.desktop(op,home)
        except manager.Problem as e:
            if op=='bridgeInfo':return dict(state='blocked',message=str(e))
            raise Problem(str(e)) from None
    except Problem:raise
    except Exception:
        msg='无法核对插件，请检查 Codex 配置、ChatContinue 文件和版本，再重新检测。'
        if op=='bridgeInfo':return dict(state='unavailable',message=msg)
        raise Problem(msg) from None
    finally:
        _bridge_gate.release()

class Application:
    def __init__(self,root):
        self.root=root
        self.desk=Conversations(root)
        self.plans=Workspace(Store(root/'planner'))
        self.rt=Runtime(self.desk.cfg)
        self.feed=SubscriptionFeed(root)
        self.pipe=threading.Lock()
        self.stopped=False
        self.ready=False
    def dispatch(self,ns,op,data):
        if not isinstance(data,dict) or op not in OPS.get(ns,()):raise Problem('操作不受支持。')
        if ns=='source':return self.feed.handle(op,data)
        if ns=='desk' and op in ('bridgeInfo','bridgeCheck','bridgePrepare','bridgeEnable'):
            return plugin_request(op,data)
        if ns=='desk' and op=='bridgeFolder':
            if data:raise Problem('只能打开本版附带的插件文件夹。')
            path=ROOT.parent/'codex-plugin'
            try:
                if path.resolve()!=path or not (path/'Bridge.cmd').is_file():
                    raise Problem('未找到插件。请完整解压新版 ChatContinue，保留 codex-plugin 文件夹。')
                os.startfile(str(path))
            except OSError:raise Problem('请在 ChatContinue 主目录中打开 codex-plugin 文件夹。')
            return True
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
    def receive(self,plan,desk,meter,subscription,source):
        try:
            for line in self.host.stdout:
                if len(line)>19000000:continue
                try:req=json.loads(line)
                except ValueError:continue
                if not isinstance(req,dict) or type(req.get('id'))!=int:continue
                if req['id']==0:
                    if req.get('event')=='closing':break
                    if type(req.get('window'))==int:
                        self.ready=True
                        replace(self.root/'desktop-v5.hwnd',str(req['window']).encode())
                    continue
                if req.get('ns')=='plan':lane=subscription if req.get('op')=='readMeter' else meter if req.get('op') in ('pulse','ccfeed','ledger','tokens','radar','radarLocal') else plan
                elif req.get('ns')=='source':lane=source
                else:lane=desk
                lane.submit(self.serve,req)
        finally:
            # Stop writes BEFORE executor shutdown waits for in-flight
            # operations. A late reply must not flush to a closed WebView.
            self.stopped=True
    def shutdown(self):
        from contextlib import ExitStack
        self.stopped=True
        with ExitStack() as stack:
            stack.callback(self.host.wait,timeout=5)
            stack.callback(self.host.stdout.close)
            if hasattr(self.rt,'reception'):stack.callback(self.rt.close)
            stack.callback(self.desk.close)
            stack.callback(close_host_input,self.host.stdin)
            stack.callback(self.plans.sampler.close)
            stack.callback(self.feed.stop)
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
                self.receive(plan,desk,meter,subscription,source)
        finally:
            self.shutdown()

class InstanceBusy(Exception):pass
class DesktopFailure(Exception):pass

def main():
    root=(Path(os.getenv('CODEX_HOME') or Path.home()/'.codex')/'kedu-desktop').resolve()
    root.mkdir(exist_ok=True,parents=True)
    name=next((r for r in sys.argv[1:] if r in ROUTES),'restore')
    quiet='--tray' in sys.argv
    lock=Lease(root/'desktop-v5.lock')
    if not lock.acquire():
        if quiet:return
        try:
            if activate(root,ROUTES.index(name),lock):return
        except TimeoutError as exc:
            raise InstanceBusy from exc
    try:
        app=Application(root)
        try:app.run(ROUTES.index('activity' if name=='restore' else name),quiet)
        except Exception as exc:
            if app.ready:raise DesktopFailure from exc
            raise
    finally:lock.close()
if __name__=='__main__':
    try:main()
    except Exception as exc:
        if '--tray' not in sys.argv:
            if isinstance(exc,InstanceBusy):msg='上一个工作台仍在启动或退出。请稍等几秒，再打开 ChatContinue。'
            elif isinstance(exc,DesktopFailure):msg='工作台连接异常，窗口已关闭。请重新打开 ChatContinue，并在任务记录中核对最近的操作。'
            else:msg='无法打开 ChatContinue，请检查程序文件与 WebView2。'
            ct.windll.user32.MessageBoxW(None,msg,'ChatContinue',16)
