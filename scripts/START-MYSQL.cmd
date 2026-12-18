@echo off
setlocal
cd /d "%~dp0.." || exit /b 1
if not exist "sketchsync.jar" (
 echo Run scripts\rebuild.cmd first to build SketchSync.
 pause
 exit /b 1
)
docker compose version >nul 2>&1
if errorlevel 1 (
 echo Install Docker Desktop with Compose, open Docker Desktop, then try again.
 pause
 exit /b 1
)
if not exist ".env" powershell.exe -NoProfile -Command "Set-Content -Path .env -Encoding ascii -Value ('SKETCHSYNC_DB_PASSWORD='+[guid]::NewGuid().ToString('N')+[guid]::NewGuid().ToString('N'))"
if not exist ".env" (
 echo Unable to write .env. Extract SketchSync into a writable directory.
 pause
 exit /b 1
)
docker compose up -d
if errorlevel 1 (
 echo Start Docker Desktop and verify that port 8080 is free.
 pause
 exit /b 1
)
echo Waiting for SketchSync to start...
powershell.exe -NoProfile -Command "$port=8080; if((Get-Content .env) -match '^APP_PORT=(\d+)$'){ $port=((Get-Content .env | Select-String '^APP_PORT=').Line -split '=')[1] }; $url='http://localhost:'+$port; for($i=0;$i -lt 60;$i++){try{Invoke-RestMethod ($url+'/api/session') -TimeoutSec 2 -ErrorAction Stop | Out-Null; Start-Process $url; exit 0}catch{Start-Sleep 2}}; exit 1"
if errorlevel 1 docker compose logs --tail 25 app
echo Use STOP-MYSQL.cmd to stop the containers and keep your boards.
pause
