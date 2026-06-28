@echo off
setlocal

if defined PYTHON_EXE (
  if exist "%PYTHON_EXE%" (
    "%PYTHON_EXE%" %*
    exit /b %ERRORLEVEL%
  )
)

set "CODEX_PY=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe"
if exist "%CODEX_PY%" (
  "%CODEX_PY%" %*
  exit /b %ERRORLEVEL%
)

for /f "delims=" %%P in ('where python.exe 2^>nul') do (
  "%%P" %*
  exit /b %ERRORLEVEL%
)

for /f "delims=" %%P in ('where py.exe 2^>nul') do (
  "%%P" -3 %*
  exit /b %ERRORLEVEL%
)

echo Python executable not found. Set PYTHON_EXE to a Python 3 executable path.
exit /b 1
