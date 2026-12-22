import type { ServicesResponse } from '@autohex/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pickPopular, PopularServices } from '@/components/home/popular-services';
import { ServicesCatalog } from './services-catalog';

const svc = (
  slug: string,
  name: string,
  priceUah: number,
  over: Partial<ServicesResponse['categories'][number]['services'][number]> = {},
) => ({
  id: slug,
  slug,
  name,
  description: null,
  priceType: 'FIXED' as const,
  priceUah,
  durationMin: 45,
  isPopular: false,
  ...over,
});

const catalog: ServicesResponse = {
  categories: [
    {
      slug: 'diagnostics',
      name: 'Діагностика',
      services: [
        svc('diagnostics-general', 'Огляд і консультація майстра', 0, { durationMin: 20 }),
        svc('pre-purchase-inspection', 'Перевірка авто перед купівлею', 1500, { durationMin: 90 }),
      ],
    },
    {
      slug: 'maintenance',
      name: 'ТО',
      services: [
        svc('oil-change', 'Заміна моторної оливи і масляного фільтра', 450, {
          priceType: 'FROM',
          isPopular: true,
          description: 'Зливаємо стару оливу, міняємо фільтр.',
        }),
      ],
    },
    {
      slug: 'suspension',
      name: 'Ходова',
      services: [svc('wheel-alignment-3d', 'Розвал-сходження 3D', 900, { isPopular: true })],
    },
  ],
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function renderWith(ui: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  // jsdom не вміє прокрутку і matchMedia — підміняємо, щоб перевірити логіку табів.
  Element.prototype.scrollIntoView = vi.fn();
  // jsdom усім елементам дає нульові координати; розділи ставимо нижче табів, як на сторінці на старті.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return DOMRect.fromRect({ y: this.tagName === 'SECTION' ? 2000 : 0, height: 0 });
  });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('ServicesCatalog', () => {
  it('AC-M1-01 категорії табами і рядки «назва — ціна — тривалість»: «безкоштовно», «від 450 ₴», «1 500 ₴»', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(200, catalog)),
    );
    renderWith(<ServicesCatalog />);
    expect(screen.getByTestId('services-skeleton')).toBeInTheDocument();

    const nav = await screen.findByRole('navigation', { name: 'Категорії послуг' });
    expect(
      within(nav)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual(['Діагностика', 'ТО', 'Ходова']);
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Діагностика',
      'ТО',
      'Ходова',
    ]);
    const row = (name: string) => screen.getByRole('heading', { name }).closest('li')!;
    expect(row('Огляд і консультація майстра')).toHaveTextContent('безкоштовно');
    expect(row('Огляд і консультація майстра')).toHaveTextContent('≈ 20 хв');
    expect(row('Заміна моторної оливи і масляного фільтра')).toHaveTextContent('від 450 ₴');
    expect(row('Перевірка авто перед купівлею')).toHaveTextContent('1 500 ₴');
    expect(row('Перевірка авто перед купівлею')).toHaveTextContent('≈ 1 год 30 хв');
  });

  it('AC-M1-04 «Записатися» в рядку веде на /booking?service=<slug>; рядок сам не посилання', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(200, catalog)),
    );
    renderWith(<ServicesCatalog />);
    const link = await screen.findByRole('link', { name: 'Записатися: Розвал-сходження 3D' });
    expect(link).toHaveAttribute('href', '/booking?service=wheel-alignment-3d');
    expect(link).toHaveTextContent(/^Записатися$/);
    expect(link.closest('li')?.querySelectorAll('a')).toHaveLength(1);
  });

  it('AC-M1-03 таб категорії: прокрутка до розділу і aria-current на табі', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(200, catalog)),
    );
    renderWith(<ServicesCatalog />);
    const nav = await screen.findByRole('navigation', { name: 'Категорії послуг' });
    const first = within(nav).getByRole('link', { name: 'Діагностика' });
    const tab = within(nav).getByRole('link', { name: 'Ходова' });
    expect(first).toHaveAttribute('aria-current', 'true');
    expect(tab).toHaveAttribute('href', '#suspension');

    fireEvent.click(tab);
    expect(tab).toHaveAttribute('aria-current', 'true');
    expect(first).not.toHaveAttribute('aria-current');
    const section = document.getElementById('suspension');
    expect(section).toHaveAccessibleName('Ходова');
    expect(section?.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    expect(window.location.hash).toBe('#suspension');
  });

  it('порожній каталог → «Послуги оновлюються. Зателефонуйте: …» і дзвінок', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(200, { categories: [] })),
    );
    renderWith(<ServicesCatalog />);
    expect(
      await screen.findByText('Послуги оновлюються. Зателефонуйте: 044 334 12 90'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Зателефонувати' })).toHaveAttribute(
      'href',
      'tel:+380443341290',
    );
  });

  it('AC-M0-03 500 → «Не вдалося завантажити дані. Спробуйте ще раз.» на місці списку, повтор', async () => {
    const fetchFn = vi.fn(async () => json(500, { code: 'INTERNAL', message: 'Error {500}' }));
    vi.stubGlobal('fetch', fetchFn);
    renderWith(<ServicesCatalog />);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Не вдалося завантажити дані. Спробуйте ще раз.');
    expect(alert.textContent).not.toMatch(/Error|500|\{/);

    fetchFn.mockImplementation(async () => json(200, catalog));
    fireEvent.click(screen.getByRole('button', { name: 'Спробувати ще раз' }));
    expect(await screen.findByRole('heading', { name: 'Ходова' })).toBeInTheDocument();
  });
});

describe('PopularServices', () => {
  it('AC-M1-05 показує лише послуги з isPopular, з ціною, рядок веде в запис', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(200, catalog)),
    );
    renderWith(<PopularServices />);
    expect(screen.getByTestId('popular-skeleton')).toBeInTheDocument();
    const links = await screen.findAllByRole('link');
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      '/booking?service=oil-change',
      '/booking?service=wheel-alignment-3d',
    ]);
    expect(links[0]).toHaveTextContent('від 450 ₴');
    expect(links[1]).toHaveTextContent('900 ₴');
    expect(screen.queryByText('Огляд і консультація майстра')).not.toBeInTheDocument();
  });

  it('збій → «Не вдалося завантажити ціни. Спробуйте ще раз.»', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(500, {})),
    );
    renderWith(<PopularServices />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Не вдалося завантажити ціни. Спробуйте ще раз.',
    );
  });

  it('послуги є, але жодна не популярна → перші 6 з прайсу, а не «Послуги оновлюються»', async () => {
    const plain: ServicesResponse = {
      categories: catalog.categories.map((c) => ({
        ...c,
        services: c.services.map((x) => ({ ...x, isPopular: false })),
      })),
    };
    expect(pickPopular(plain).map((x) => x.slug)).toEqual([
      'diagnostics-general',
      'pre-purchase-inspection',
      'oil-change',
      'wheel-alignment-3d',
    ]);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(200, plain)),
    );
    renderWith(<PopularServices />);
    expect(await screen.findAllByRole('link')).toHaveLength(4);
    expect(screen.queryByText(/Послуги оновлюються/)).not.toBeInTheDocument();
    expect(
      screen.getByText(/Ціни за роботу\. Запчастини\s— за чеком або ваші\./),
    ).toBeInTheDocument();
  });
});
