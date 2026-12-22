@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
title KEDU - Codex Bridge
pushd "%~dp0" || exit /b 1
set "result=1"
if not exist "manage.py" goto missing
if /i "%~nx1"=="KEDU.exe" goto dropped
if exist "..\KEDU.exe" if exist "..\runtime\python.exe" goto bundled
echo.
echo 请选择你平时打开的 KEDU.exe。请先把 Windows 免安装版全部解压。
set "PSModulePath=%SystemRoot%\System32\WindowsPowerShell\v1.0\Modules"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -STA -Command ^
 "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Windows.Forms; $f=New-Object System.Windows.Forms.OpenFileDialog; $f.Title='选择刻度工作台 KEDU.exe'; $f.Filter='KEDU.exe|KEDU.exe'; $f.RestoreDirectory=$true; if($f.ShowDialog() -ne 'OK'){exit 0};" ^
 "if([IO.Path]::GetFileName($f.FileName) -ne 'KEDU.exe'){throw 'Please select KEDU.exe.'}; $dir=[IO.Path]::GetDirectoryName($f.FileName); $py=Join-Path $dir 'runtime\python.exe'; if(!(Test-Path -LiteralPath $py -PathType Leaf)){throw 'Please extract the complete Windows ZIP.'};" ^
 "& $py -I -B -X utf8 '.\manage.py' --app $dir; exit $LASTEXITCODE"
set "result=%errorlevel%"
goto end
:bundled
"..\runtime\python.exe" -I -B -X utf8 "manage.py"
set "result=%errorlevel%"
goto end
:dropped
if not exist "%~f1" goto missing
if not exist "%~dp1runtime\python.exe" goto missing
"%~dp1runtime\python.exe" -I -B -X utf8 "manage.py" --app "%~dp1."
set "result=%errorlevel%"
goto end
:missing
echo 请先完整解压刻度和插件两个 ZIP，再把 KEDU.exe 拖到 Bridge.cmd 上。
:end
popd
echo.
pause
exit /b %result%
