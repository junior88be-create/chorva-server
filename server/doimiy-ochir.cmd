@echo off
rem Yashirin (doimiy) ishlashni bekor qiladi: server yana qora oynada ochiladi. Batafsil: O'qing.txt
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server\doimiy.ps1" -Amal ochir
if errorlevel 1 pause
