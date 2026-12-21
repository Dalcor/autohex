import { ConfigError } from './common/config-error';

/**
 * Текст у лог, коли API не стартував. Помилку налаштувань (ConfigError: пошта D-607, WEB_ORIGIN D-658) показуємо як є —
 * її пише людина для людини (AC-M6-04); решту — з назвою, щоб було видно причину.
 */
export function startupErrorMessage(e: unknown): string {
  if (e instanceof ConfigError) return `API не запущено: ${e.message}`;
  if (e instanceof Error) return `API не запущено: ${e.name}: ${e.message}`;
  return `API не запущено: ${String(e)}`;
}
