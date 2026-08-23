#!/usr/bin/env bash
# The gate. If this exits 0, the task is done. Nothing else counts.
# The agent is forbidden from editing this file (see CLAUDE.md).
set -euo pipefail

echo "==> typecheck"
npx tsc --noEmit

echo "==> lint"
npx next lint --max-warnings=0

echo "==> build"
npm run build

echo "==> visual + a11y tests"
npx playwright test

echo "==> ALL CHECKS PASSED"
