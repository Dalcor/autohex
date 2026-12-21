import { describe, expect, it } from 'vitest';
import { adminLoginUrl, safeAdminNext } from './admin-auth';

describe('safeAdminNext — куди повертати після входу', () => {
  it('сторінки адмінки з параметрами — як є', () => {
    expect(safeAdminNext('/admin/bookings')).toBe('/admin/bookings');
    expect(safeAdminNext('/admin/bookings?status=NEW&branch=obolon')).toBe(
      '/admin/bookings?status=NEW&branch=obolon',
    );
    expect(safeAdminNext(['/admin', '/x'])).toBe('/admin');
  });

  it('чужі сайти, сторінки поза адмінкою і сам вхід — на /admin/bookings', () => {
    for (const bad of [
      undefined,
      null,
      '',
      'https://evil.example/admin',
      '//evil.example/admin',
      '/\\evil.example',
      '/admin\\..\\x',
      'javascript:alert(1)',
      '/booking',
      '/administrator',
      '/admin/login',
      '/admin/login?next=%2Fadmin',
    ]) {
      expect(safeAdminNext(bad), String(bad)).toBe('/admin/bookings');
    }
  });

  it('AC-M4-03 адреса входу кодує next: /admin/login?next=%2Fadmin%2Fbookings', () => {
    expect(adminLoginUrl('/admin/bookings')).toBe('/admin/login?next=%2Fadmin%2Fbookings');
    expect(adminLoginUrl('/admin/bookings?status=NEW')).toBe(
      '/admin/login?next=%2Fadmin%2Fbookings%3Fstatus%3DNEW',
    );
  });
});
