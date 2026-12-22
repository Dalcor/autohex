#!/usr/bin/env bash
# PreToolUse: забороняє агентам читати .env-файли (секрети). .env.example — дозволено.
# Вхід — JSON хука на stdin. Вихід 2 = блокування, причина в stderr показується агенту.
set -euo pipefail
input="$(cat)"
tool="$(printf '%s' "$input" | jq -r '.tool_name // ""')"
payload="$(printf '%s' "$input" | jq -r '[.tool_input.file_path?, .tool_input.path?, .tool_input.pattern?, .tool_input.glob?, .tool_input.command?] | map(select(. != null)) | join(" ")')"

# Тіла heredoc (<<'EOF' … EOF) — це запис тексту у файл, а не читання: їх не аналізуємо.
payload="$(printf '%s' "$payload" | perl -0pe 's/<<-?\s*(["\x27]?)(\w+)\1[^\n]*\n.*?\n\2(?=\n|$)/<<HEREDOC/gs')"
# Повідомлення коміту (git commit -m "…") — теж текст, а не читання файлу.
payload="$(printf '%s' "$payload" | perl -0pe 's/(git\s+commit\b[^"\x27]*?-[a-zA-Z]*m\s+)"(?:[^"\\]|\\.)*"/$1"MSG"/gs; s/(git\s+commit\b[^"\x27]*?-[a-zA-Z]*m\s+)\x27[^\x27]*\x27/$1"MSG"/gs')"

# Прибираємо дозволені шаблони, потім шукаємо .env як окреме ім'я файлу.
cleaned="$(printf '%s' "$payload" | sed -E 's/\.env\.example//g')"
if printf '%s' "$cleaned" | grep -Eq '(^|[^A-Za-z0-9_])\.env($|[^A-Za-z0-9_]|\.[A-Za-z0-9_]+)'; then
  # Bash: дозволяємо лише безпечні операції, що не виводять вміст (cp .env.example .env, ls, test -f).
  if [ "$tool" = "Bash" ] && printf '%s' "$payload" | grep -Eq '^(cp [^ ]*\.env\.example [^ ]*\.env(\.local)?|ls( -[a-zA-Z]+)?( [^ ]+)*|test -f [^ ]+|\[ -f [^ ]+ \])$'; then
    exit 0
  fi
  echo "Заборонено: читання .env-файлів (секрети). Використовуй .env.example і docs/setup.md. Хук .claude/hooks/block-env-read.sh" >&2
  exit 2
fi
exit 0
