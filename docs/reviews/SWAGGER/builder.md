# SWAGGER — звіт білдера

Гілка `module/swagger`. Документація API: OpenAPI 3.1 + Swagger UI. Рішення — D-700…D-708 у `docs/decisions.md`.

## Підхід

- Документ будує `apps/api/src/docs/openapi.ts` з Zod-схем `@autohex/contracts` через вбудований `z.toJSONSchema` (Zod 4):
  тіла й квері — `io: 'input'`, відповіді — `io: 'output'`. Вручну — лише шляхи, коди, описи українською й приклади (D-700).
- Swagger UI — власна сторінка на `/docs` зі статикою `swagger-ui-dist`, JSON — `/docs/openapi.json`; без inline-скриптів,
  CSP та інші заголовки безпеки лише для `/docs*` (D-701, D-704). Усі адреси відносні — та сама сторінка працює напряму
  з API і через rewrite сайту `/api/docs` (D-702).
- Увімкнено і в production, `API_DOCS=off` вимикає (D-703; `docs/setup.md`, `apps/api/.env.example`).

## Вимоги → де виконано

| Вимога                                                                                                    | Де                                                                                             |
| --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Усі маршрути: health, services, branches, slots, bookings (+ публічний токен, .ics), auth, admin/bookings | `apps/api/src/docs/openapi.ts`; тест звіряє документ з маршрутами Nest — `openapi.test.ts:211` |
| `/__test__/*` не документовано                                                                            | `openapi.test.ts:70`, `openapi.test.ts:211`                                                    |
| Схеми з контрактів; тіло POST /bookings = `createBookingSchema`                                           | `openapi.test.ts:92`, приклади проходять Zod — `openapi.test.ts:109`                           |
| Помилки — `ApiError`, лише 400/401/403/404/409/429, приклад відповідає статусу                            | `openapi.test.ts:114`, `openapi.test.ts:154`; живі 400 — `openapi.test.ts:170` (D-706, D-707)  |
| Cookie-сесія `ah_session` як securityScheme, `/admin/*` — 401/403                                         | `openapi.test.ts:114`                                                                          |
| Валідний OpenAPI 3.1                                                                                      | `openapi.test.ts:63` (`@seriousme/openapi-schema-validator`)                                   |
| `/docs`, `/docs/openapi.json`, статика, CSP; `/docs/index.html` (демо) — 404                              | `openapi.test.ts:224`                                                                          |
| `/docs` не ламає наявні маршрути й `/__test__`                                                            | `openapi.test.ts:257`                                                                          |
| `API_DOCS=off`                                                                                            | `openapi.test.ts:269`, `openapi.test.ts:279`                                                   |
| Через сайт `/api/docs` (WEB_PORT) зі статикою й заголовками безпеки                                       | вручну, D-708                                                                                  |

## Перевірка через сайт (D-708)

`next start -p 3109` + API на 4109: `/api/docs`, `/api/docs/openapi.json`, `init.js`, `swagger-ui-bundle.js`, `swagger-ui.css`,
favicon — 200 з CSP, `nosniff`, `no-referrer`, `X-Frame-Options: DENY`; `/api/docs/` → 308 на `/api/docs` (Next);
`/api/docs/index.html` → 404 ApiError. Chromium: 15 операцій, жодних помилок консолі чи порушень CSP; «Try it out» зі сторінки
сайту — `GET /services` 200, `POST /auth/login` (невірний пароль) 401; напряму з API той самий вхід — 403 (перевірка Origin, D-702).

## Числа

- `npm run check` — зелено: Vitest 29 + 146 (API, з них 12 у `docs/openapi.test.ts`) + 99 + 15.
- `npm run build` — зелено.
- `npm run e2e` (WEB_PORT=3109, API_PORT=4109, `autohex_swagger_test`) — 462 passed, 14 skipped, 0 failed (14.2 хв).
  Піксельні зміни `docs/screenshots/M*` після прогону відкочено.

## Свідомо не зроблено

- 500 `INTERNAL` не повторюється в кожній операції — один абзац в `info.description` (D-706).
- e2e-тест сторінки `/api/docs` не додано: це не UI сайту, rewrite і CSP перевірено вручну (D-708).
- `x-test-now` і `/__test__/*` не документовано — їх немає поза `NODE_ENV=test`.

## Як відкрити локально

```
npm run db:up
API_PORT=4109 WEB_PORT=3109 npm run dev
```

Swagger UI: http://localhost:3109/api/docs (через сайт, «Try it out» працює і для POST/PATCH з cookie сесії)
або http://localhost:4109/docs (напряму, змінювальні запити — 403). JSON: `…/docs/openapi.json`.
