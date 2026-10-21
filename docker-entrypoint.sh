#!/bin/sh
set -eu

db_path="${BOOTH_DB_PATH:-/data/booth.db}"
data_dir=$(dirname "$db_path")
mkdir -p "$data_dir"

if [ "$(id -u)" = "0" ]; then
  chown -R nextjs:nodejs "$data_dir" || true
  exec runuser -u nextjs -g nodejs -- "$@"
fi

exec "$@"
