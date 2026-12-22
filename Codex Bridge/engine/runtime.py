"""Per-user opt-in configuration and single-owner endpoint, Windows only."""
import ctypes as ct
from ctypes import wintypes as wt
import json
import os
from pathlib import Path
import re
import secrets
import threading
import time
import uuid
import msvcrt
from bridge_core import Bridge, PORT


class Blob(ct.Structure):
    _fields_ = [('size',wt.DWORD), ('data',ct.POINTER(ct.c_ubyte))]


def protect(raw, decrypt=False):
    source = (ct.c_ubyte * len(raw)).from_buffer_copy(raw)
    data, out = Blob(len(raw), source), Blob()
    lib = ct.WinDLL('crypt32', use_last_error=True)
    fn = lib.CryptUnprotectData if decrypt else lib.CryptProtectData
    fn.argtypes = [ct.POINTER(Blob), ct.c_void_p, ct.c_void_p, ct.c_void_p, ct.c_void_p, wt.DWORD, ct.POINTER(Blob)]
    fn.restype = wt.BOOL
    if not fn(ct.byref(data), None, None, None, None, 1, ct.byref(out)):
        raise ct.WinError(ct.get_last_error())
    try:
        return ct.string_at(out.data, out.size)
    finally:
        release = ct.WinDLL('kernel32').LocalFree
        release.argtypes = [ct.c_void_p];release.restype=ct.c_void_p
        release(out.data)


def replace(path, raw):
    tmp=path.with_name(path.name+'.'+secrets.token_hex(8)+'.tmp')
    try:
        tmp.write_bytes(raw)
        for i in range(6):
            try:os.replace(tmp,path);return
            except PermissionError:
                if i==5:raise
                time.sleep(.04)
    finally:tmp.unlink(missing_ok=True)


class Settings:
    def __init__(self, root):
        self.root=Path(root).resolve();self.root.mkdir(parents=True,exist_ok=True)
        self.file=self.root/'bindings.dpapi'
        self.status_file=self.root/'runtime.json'
        self.stop_flag=self.root/'disabled'

    def save(self, bridge, enabled):
        if not enabled:self.stop_flag.write_bytes(b'1')
        with bridge.lock:
            targets=[dict(alias=a,id=b.thread['id'],name=b.thread['name'],cwd=b.thread['cwd'],
                          replies=b.replies,history=b.history,key=b.key) for a,b in bridge.slots.items()]
        doc={'schema':1,'enabled':bool(targets and enabled),'targets':targets}
        replace(self.file,protect(json.dumps(doc,ensure_ascii=False).encode('utf-8')))
        if (self.root/'delivery.db').exists():
            from delivery import Journal
            Journal(self.root).keep(bridge.slots if enabled else {})
        if enabled:self.stop_flag.unlink(missing_ok=True)

    def read(self):
        b=Bridge()
        if not self.file.exists():return b,False
        cfg=json.loads(protect(self.file.read_bytes(),True))
        if cfg['schema']!=1:raise ValueError('版本不兼容')
        for target in cfg['targets']:
            a=target['alias'];tid=str(uuid.UUID(target['id']))
            if not re.fullmatch('[-_a-zA-Z0-9]{43}',target['key']):raise ValueError('格式错误')
            b.bind(a,{'id':tid,'name':target['name'],'cwd':target['cwd']},target['replies'] is True,target['history'] is True)
            b.slots[a].key=target['key']
        return b, bool(cfg['enabled'] and b.slots and not self.stop_flag.exists())

    def version(self):
        try:v=self.file.stat().st_mtime_ns
        except FileNotFoundError:v=None
        return (v,self.stop_flag.exists())

    def status(self):
        try:
            state=json.loads(self.status_file.read_bytes())
            if abs(time.time()-state['time'])<6:return state['status']
        except (OSError,ValueError,KeyError,TypeError):pass
        return '未检测到插件服务。请在 Codex 中打开或恢复一个会话。'

    def forget(self):
        (self.root/'reception-off').write_bytes(b'1')
        from doorbell import ring
        ring(self.root,'service')
        if (self.root/'delivery.db').exists():
            from delivery import Journal
            Journal(self.root).keep({})
        if (self.root/'reception.db').exists():
            from reception import Inbox
            with Inbox(self.root).tx() as db:
                db.execute('DELETE FROM jobs');db.execute('DELETE FROM routes');db.execute('DROP TABLE IF EXISTS creation');db.execute('DROP TABLE IF EXISTS desktop_mail');db.execute('DROP TABLE IF EXISTS desktop_listeners')
        self.stop_flag.write_bytes(b'1');self.file.unlink(missing_ok=True)


class Lease:
    def __init__(self,path):
        self.path=path;self.f=None
    def acquire(self):
        if self.f is not None:return True
        f=self.path.open('a+b');f.seek(0)
        try:msvcrt.locking(f.fileno(),msvcrt.LK_NBLCK,1)
        except OSError:f.close();return False
        self.f=f;return True
    def close(self):
        if self.f is not None:
            self.f.close();self.f=None


class Runtime:
    def __init__(self,settings,port=PORT):
        self.cfg=settings;self.port=port
        self.lease=Lease(self.cfg.root/'owner.lock')
        self.stopping=threading.Event();self.worker=threading.Thread(target=self.work,daemon=True)
    def start(self):
        try:
            from planner_trigger import launch
            launch(self.cfg.root)
        except Exception:
            pass  # Scheduling is optional and never blocks the message bridge.
        from reception import Reception
        self.reception=Reception(self.cfg);self.reception.start();self.worker.start()
    def close(self):
        self.stopping.set();self.reception.close();self.worker.join(3)
    def publish(self,state):
        try:
            if not hasattr(self,'birth'):
                from control_room import process
                self.birth=(process(os.getpid()) or {}).get('born')
            replace(self.cfg.status_file,json.dumps({'status':state,'time':time.time(),'pid':os.getpid(),'born':self.birth}).encode())
        except OSError:pass
    def work(self):
        active=None;marker=object();retry=0;last=0;state='初始化中'
        try:
            while not self.stopping.is_set():
                if not self.lease.acquire():self.stopping.wait(.9);continue
                try:
                    new=self.cfg.version()
                    if marker!=new or (retry and time.monotonic()>=retry):
                        if active:active.stop();active=None
                        marker=new;retry=0;last=0
                        # Never expose an endpoint for an unconfigured or paused profile.
                        if new[1] or new[0] is None:state='插件就绪，接口未启用。请打开设置。'
                        else:
                            bridge,enabled=self.cfg.read()
                            if enabled:
                                from delivery import Journal
                                bridge.journal=Journal(self.cfg.root)
                                bridge.journal.keep(bridge.slots)
                                try:bridge.start(self.port)
                                except OSError:
                                    state=f'端口 {self.port} 不可用，请先关闭旧版会话桥。';retry=time.monotonic()+6
                                else:
                                    active=bridge;state=f'已运行 · 127.0.0.1:{self.port} · {len(bridge.slots)} 个已授权会话'
                            else:state='插件就绪，接口未启用。请打开设置。'
                except Exception:
                    if active:active.stop();active=None
                    state='配置无法读取，已拒绝启动。请打开设置检查。';retry=time.monotonic()+8
                if time.monotonic()-last>2:
                    self.publish(state);last=time.monotonic()
                self.stopping.wait(.5)
        finally:
            if active:active.stop()
            if self.lease.f is not None:self.cfg.status_file.unlink(missing_ok=True)
            self.lease.close()
