# Деплой «Конструктор рациона под бюджет и белок» (Static PWA + GitHub Actions)

Приложение полностью автономно: расчёт рациона, список покупок, инвентарь («Есть дома»), свои блюда и чёрный список работают в браузере и хранятся в `localStorage`. Цены магазинов приходят из статического файла `frontend/public/prices.json`.

## 1. Деплой фронтенда (бесплатно)

### Вариант A: GitHub Pages
1. Создайте репозиторий на GitHub и запушьте проект в ветку `main`.
2. В репозитории откройте **Settings → Pages → Source** и выберите **GitHub Actions**.
3. Workflow `.github/workflows/deploy-pages.yml` автоматически соберёт `frontend/` и опубликует сайт.

### Вариант B: Vercel
1. Импортируйте репозиторий в Vercel.
2. В настройках проекта укажите **Root Directory**: `frontend`.
3. Build Command: `npm run build`, Output Directory: `dist`.

## 2. Автообновление цен (GitHub Actions)

Workflow `.github/workflows/update-prices.yml` запускается каждые 2 дня в `04:00 UTC` и вручную через вкладку **Actions → Update Store Prices**.

Опциональные секреты (**Settings → Secrets and variables → Actions**):
- `PROXY_URL` — прокси (например, `http://user:pass@host:port`), если облачные IP блокируются магазином.
- `STATE_MAGNIT_B64` и `STATE_MONETKA_B64` — cookies/город в Base64, полученные после локальной настройки сессии (`state_magnit.json` / `state_monetka.json`).

Закодировать файл сессии на Windows PowerShell в одну команду:
```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("backend\state_magnit.json")) | Set-Clipboard
```

## 3. Обновление цен с домашнего ПК в 1 клик

Если антибот блокирует облачный запуск GitHub Actions, запустите `scripts/sync_from_pc.bat`:
- скрипт выполнит `python scripts/update_prices.py --store all` с вашего домашнего IP;
- при ошибках или капче старые цены в `frontend/public/prices.json` сохраняются;
- обновлённый `prices.json` автоматически закоммитится и отправится в репозиторий.

## 4. Установка на iPhone (PWA)

1. Откройте опубликованный сайт в **Safari** на iPhone.
2. Нажмите кнопку **«Поделиться»** → **«На экран „Домой“»**.
3. Приложение работает в полноэкранном режиме и кэширует интерфейс + последний `prices.json` для использования в магазине без интернета.
4. Для переноса своих блюд, настроек и «Есть дома» между ПК и iPhone используйте кнопки **«Экспорт JSON» / «Импорт JSON»** в блоке параметров.
