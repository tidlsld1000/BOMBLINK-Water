@echo off
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Node.js 20 or later is required. Use Start_BOMBLINK.vbs to search common locations.
  pause
  exit /b 1
)
node desktop\manager.mjs start --open
if errorlevel 1 (
  echo Check the logs in %%LOCALAPPDATA%%\BOMBLINK\multiplayer
  pause
  exit /b 1
)
