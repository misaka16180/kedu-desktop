import os,sys,subprocess,time,queue,threading,ctypes as ct,json,tempfile
from pathlib import Path
from ctypes import wintypes as w
base=Path('Codex Bridge').resolve()
sys.path.insert(0,str(base/'engine'))
from control_room import register
from runtime import Lease
u=ct.windll.user32
u.GetWindowThreadProcessId.argtypes=[w.HWND,ct.POINTER(w.DWORD)]
u.IsWindowVisible.argtypes=[w.HWND]
u.PostMessageW.argtypes=[w.HWND,w.UINT,w.WPARAM,w.LPARAM]
callback=ct.WINFUNCTYPE(w.BOOL,w.HWND,w.LPARAM)
def owned(pid):
 out=[]
 @callback
 def match(h,l):
  pk=w.DWORD()
  u.GetWindowThreadProcessId(h,ct.byref(pk))
  if pk.value==pid:
   title=ct.create_unicode_buffer(150);u.GetWindowTextW(w.HWND(h),title,150)
   if title.value=='刻度 · Codex 工作台':out.append(h)
  return True
 u.EnumWindows(match,0);return out
def expect(op):
 for _ in range(5):
  req=lines.get(timeout=9)
  if 'window' in req:
   (root/'desktop-v5.hwnd').write_text(str(req['window']))
   continue
  print(req['op'])
  if req['op']==op:return req
 raise AssertionError(op)
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
 root=Path(tmp)/'kedu-desktop';root.mkdir()
 lease=Lease(root/'desktop-v5.lock');assert lease.acquire()
 proc=subprocess.Popen([str(base/'desktop/BridgeDesk.exe'),str(root/'webview'),'0','show'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,creationflags=subprocess.CREATE_NO_WINDOW)
 register(root,'surface',proc.pid)
 lines=queue.Queue()
 def pump():
  for line in proc.stdout:lines.put(json.loads(line))
 threading.Thread(target=pump,daemon=True).start()
 try:
  expect('overview')
  assert not expect('sync')['data']['roster']
  time.sleep(.55)
  h,=owned(proc.pid)
  assert u.IsWindowVisible(h)
  def width():
   r=w.RECT();assert u.GetWindowRect(w.HWND(h),ct.byref(r))
   return r.right-r.left
  before=width()
  for i in (10,0):
   assert u.PostMessageW(h,0x8000+117,i,0)
   expect("sync");time.sleep(.32)
   assert (width()<before if i==10 else width()==before),(width(),before)
  assert u.PostMessageW(h,0x10,0,0)
  time.sleep(.25);assert not u.IsWindowVisible(h)
  print("hidden",h,owned(proc.pid),proc.pid,proc.poll(),list(lines.queue), (root/"desktop-v5.hwnd").exists())
  assert proc.poll() is None and h in owned(proc.pid)
  realenv=dict(os.environ,CODEX_HOME=tmp)
  subprocess.run([sys.executable,'-I','-B',str(base/'Bridge.pyw'),'auto'],env=realenv,check=True,timeout=7,creationflags=subprocess.CREATE_NO_WINDOW)
  assert expect('sync')['data']['roster']
  assert u.IsWindowVisible(h) and owned(proc.pid)==[h]
  assert u.PostMessageW(h,0x8000+117,0,0)
  # The previous overview may still be awaiting its first reply.
  assert u.PostMessageW(h,0x8000+117,7,0)
  expect('state');assert owned(proc.pid)==[h]
  print('PASS real WebView2, cold start, hide, second invocation to auto, navigate access, one HWND',h)
 finally:
  proc.stdin.close();lease.close()
  try:proc.wait(timeout=5)
  except subprocess.TimeoutExpired:proc.terminate();proc.wait()
