import type { Metadata } from 'next';
import { Phone } from 'lucide-react';
import type { ReactNode } from 'react';
import { SiteFooter } from '@/components/site/site-footer';
import { SiteHeader } from '@/components/site/site-header';
import type { BranchList } from '@autohex/contracts';
import Link from 'next/link';
import { connection } from 'next/server';
import { serverApiFetch } from '@/lib/api-server';
import { branchDistrict } from '@/lib/branches';
import { contactPhone } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Політика конфіденційності',
  description:
    'Які дані AutoHex збирає під час запису на ремонт, навіщо, скільки зберігає і як їх видалити.',
};

/**
 * Перелік філій з API (GET /branches), а не з коду: коли власник змінить адреси в БД, політика їх підхопить.
 * API недоступний — посилання на сторінку філій замість переліку, сторінка все одно відкривається.
 */
async function BranchesText() {
  // Рендер на запит (як / і /branches): під час збірки API немає, а перелік має бути актуальним.
  await connection();
  let list: BranchList = [];
  try {
    list = await serverApiFetch<BranchList>('/branches', { signal: AbortSignal.timeout(4_000) });
  } catch {
    // Текст нижче — запасний варіант; збій уже записав serverApiFetch.
  }
  if (list.length) {
    return <>філії {list.map((b) => `${branchDistrict(b.name)} (${b.address})`).join(', ')}</>;
  }
  return (
    <>
      філії, адреси яких —{' '}
      <Link href="/branches" className="underline underline-offset-4">
        на сторінці «Філії»
      </Link>
    </>
  );
}

const sections: { id: string; title: string; body: ReactNode }[] = [
  {
    id: 'who',
    title: 'Хто обробляє дані',
    body: (
      <>
        <p>
          Мережа автосервісів AutoHex у Києві: <BranchesText />. Дані, які ви лишаєте під час
          запису, бачать адміністратори й майстри філії, яку ви обрали.
        </p>
      </>
    ),
  },
  {
    id: 'what',
    title: 'Які дані ми збираємо',
    body: (
      <>
        <p>Під час запису на ремонт:</p>
        <ul className="list-disc pl-6">
          <li>ім’я і номер телефону;</li>
          <li>email, якщо ви його вказали;</li>
          <li>марку, модель, рік випуску і держномер авто (рік і номер необов’язкові);</li>
          <li>коментар про несправність;</li>
          <li>філію, дату й час візиту, обрані послуги;</li>
          <li>час, коли ви дали згоду на обробку даних.</li>
        </ul>
        <p>
          IP-адресу сервер тримає в пам’яті до однієї години, щоб обмежити кількість записів з
          однієї адреси й відсіяти спам. У базу даних IP-адреса не потрапляє.
        </p>
      </>
    ),
  },
  {
    id: 'why',
    title: 'Навіщо',
    body: (
      <>
        <p>
          Щоб записати вас на обраний час, підтвердити запис телефоном, нагадати про візит і
          показати майстру, що сталося з авто. Історію записів використовуємо, щоб виконати гарантію
          на роботу.
        </p>
        <p>
          Рекламу без вашої окремої згоди не надсилаємо. Дані не продаємо і не передаємо для
          реклами.
        </p>
      </>
    ),
  },
  {
    id: 'basis',
    title: 'Підстава',
    body: (
      <p>
        Ваша згода, яку ви даєте прапорцем у формі запису, відповідно до статті 11 Закону України
        «Про захист персональних даних». Без згоди запис через сайт неможливий, але можна записатися
        телефоном.
      </p>
    ),
  },
  {
    id: 'processors',
    title: 'Хто ще має доступ',
    body: (
      <p>
        Сервіси, на яких працює сайт: хостинг сайту і сервера (Vercel, Render), база даних і
        поштовий сервіс для листів-підтверджень (Resend). Вони зберігають дані від нашого імені й не
        використовують їх для власних цілей.
      </p>
    ),
  },
  {
    id: 'retention',
    title: 'Скільки зберігаємо',
    body: (
      <p>
        Три роки з дати візиту, щоб діяла гарантія і було видно історію ремонтів. Потім дані
        видаляємо або знеособлюємо. Скасовані записи без візиту — до 6 місяців.
      </p>
    ),
  },
  {
    id: 'cookies',
    title: 'Cookie і сховище браузера',
    body: (
      <p>
        Клієнтам сайт не ставить рекламних чи аналітичних cookie. Незавершений запис браузер тримає
        у сховищі вкладки, доки ви її не закриєте, щоб дані не загубились, коли ви повертаєтесь на
        попередній крок. Після входу адміністратору сайт ставить службовий cookie сесії.
      </p>
    ),
  },
  {
    id: 'rights',
    title: 'Ваші права',
    body: (
      <>
        <p>За статтею 8 Закону України «Про захист персональних даних» ви можете:</p>
        <ul className="list-disc pl-6">
          <li>дізнатися, які ваші дані ми зберігаємо, і отримати їх копію;</li>
          <li>виправити неточні дані;</li>
          <li>відкликати згоду і попросити видалити дані;</li>
          <li>
            поскаржитися Уповноваженому Верховної Ради України з прав людини, якщо вважаєте, що ми
            порушили ваші права.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'contact',
    title: 'Як звернутися',
    body: (
      <>
        <p>
          Подзвоніть або скажіть адміністратору в будь-якій філії. Відповімо протягом 30 днів,
          зазвичай швидше. Видалення даних підтвердимо дзвінком чи листом.
        </p>
        <a
          href={contactPhone.href}
          className="flex min-h-12 items-center gap-2 self-start font-semibold underline underline-offset-4"
        >
          <Phone aria-hidden className="size-5" />
          {contactPhone.display}
        </a>
      </>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-page px-4 py-12 sm:px-6 lg:px-12 lg:py-16 xl:px-0">
        <div className="grid gap-8 lg:grid-cols-12 lg:gap-6">
          <div className="flex flex-col gap-4 lg:col-span-12">
            <h1 className="text-[1.75rem] leading-tight font-bold lg:text-[2.5rem]">
              Політика конфіденційності
            </h1>
            <p className="text-ink-muted">Редакція від 21 грудня 2026 року.</p>
            <p
              data-testid="legal-review-note"
              className="max-w-[68ch] rounded-md border-2 border-line-strong bg-surface p-4 font-semibold"
            >
              Шаблон документа: потребує перевірки юристом перед запуском сайту.
            </p>
          </div>

          {/* Зміст на всіх ширинах: на телефоні сторінка довга, а саме там ним користуються найчастіше. */}
          <nav aria-label="Розділи" className="lg:col-span-3">
            <h2 className="mb-2 font-semibold lg:sr-only">Зміст</h2>
            <ul className="flex flex-col border-t border-line lg:sticky lg:top-24">
              {sections.map((s) => (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    className="flex min-h-12 items-center border-b border-line underline underline-offset-4 lg:text-ink-muted lg:no-underline lg:hover:text-ink lg:hover:underline"
                  >
                    {s.title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="flex max-w-[68ch] flex-col gap-12 lg:col-span-8 lg:col-start-5">
            {sections.map((s) => (
              <section
                key={s.id}
                id={s.id}
                className="flex scroll-mt-24 flex-col gap-4 text-lg lg:text-xl"
              >
                <h2 className="text-2xl font-bold lg:text-[2rem] lg:leading-tight">{s.title}</h2>
                {s.body}
              </section>
            ))}
            <p className="border-t border-line pt-6 text-ink-muted">
              Якщо політика зміниться, нова редакція з’явиться на цій сторінці з новою датою.
            </p>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
