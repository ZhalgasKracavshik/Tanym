#!/usr/bin/env bash
# Ежедневный шифрованный бэкап базы Supabase в изолированное S3-хранилище.
#
# Что делает: pg_dump (схема + данные, custom-формат) → gzip → шифрование
# age открытым ключом → загрузка в S3-совместимый бакет (AWS S3, Cloudflare
# R2, Backblaze B2). Закрытый ключ age хранится ОФЛАЙН у владельца проекта:
# даже утечка бакета и CI-секретов не раскрывает данные учеников.
#
# Переменные окружения (в GitHub Actions — Settings → Secrets):
#   SUPABASE_DB_URL        строка подключения (Supabase → Connect → Session pooler),
#                          лучше от отдельной роли только на чтение
#   BACKUP_AGE_RECIPIENT   открытый ключ age (age1…), закрытый — не в CI
#   BACKUP_S3_BUCKET       имя бакета (без версии сайта и без публичного доступа)
#   BACKUP_S3_ENDPOINT     для R2/B2: https://<account>.r2.cloudflarestorage.com; для AWS пусто
#   AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY / AWS_DEFAULT_REGION
#                          ключ с правом ТОЛЬКО PutObject в этот бакет
#
# Восстановление (на своей машине):
#   aws s3 cp s3://$BUCKET/tanym/<файл>.dump.gz.age .
#   age -d -i ~/tanym-backup.key <файл>.dump.gz.age | gunzip > tanym.dump
#   pg_restore --no-owner --dbname "$TARGET_DB_URL" tanym.dump
#
# Хранение: настройте lifecycle-правило бакета (например, 30 дней) и
# Object Lock / versioning — тогда бэкап не удалить даже с ключом CI.

set -euo pipefail

: "${SUPABASE_DB_URL:?SUPABASE_DB_URL не задан}"
: "${BACKUP_AGE_RECIPIENT:?BACKUP_AGE_RECIPIENT не задан}"
: "${BACKUP_S3_BUCKET:?BACKUP_S3_BUCKET не задан}"

stamp="$(date -u +%Y-%m-%dT%H%M%SZ)"
workdir="$(mktemp -d)"
trap 'rm -rf "$workdir"' EXIT
file="$workdir/tanym-$stamp.dump.gz.age"

# Схемы приложения и пользователей Auth; служебные схемы Supabase не нужны.
pg_dump "$SUPABASE_DB_URL" \
  --format=custom --no-owner --no-privileges \
  --schema=public --schema=auth --schema=storage \
  | gzip -9 \
  | age --encrypt --recipient "$BACKUP_AGE_RECIPIENT" --output "$file"

size=$(stat -c %s "$file")
if [ "$size" -lt 1024 ]; then
  echo "Бэкап подозрительно маленький ($size байт) — прерываю" >&2
  exit 1
fi

endpoint_args=()
if [ -n "${BACKUP_S3_ENDPOINT:-}" ]; then
  endpoint_args=(--endpoint-url "$BACKUP_S3_ENDPOINT")
fi

aws s3 cp "$file" "s3://$BACKUP_S3_BUCKET/tanym/$(basename "$file")" "${endpoint_args[@]}" --only-show-errors
echo "Бэкап загружен: tanym/$(basename "$file") ($size байт)"
