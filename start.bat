@echo off
setlocal
pushd "%~dp0" || exit /b 1
where node.exe >nul 2>&1 || goto missing
where npm.cmd >nul 2>&1 || goto missing
node -e "for (const name of ['express','ws','qrcode','qrcode-terminal']) require.resolve(name)" >nul 2>&1
if errorlevel 1 (
  echo Instalando dependencias de Eden...
  call npm.cmd ci --omit=optional
  if errorlevel 1 goto failed
)
if /i "%~1"=="--check" (
  call npm.cmd run test:eden
) else (
  call npm.cmd run eden
)
if errorlevel 1 goto failed
popd
exit /b 0

:missing
echo Instala Node.js 24 con npm y vuelve a abrir este archivo.
:failed
popd
if not defined CI pause
exit /b 1
