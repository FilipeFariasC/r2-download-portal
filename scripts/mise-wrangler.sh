#!/usr/bin/env bash
set -euo pipefail

command="${1:-}"
shift || true

case "$command" in
  dev)
    wrangler_args=(dev)
    ;;
  dev:remote)
    wrangler_args=(dev --remote)
    ;;
  deploy)
    wrangler_args=(deploy)
    ;;
  *)
    echo "error: unknown wrangler command: ${command}" >&2
    exit 1
    ;;
esac

config=""
args=("$@")

for ((i = 0; i < ${#args[@]}; i++)); do
  arg="${args[$i]}"

  case "$arg" in
    -c | --config)
      next=$((i + 1))
      if ((next >= ${#args[@]})); then
        echo "error: $arg requires a configuration file" >&2
        exit 1
      fi
      config="${args[$next]}"
      ;;
    -c=* | --config=*)
      config="${arg#*=}"
      ;;
  esac
done

if [[ -z "$config" ]]; then
  echo "error: missing required -c/--config <file>" >&2
  exit 1
fi

exec pnpm exec wrangler "${wrangler_args[@]}" "$@"
