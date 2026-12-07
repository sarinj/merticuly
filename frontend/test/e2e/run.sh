#!/bin/sh
set -eu

cd "$(dirname "$0")/../.."
project="meticuly-e2e-$(date +%s)-$$"
compose() {
  docker compose --env-file /dev/null -p "$project" \
    -f ../docker-compose.yml -f test/e2e/compose.yaml "$@"
}

trap 'compose down --volumes --rmi local' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
compose up --build --wait
./node_modules/.bin/playwright test "$@"
