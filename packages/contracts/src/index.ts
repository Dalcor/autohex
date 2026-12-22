import { z } from 'zod';

// Типові повідомлення Zod — українською (і в API, і у формах). Схеми модулів задають власні,
// зрозуміліші тексти там, де поле бачить клієнт; локаль — лише запасний варіант.
z.config(z.locales.uk());

export * from './common';
export * from './services';
export * from './test-support';
export * from './auth';
export * from './branches';
export * from './time';
export * from './bookings';
export * from './admin-bookings';
export * from './format';
export * from './notifications';
