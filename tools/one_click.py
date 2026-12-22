"""One-click build with private tools and a fresh, allowlisted working copy."""
import hashlib
import os
import shutil
import subprocess
import sys
import tempfile
import time
from http.client import IncompleteRead
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/"tools"))
import check_source as gate
import portable
import build_desktop

NODE = "node-v24.19.0-win-x64"
DIGEST = "57f71ab3652e797d84acddc79c81cc9ff1c6ddb2a1974cdb83f00fee9bff4c73"
SIZE = 37304352


def download_progress(stream):
    data = bytearray()
    start = last = time.monotonic()
    next_report = 0
    while len(data) <= SIZE:
        chunk = stream.read1(min(128 * 1024, SIZE + 1 - len(data)))
        if not chunk:
            break
        data.extend(chunk)
        now = time.monotonic()
        if len(data) > SIZE:
            raise ValueError("Node.js 文件大小异常，未解压。请核对下载来源。")
        if now - start > 600:
            raise RuntimeError("下载超过 10 分钟。请检查能否访问 nodejs.org，或按说明提供本地缓存。")
        if now - last >= 5 or len(data) >= next_report or len(data) == SIZE:
            print(f"        {len(data)/SIZE:5.1%}   {len(data)/1e6:.1f} / {SIZE/1e6:.1f} MB", flush=True)
            last = now
            next_report = len(data) + SIZE // 10
    return data


def prepare_node(folder):
    name = NODE + ".zip"
    cached = ROOT/".build"/name
    blob = None
    if cached.exists():
        print("        正在核验本地 Node.js 压缩包。", flush=True)
        with cached.open("rb") as f:
            blob = f.read(SIZE+1)
    else:
        for attempt in range(2):
            print(f"        正在从 nodejs.org 下载 Node.js（{SIZE/1e6:.1f} MB），第 {attempt+1} 次尝试。", flush=True)
            try:
                with urlopen("https://nodejs.org/dist/v24.19.0/"+name, timeout=30) as f:
                    blob = download_progress(f)
                if len(blob) == SIZE:
                    break
            except (OSError, IncompleteRead):
                pass
            if attempt:
                raise RuntimeError("Node.js 下载未完成。请检查网络后重试，或按 docs/windows.md 的步骤使用本地缓存。")
            print("        下载中断，正在重试…", flush=True)
    if not blob or len(blob) != SIZE or hashlib.sha256(blob).hexdigest() != DIGEST:
        raise ValueError("Node.js 文件校验失败，请检查网络或本地缓存。")
    print("        Node.js 校验通过，正在解压。", flush=True)
    archive = folder/name
    archive.write_bytes(blob)
    with ZipFile(archive) as z:
        z.extractall(folder)
    return folder/NODE


def copy_project(project, pyzip):
    names = (ROOT/gate.LIST).read_text("utf8").splitlines()
    gate.require(names == sorted(set(names)), "源码清单重复或顺序异常。")
    for name in names:
        gate.require(gate.permitted(name), "源码清单中有无效路径。")
        src = ROOT/name
        gate.require(src.resolve().is_relative_to(ROOT) and not gate.link(src), "源码含有重定向。")
        dest = project/name
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, dest)
    cache = project/".build"
    cache.mkdir()
    (cache/portable.NAME).write_bytes(portable.verify_runtime(pyzip.read_bytes()))
    sdk = ROOT/".build"/build_desktop.PACKAGE
    if sdk.is_file():
        (cache/sdk.name).write_bytes(build_desktop.checked(sdk.read_bytes()))


def main():
    if not (Path(os.environ["SystemRoot"])/"Microsoft.NET/Framework64/v4.0.30319/csc.exe").is_file():
        raise RuntimeError("需要 Windows x64 自带的 .NET Framework 4.x 编译器。")
    folder = ROOT/"构建结果"
    folder.mkdir(exist_ok=True)
    gate.require(not gate.link(folder) and folder.resolve().parent == ROOT, "构建结果目录异常。")
    print("  [2/6] 检查源码，准备 Node.js 24。首次构建需要联网。", flush=True)
    with tempfile.TemporaryDirectory(prefix="kedu-work-", ignore_cleanup_errors=True) as tmp:
        temp = Path(tmp)
        project = temp/"source"
        copy_project(project, Path(sys.argv[1]))
        node = prepare_node(temp)
        env = {k:v for k,v in os.environ.items() if not k.upper().startswith(
            ("NPM_", "NODE_", "GH_", "GITHUB_", "PYTHON", "CODEX_", "OPENAI_", "PLAYWRIGHT_"))}
        env.update(PATH=os.pathsep.join([str(node),str(Path(sys.executable).parent),os.environ["PATH"]]),
                   npm_config_userconfig=os.devnull, npm_config_cache=str(temp/"cache"),
                   npm_config_update_notifier="false")
        def run(*args, limit=420):
            subprocess.run(args, cwd=project, check=True, env=env, timeout=limit)

        run(sys.executable, "-I", "-B", "-X", "utf8", "tools/check_source.py")
        npm = [node/"node.exe", node/"node_modules/npm/bin/npm-cli.js"]
        print("  [3/6] 按锁定版本安装前端依赖。", flush=True)
        run(*npm,"ci","--ignore-scripts","--no-audit","--no-fund","--registry=https://registry.npmjs.org")
        print("  [4/6] 编译桌面工作台，生成图标。请保留系统自带的 Edge。", flush=True)
        run(*npm,"run","build")
        print("  [5/6] 打包并在空配置下自检。", flush=True)
        arc = temp/"ChatContinue-Windows-x64.zip"
        run(sys.executable,"-I","-B","-X","utf8","tools/portable.py",arc)
        out = Path(tempfile.mkdtemp(prefix="ChatContinue-", dir=folder))
        with ZipFile(arc) as z:
            z.extractall(out)
        shutil.copyfile(arc,out/arc.name)
        exe = out/"ChatContinue"/"ChatContinue.exe"
        print("  [6/6] 构建完成。请打开 ChatContinue 文件夹，双击 ChatContinue.exe。", flush=True)
        print("        保留整个文件夹，或带走本次生成的 ZIP。", flush=True)
        if not os.environ.get("CHATCONTINUE_TEST"):
            print("        "+str(exe), flush=True)
            try:
                os.startfile(out)
            except OSError:
                print("        也可以从源码目录打开「构建结果」。")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, RuntimeError, subprocess.SubprocessError) as exc:
        print("\n构建未完成。请检查网络、磁盘空间和上方提示。", flush=True)
        print(str(exc)[:400], flush=True)
        sys.exit(1)
