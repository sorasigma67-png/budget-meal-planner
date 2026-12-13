@echo off
chcp 65001 >nul
cd /d "%~dp0\.."

echo === Обновление цен (Магнит и Монетка) с домашнего ПК ===
python scripts\update_prices.py --store all
if errorlevel 1 (
  echo Ошибка запуска update_prices.py
  pause
  exit /b 1
)

git diff --quiet frontend\public\prices.json
if %errorlevel%==0 (
  echo Изменений в frontend\public\prices.json нет.
  pause
  exit /b 0
)

git add frontend\public\prices.json
git commit -m "chore: update store prices from PC"
git push
echo Готово! Сайт скоро обновится.
pause
