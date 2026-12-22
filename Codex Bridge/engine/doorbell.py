"""Process-local-session doorbell for the Windows desktop plugin. Data stays in SQLite."""

from ctypes import WinDLL, get_last_error, WinError
from ctypes.wintypes import HANDLE, BOOL, DWORD, LPCWSTR, LPVOID
import hashlib, os

k = WinDLL("kernel32", use_last_error=True)
k.CreateEventW.argtypes = [LPVOID, BOOL, BOOL, LPCWSTR]
k.CreateEventW.restype = HANDLE
k.OpenEventW.argtypes = [DWORD, BOOL, LPCWSTR]
k.OpenEventW.restype = HANDLE
k.WaitForSingleObject.argtypes = [HANDLE, DWORD]
k.WaitForSingleObject.restype = DWORD
for fn in (k.SetEvent, k.CloseHandle):
    fn.argtypes = [HANDLE]
    fn.restype = BOOL


def name(root, channel):
    s = os.path.normcase(os.path.abspath(root)) + "|" + channel
    return "Local\\Bridge32_" + hashlib.sha256(s.encode()).hexdigest()


def ring(root, channel):
    # A missing handle is normal: a future subscriber will first read the journal.
    h = k.OpenEventW(2, False, name(root, channel))
    if h:
        try:
            k.SetEvent(h)
        finally:
            k.CloseHandle(h)


class Bell:
    def __init__(self, root, channel):
        self.name = name(root, channel)
        self.h = None

    def __enter__(self):
        self.h = k.CreateEventW(None, False, False, self.name)
        if not self.h:
            raise WinError(get_last_error())
        return self

    def __exit__(self, *unused):
        if self.h:
            k.CloseHandle(self.h)
            self.h = None

    def wait(self, seconds):
        if seconds <= 0:
            return False
        rc = k.WaitForSingleObject(self.h, max(1, round(1000 * seconds)))
        if rc == 0:
            return True
        if rc == 258:
            return False
        raise WinError(get_last_error())
