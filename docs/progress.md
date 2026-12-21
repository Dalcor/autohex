# AutoHex — прогрес

Stop-хук `.claude/hooks/stop-guard.sh` читає **лише** таблицю в розділі «## Модулі в роботі

Крок 2 (автономна збірка v1) почато 2026-12-21. Процес ночі — D-029, D-030.

| ID  | Модуль                     | Статус      | reviewer                 | e2e                      | design                   | Примітка                                                                      |
| --- | -------------------------- | ----------- | ------------------------ | ------------------------ | ------------------------ | ----------------------------------------------------------------------------- |
| M0  | Платформа і дизайн-система | done        | прийнято 2026-12-21 (r2) | прийнято 2026-12-21 (r2) | прийнято 2026-12-21 (r2) | хвиля 1; злито в autohex-step1; докази docs/reviews/M0/, docs/screenshots/M0/ |
| M1  | Послуги і ціни             | in-progress | зауваження r1            |                          | зауваження r1            | хвиля 2; ../autohex-m1; docs/reviews/M1/builder.md                            |
| M2  | Філії                      | in-progress | прийнято 2026-12-21 (r1) |                          | зауваження r1            | хвиля 2; ../autohex-m2; docs/reviews/M2/builder.md                            |
| M4  | Вхід адміністратора        | review      |                          |                          |                          | хвиля 2; ../autohex-m4; docs/reviews/M4/builder.md                            |
| M3  | Онлайн-запис               | todo        |                          |                          |                          | хвиля 3, після M1, M2                                                         |
| M5  | Адмінка: заявки            | todo        |                          |                          |                          | хвиля 4, після M3, M4                                                         |
| M6  | Сповіщення                 | todo        |                          |                          |                          | хвиля 4, після M3                                                             |

## Журнал кіл

Формат: `<дата> <модуль> коло N: builder → reviewer / design-reviewer / e2e-tester — результат; докази`.

- 2026-12-21 M0 коло 1: builder здав (check 56 юніт-тестів, build, e2e 54 passed / 2 skipped) → reviewer і design-reviewer працюють.
- 2026-12-21 M0 коло 1: reviewer — НЕ ПРИЙНЯТО (2 важливі, 8 дрібних; docs/reviews/M0/reviewer-r1.md), design-reviewer — НЕ ПРИЙНЯТО (2 важливі, 10 дрібних; docs/reviews/M0/design-r1.md) → назад білдеру, коло 2.
- 2026-12-21 M0 коло 2: builder виправив (check 61 юніт-тест, build, e2e 54/2 skipped; D-041) → нові reviewer і design-reviewer.
- 2026-12-21 M0 коло 2: reviewer — ПРИЙНЯТО (5 дрібних; reviewer-r2.md), design-reviewer — ПРИЙНЯТО (3 дрібні; design-r2.md) → білдер закриває дрібниці, далі e2e-tester.
- 2026-12-21 M0 коло 2: e2e-tester — НЕ ПРИЙНЯТО (76 passed / 2 failed / 4 skipped): offline — нескінченний скелетон замість «Немає з’єднання…» (TanStack Query networkMode); docs/reviews/M0/e2e-r1.md → білдер, коло 3.
- 2026-12-21 M0 коло 3: білдер — offline через networkMode always (D-042) → e2e-tester ПРИЙНЯТО (80 passed / 0 failed / 6 skipped; e2e-r2.md). Reviewer і design-reviewer кола 2 чинні: правка кола 3 — лише конфіг QueryClient і демо Select. M0 done, злито.
- 2026-12-21 Хвиля 2: білдери M1 (../autohex-m1, 3101/4101), M2 (../autohex-m2, 3102/4102), M4 (../autohex-m4, 3104/4104) працюють паралельно; рішення в діапазонах D-100/D-200/D-400.
- 2026-12-21 M2 коло 1: builder здав (check 83 юніт-тести, build, e2e 108/0/6; D-200…D-207; AC-M0-11 підключено, AC-M0-09 → M3) → reviewer і design-reviewer.
- 2026-12-21 M1 коло 1: builder здав (check 80 юніт-тестів, build, e2e 115/0/7; D-100…D-106) → reviewer і design-reviewer.
- 2026-12-21 M2 коло 1: reviewer — ПРИЙНЯТО (9 дрібних), design-reviewer — НЕ ПРИЙНЯТО (1 блокер: помилка в підвалі на desktop, 4 важливі; design-r1.md) → білдер, коло 2.
- 2026-12-21 M4 коло 1: builder здав (check 97 юніт-тестів, build, e2e 104/0/8; D-400…D-410) → reviewer і design-reviewer.
- 2026-12-21 M1 коло 1: reviewer — НЕ ПРИЙНЯТО (1 важливе: спільна тестова база autohex_services_test між worktree), design-reviewer — НЕ ПРИЙНЯТО (1 важливе: опис послуги на 360 px) → білдер, коло 2. D-105 (ціни лише в браузері) лишаю на v1, виношу власнику в ранковий звіт.

## Затверджені модулі (Stop-хук їх не враховує, поки вони не в «Модулі в роботі»)

M0 Платформа · M1 Послуги і ціни · M2 Філії · M3 Онлайн-запис · M4 Вхід адміністратора · M5 Адмінка: заявки ·
M6 Сповіщення — v1. M7 Карта · M8 Статистика · M9 Керування каталогом — 1.1. M10 Кабінет і Google · M11 SMS — 1.2.
M12 Калькулятор · M13 Запчастини — 2.0.
