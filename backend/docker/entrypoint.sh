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

exec php \
  -d opcache.enable_cli=1 \
  -d opcache.validate_timestamps=1 \
  -d opcache.revalidate_freq=0 \
  artisan serve --host=0.0.0.0 --port=8000
