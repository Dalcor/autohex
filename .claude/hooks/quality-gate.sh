#!/usr/bin/env bash
# Stop / SubagentStop: перед завершенням — typecheck, lint і тести (npm run check).
# Результат кешується за станом дерева: якщо код не змінився з останньої успішної
# перевірки, повторно не запускаємо. Вихід 2 = агент не може завершитися.
set -uo pipefail
cd "${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel)}" || exit 0
[ -d node_modules ] || { echo "quality-gate: node_modules немає — спершу npm install" >&2; exit 2; }

# Ключ — дерево коду (apps, packages, scripts), а не HEAD: коміти лише в docs не скидають кеш.
state="$( { git rev-parse HEAD:apps HEAD:packages HEAD:scripts HEAD:package.json; git status --porcelain -- apps packages; git diff HEAD -- apps packages; } | shasum | cut -d' ' -f1)"
cache="$(git rev-parse --git-path autohex-quality-ok)"
if [ -f "$cache" ] && [ "$(cat "$cache")" = "$state" ]; then
  exit 0
fi

# Одночасні Stop/SubagentStop в одній теці ламали prisma generate (EEXIST): серіалізуємо.
lock="$(git rev-parse --git-path autohex-quality.lock)"
for _ in $(seq 1 600); do mkdir "$lock" 2>/dev/null && break; sleep 1; done
trap 'rmdir "$lock" 2>/dev/null' EXIT
if [ -f "$cache" ] && [ "$(cat "$cache")" = "$state" ]; then
  exit 0
fi

log="$(mktemp)"
if npm run check >"$log" 2>&1; then
  printf '%s' "$state" >"$cache"
  rm -f "$log"
  exit 0
fi
{
  echo "Не можна завершити: npm run check (typecheck + lint + тести) не пройшов. Останні рядки:"
  tail -n 40 "$log"
} >&2
rm -f "$log"
exit 2
