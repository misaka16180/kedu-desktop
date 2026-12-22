"""Real hidden WebView2, real one-minute timer, isolated home and account-only fake transport."""
from pathlib import Path
import json, os, runpy, sys, tempfile, threading, time, ctypes
from unittest.mock import patch

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
    os.environ['CODEX_HOME'] = tmp
    module = runpy.run_path('Codex Bridge/Bridge.pyw')
    root = Path(tmp) / 'kedu-desktop'
    app = module['Application'](root)
    sampler = app.plans.sampler
    calls = []
    class Reader:
        def __enter__(self):return self
        def __exit__(self,*args):pass
        def call(self,method,**kwargs):
            calls.append(method)
            if method == 'account/read':
                return dict(account=dict(type='chatgpt'),workspaceRouting=dict(chatgptAccountId='isolated'))
            assert method == 'account/rateLimits/read'
            return dict(accountId='isolated',ordinaryUsageAllowed=True,rateLimits=dict(limitId='codex',
                planType='prolite',primary=dict(windowDurationMins=10080,usedPercent=7,resetsAt=int(time.time())+9000),secondary=None))
    sampler.client = Reader
    sampler.configure(1, None)
    app.rt.start = lambda:None
    app.rt.close = lambda:None
    done = threading.Event()
    send = app.emit
    def emit(obj):
        send(obj)
        if obj.get('sampleReady'): done.set()
    app.emit = emit
    start = time.monotonic()
    window = threading.Thread(target=app.run,args=(0,True))
    window.start()
    try:
        assert done.wait(85), calls
        elapsed = time.monotonic() - start
        hwnd = int((root/'desktop-v5.hwnd').read_text())
        assert not ctypes.windll.user32.IsWindowVisible(ctypes.c_void_p(hwnd))
        assert app.host.poll() is None and sampler.background and 59 <= elapsed <= 80
        assert calls == ['account/read','account/rateLimits/read'],calls
        assert not app.plans.store.jobs(sampler.account)
        print('PASS isolated WebView2 tray, one sample after',round(elapsed,2),'s',calls)
    finally:
        app.host.stdin.close()
        window.join(10)
        assert not window.is_alive()
        assert sampler.closed
