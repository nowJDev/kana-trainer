@rem 가나 트레이너의 로컬 웹 개발 서버와 브라우저를 실행한다.
@echo off
setlocal
pushd "%~dp0" || exit /b 1
where.exe node.exe >nul 2>&1 || goto missing
where.exe npm.cmd >nul 2>&1 || goto missing
if exist "node_modules\.bin\vite.cmd" goto launch
call npm.cmd ci --include=dev
if errorlevel 1 goto failed

:launch
call npm.cmd run dev -- --open
if errorlevel 1 goto failed
popd
exit /b 0

:missing
echo Node.js and npm are required. See README.md.
:failed
popd
pause
exit /b 1
