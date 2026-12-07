@echo off
rem PredictSpin - apaga o dado SIMULADO da API (nunca usuarios nem dado real). Ver README.txt.
title PredictSpin - Demo - ZERAR TUDO
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0zerar.ps1"
if errorlevel 1 pause
