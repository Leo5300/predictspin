@echo off
rem PredictSpin - demonstracao por atalhos (DADOS SIMULADOS). Ver README.txt.
title PredictSpin - Demo
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0demo.ps1" -Estado atencao
if errorlevel 1 pause
