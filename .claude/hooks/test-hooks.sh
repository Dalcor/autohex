#!/usr/bin/env bash
# Самоперевірка хука block-env-read.sh. Запуск: bash .claude/hooks/test-hooks.sh
set -uo pipefail
cd "$(dirname "$0")"
fail=0
check() {
  local expected="$1" json="$2"
  printf '%s' "$json" | ./block-env-read.sh >/dev/null 2>&1
  local got=$?
  if [ "$got" != "$expected" ]; then
    echo "FAIL (очікувано $expected, отримано $got): $json"
    fail=1
  fi
}
E='.env'
check 2 "{\"tool_name\":\"Read\",\"tool_input\":{\"file_path\":\"/x/apps/api/$E\"}}"
check 2 "{\"tool_name\":\"Read\",\"tool_input\":{\"file_path\":\"/x/apps/web/$E.local\"}}"
check 0 "{\"tool_name\":\"Read\",\"tool_input\":{\"file_path\":\"/x/apps/api/$E.example\"}}"
check 2 "{\"tool_name\":\"Bash\",\"tool_input\":{\"command\":\"cat apps/api/$E\"}}"
check 2 "{\"tool_name\":\"Bash\",\"tool_input\":{\"command\":\"grep SECRET $E\"}}"
check 2 "{\"tool_name\":\"Grep\",\"tool_input\":{\"pattern\":\"KEY\",\"path\":\"apps/api/$E\"}}"
check 0 "{\"tool_name\":\"Bash\",\"tool_input\":{\"command\":\"cp apps/api/$E.example apps/api/$E\"}}"
check 0 "{\"tool_name\":\"Bash\",\"tool_input\":{\"command\":\"cat > a.md <<'EOF'\\nRead(./$E) згадка в тексті\\nEOF\\necho ok\"}}"
check 2 "{\"tool_name\":\"Bash\",\"tool_input\":{\"command\":\"cat > a.md <<EOF\\nx\\nEOF\\ncat $E\"}}"
check 0 "{\"tool_name\":\"Bash\",\"tool_input\":{\"command\":\"git add -A && git commit -qm \\\"docs: локальний $E у .gitignore\\\"\"}}"
check 2 "{\"tool_name\":\"Bash\",\"tool_input\":{\"command\":\"git commit -qm \\\"x\\\" && cat $E\"}}"
check 0 "{\"tool_name\":\"Read\",\"tool_input\":{\"file_path\":\"/x/src/environment.ts\"}}"
check 0 "{\"tool_name\":\"Bash\",\"tool_input\":{\"command\":\"npm run check\"}}"
[ "$fail" = 0 ] && echo "block-env-read: усі перевірки пройдено"
exit "$fail"
