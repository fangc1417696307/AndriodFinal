@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ==========================================
echo   Mogu 蘑菇图鉴 - 启动后端与管理端
echo ==========================================

if not exist "server\node_modules" (
  echo [1/3] 安装后端依赖...
  pushd server
  call npm install --no-audit --no-fund
  popd
)

if not exist "admin\dist\index.html" (
  echo [2/3] 安装并构建管理端...
  pushd admin
  if not exist "node_modules" call npm install --no-audit --no-fund
  call npm run build
  popd
)

echo [3/3] 启动服务...
echo 启动后浏览器打开 http://localhost:3000
echo 管理员账号 admin / admin123
echo.
pushd server
node src\index.js
popd

pause
