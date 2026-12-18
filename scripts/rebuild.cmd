@echo off
setlocal
cd /d "%~dp0.." || exit /b 1
cd frontend
call npm ci || exit /b 1
call npm test || exit /b 1
call npm run build || exit /b 1
cd ..\backend
call mvn clean package || exit /b 1
copy /Y target\sketchsync.jar ..\sketchsync.jar
