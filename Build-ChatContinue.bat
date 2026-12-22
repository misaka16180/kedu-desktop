@echo off
setlocal EnableExtensions DisableDelayedExpansion
title ChatContinue - Build Windows x64
chcp 65001 >nul
pushd "%~dp0" || exit /b 1
set "PATH=%SystemRoot%\System32;%SystemRoot%;%SystemRoot%\System32\WindowsPowerShell\v1.0"
set "PSModulePath=%SystemRoot%\System32\WindowsPowerShell\v1.0\Modules"
set "CHATCONTINUE_TEST="
if /i "%~1"=="--test" set "CHATCONTINUE_TEST=1"
echo.
echo   ChatContinue    /    Windows x64
echo   [1/6] Preparing a verified, private Python runtime...
echo.
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -NonInteractive -Command ^
 "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; $root=(Get-Location).Path; $tools=Join-Path $root 'tools\one_click.py'; if(!(Test-Path -LiteralPath $tools)){throw 'Extract the entire source ZIP first.'};" ^
 "$tmp=[IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\'); $dir=Join-Path $tmp ('kedu-build-'+[Guid]::NewGuid().ToString('N')); [void][IO.Directory]::CreateDirectory($dir); $code=1; try {" ^
 "$name='python-3.14.11-embed-amd64.zip'; $zip=Join-Path $dir $name; $cache=Join-Path $root ('.build\'+$name); if(Test-Path -LiteralPath $cache){Copy-Item -LiteralPath $cache -Destination $zip}else{" ^
 "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -UseBasicParsing -Uri ('https://www.python.org/ftp/python/3.14.11/'+$name) -OutFile $zip -TimeoutSec 150};" ^
 "if((Get-FileHash -Algorithm SHA256 -LiteralPath $zip).Hash -ne '52b9775fe08eb7344068fb2ea161482cd78fdccbbe921603271cd60aaaec5964'){throw 'Python archive checksum mismatch. Stopped.'};" ^
 "Add-Type -AssemblyName System.IO.Compression.FileSystem; $py=Join-Path $dir 'python'; [IO.Compression.ZipFile]::ExtractToDirectory($zip,$py); [Environment]::CurrentDirectory=$root; & (Join-Path $py 'python.exe') -I -B -X utf8 $tools $zip; $code=$LASTEXITCODE" ^
 "} finally { $d=Get-Item -LiteralPath $dir; if($d.Parent.FullName -eq $tmp -and $d.Name -match '^kedu-build-[0-9a-f]{32}$' -and !($d.Attributes -band [IO.FileAttributes]::ReparsePoint)){Remove-Item -LiteralPath $d.FullName -Recurse -Force -ErrorAction SilentlyContinue} }; exit $code"
set "result=%errorlevel%"
if not "%result%"=="0" echo Build stopped. See docs/windows.md for help. No system changes are required.
popd
if not defined CHATCONTINUE_TEST pause
exit /b %result%
