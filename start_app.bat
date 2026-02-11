@echo off
echo Starting YouTube Downloader...

:: Add local installs to PATH (adjust if needed based on your machine, these are what we found)
set "PATH=%LOCALAPPDATA%\Programs\Python\Python311;%LOCALAPPDATA%\Programs\Python\Python311\Scripts;%PATH%"
set "PATH=%LOCALAPPDATA%\Microsoft\WinGet\Packages\OpenJS.NodeJS_Microsoft.Winget.Source_8wekyb3d8bbwe\node-v25.6.0-win-x64;%PATH%"
set "PATH=%LOCALAPPDATA%\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-8.0.1-full_build\bin;%PATH%

:: Start Backend
start "YouTube API" cmd /k "cd backend && uvicorn main:app --reload"

:: Start Frontend
start "YouTube UI" cmd /k "cd frontend && npm run dev"

echo App started! Open http://localhost:5173 in your browser.
pause
