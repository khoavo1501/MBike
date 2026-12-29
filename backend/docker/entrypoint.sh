#!/bin/sh
set -e

cd /var/www/html

if [ ! -f vendor/autoload.php ]; then
  echo "[backend] Installing composer dependencies..."
  composer install --no-interaction --prefer-dist --no-progress
fi

if [ ! -f .env ]; then
  cp .env.example .env
fi

if ! grep -q '^APP_KEY=base64:' .env; then
  php artisan key:generate --ansi
fi

echo "[backend] Waiting for PostgreSQL..."
until php -r 'try { new PDO("pgsql:host=".getenv("DB_HOST").";port=".getenv("DB_PORT").";dbname=".getenv("DB_DATABASE"), getenv("DB_USERNAME"), getenv("DB_PASSWORD")); exit(0); } catch (Throwable $e) { exit(1); }' 2>/dev/null; do
  sleep 2
done

php artisan migrate --force
php artisan db:seed --class=InventorySeeder --force

php artisan storage:link --force

# Cache riêng cho server (đặt ở /tmp) để không đụng bootstrap/cache dùng khi chạy test.
export APP_CONFIG_CACHE=/tmp/mbike-config.php
export APP_ROUTES_CACHE=/tmp/mbike-routes.php
export APP_EVENTS_CACHE=/tmp/mbike-events.php
php artisan config:cache >/dev/null 2>&1 || true
php artisan route:cache >/dev/null 2>&1 || php artisan route:clear >/dev/null 2>&1 || true
php artisan event:cache >/dev/null 2>&1 || true

# Chạy trực tiếp PHP built-in server để cờ OPcache áp dụng cho chính process
# phục vụ request (artisan serve sinh process con không kế thừa các cờ -d).
# server.php lấy getcwd() làm public path nên phải đứng trong public/.
# validate_timestamps=0: sau khi sửa code PHP cần restart container.
# Log ghi vào file trong container (Docker log pipe trên Windows làm chậm request).
cd /var/www/html/public

exec php \
  -d opcache.enable_cli=1 \
  -d opcache.validate_timestamps=0 \
  -d opcache.memory_consumption=256 \
  -d opcache.max_accelerated_files=32531 \
  -d opcache.interned_strings_buffer=32 \
  -S 0.0.0.0:8000 \
  /var/www/html/vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php \
  > /tmp/mbike-server.log 2>&1
