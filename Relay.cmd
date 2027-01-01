@echo off
cd /d "%~dp0"
title Relay - Close to stop sharing
echo Keep this window open while sharing. Press Ctrl+C to stop.
node server.js --open
if errorlevel 1 pause
