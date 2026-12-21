---
name: code-rules
description: Правила коду AutoHex — структура монорепо, TypeScript strict, контракти Zod, NestJS/Prisma, TanStack Query/Zustand/RHF, тести з ID критеріїв, коміти, секрети, git. Використовуй перед написанням або рев’ю будь-якого коду.
---

# Правила коду AutoHex

## Структура

- `packages/contracts` — Zod-схеми запитів/відповідей і їхні типи. Одна схема — і для форми (RHF + `zodResolver`), і для API (`ZodValidationPipe`).
  Тексти помилок валідації — українською, тут же.
- `apps/api/src/<модуль>/` — `*.module.ts`, `*.controller.ts`, `*.service.ts`, `*.test.ts`. Prisma — лише через `PrismaService`.
- `apps/web/src/app/` — маршрути; `src/components/ui` — дизайн-система; `src/components/<модуль>/` — компоненти модуля;
  `src/lib/` — утиліти (`format.ts`, `cn.ts`, `api.ts`).

## TypeScript

- `strict` + `noUncheckedIndexedAccess`. Без `any`, `as unknown as`, `@ts-ignore`; `eslint-disable` — лише з коментарем «чому».
- Типи з Zod (`z.infer`) і з Prisma — не дублювати вручну.

## API (NestJS + Prisma)

- Валідація кожного тіла/квері — Zod-схема з contracts. Помилки — `ApiError` (`code`, людський `message` українською, `fields`).
- Бізнес-правила (місткість слоту, переходи статусів) — у сервісі, в транзакції, де є гонки.
- Дати — `timestamptz`, логіка часу — в `Europe/Kyiv`; «зараз» береться з `Clock`-сервісу (щоб тести могли його фіксувати).
- Зовнішні сервіси — лише через інтерфейс-адаптер (`MailSender`, `SmsSender`, `GoogleOAuthClient`), mock/real через env.

## Web (Next.js)

- Серверні компоненти за замовчуванням; `'use client'` — лише для інтерактиву.
- Дані з API: на сервері — `fetch` до `API_URL`; у клієнті — TanStack Query через `apiFetch` (`/api/*`, той самий origin).
- Локальний стан багатокрокових сценаріїв — Zustand (`persist` у `sessionStorage`, де треба пережити перезавантаження).
- Форми — React Hook Form + `zodResolver(схема з contracts)`; після невдалого submit фокус на першому полі з помилкою.

## Тести

- Кожен AC модуля має тест; назва починається з ID: `it('AC-M3-05 …')`, `test('F-02 …')`.
- Юніт — Vitest поруч з кодом (`*.test.ts(x)`); e2e — Playwright у `apps/web/e2e/flows/`.
- Тести не залежать від реального часу і мережі: фіксуй «зараз», зовнішні сервіси — mock.

## Git і безпека

- Невеликий коміт на кожну завершену дію: `<тип>(<модуль>): що` + тіло «Навіщо: …». Типи: feat, fix, test, docs, chore, refactor.
- Жодних секретів у коді, тестах, фікстурах, логах. Нові змінні — у `.env.example` (порожні або локальні значення) і `docs/setup.md`.
- Env-файли із секретами не читаємо (хук). Пуш у `master`/`main` і force-push заборонені.
- Перед завершенням — `npm run check` (хук Stop/SubagentStop все одно не відпустить з червоним).
- Рішення, ухвалені без власника, — у `docs/decisions.md` з причиною.
