@echo off
setlocal
cd /d "%~dp0.." || exit /b 1
if not exist "sketchsync.jar" (
 echo Run scripts\rebuild.cmd first to build SketchSync.
 pause
 exit /b 1
)
where java >nul 2>&1
if errorlevel 1 (
 echo Install Java 21, then run this launcher again.
 pause
 exit /b 1
)
set "DB_URL=jdbc:h2:file:./data/sketchsync;MODE=MySQL;DATABASE_TO_LOWER=TRUE"
set "DB_USER=sa"
set "DB_PASSWORD="
set "BIND_ADDRESS=127.0.0.1"
set "PORT=8080"
echo After the startup message, open http://localhost:8080
echo Leave this window open. Stop the app with Ctrl+C.
java -jar sketchsync.jar
pause
