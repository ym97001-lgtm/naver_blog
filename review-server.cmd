@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Gongttuni contents server
node scripts\review\server.mjs
pause
