@echo off
rem Serverni qora oynasiz, doimiy ishlaydigan qiladi (Windows vazifasi). Batafsil: O'qing.txt
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server\doimiy.ps1" -Amal yoq
if errorlevel 1 pause
