@echo off
setlocal
cd /d "%~dp0"
echo Building DoodleCoach debug APK...
call gradlew.bat assembleDebug
if errorlevel 1 (
  echo.
  echo BUILD FAILED. Open this folder in Android Studio and review the Gradle error.
  pause
  exit /b 1
)
echo.
echo APK created at:
echo %CD%\app\build\outputs\apk\debug\app-debug.apk
pause
