#!/usr/bin/env bash
set -euo pipefail

backup_dir="${TOKOMU_BACKUP_DIR:-/home/Jaki/db-backups}"
timestamp="$(date +%Y%m%d_%H%M%S)"
target="${backup_dir}/kasir-backup-${timestamp}.sql"

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "DATABASE_URL belum tersedia. Jalankan dari environment service atau export DATABASE_URL dulu." >&2
  exit 1
fi

mkdir -p "$backup_dir"
umask 077
pg_dump "$DATABASE_URL" > "$target"

echo "Backup database selesai: $target"
