#!/usr/bin/env bash
# Stop-хук оркестратора: не дає завершитися, поки в docs/progress.md, розділ
# «## Модулі в роботі», є модулі зі статусом, відмінним від done або blocked.
set -euo pipefail
cd "${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel)}"
file="docs/progress.md"
[ -f "$file" ] || exit 0

# Рядки таблиці лише з потрібного розділу (до наступного заголовка ##).
pending="$(awk '
  /^## /{ insec = ($0 ~ /^## Модулі в роботі/) ; next }
  insec && /^\|/ {
    n = split($0, c, "|");
    id = c[2]; st = c[4];
    gsub(/^[ \t]+|[ \t]+$/, "", id); gsub(/^[ \t]+|[ \t]+$/, "", st);
    if (id == "ID" || id ~ /^-+$/ || id == "") next;
    if (st != "done" && st != "blocked") print id " (" st ")";
  }' "$file")"

if [ -n "$pending" ]; then
  {
    echo "Не завершуй роботу: у docs/progress.md є незакриті модулі:"
    echo "$pending"
    echo "Доведи кожен до done (прийнятий reviewer, e2e-tester і design-reviewer) або постав blocked з причиною і питанням до власника."
  } >&2
  exit 2
fi
exit 0
