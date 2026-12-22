/**
 * Помилка налаштувань (env), через яку API не стартує: main.ts пише її текст у лог як є і завершує процес.
 * Текст — для людини, що налаштовує сервер (docs/setup.md), без стеку.
 */
export class ConfigError extends Error {
  override readonly name: string = 'ConfigError';
}
