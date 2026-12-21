import { describe, expect, it } from 'vitest';
import { buildIcs } from './ics';

describe('buildIcs', () => {
  const ics = buildIcs({
    uid: 'AH-1@autohex',
    start: new Date('2027-01-14T08:00:00Z'),
    end: new Date('2027-01-14T09:15:00Z'),
    stamp: new Date('2027-01-13T07:10:00Z'),
    summary: 'AutoHex Оболонь: запис AH-1',
    location: 'просп. Степана Бандери, 15, Київ',
    description:
      'Номер запису AH-1. Заміна передніх гальмівних колодок, Заміна моторної оливи і масляного фільтра.',
    geo: { lat: 50.4889, lng: 30.4987 },
  });

  it('AC-M3-16 рядки CRLF, дата й час у UTC, адреса з екранованими комами', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('\r\nDTSTART:20270114T080000Z\r\n');
    expect(ics).toContain('\r\nDTEND:20270114T091500Z\r\n');
    expect(ics).toContain('\r\nLOCATION:просп. Степана Бандери\\, 15\\, Київ\r\n');
    expect(ics).toContain('\r\nGEO:50.4889;30.4987\r\n');
  });

  it('довгі рядки переносяться до 75 байт, не розриваючи кириличні літери', () => {
    for (const line of ics.split('\r\n')) {
      expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(75);
    }
    const unfolded = ics.replace(/\r\n /g, '');
    expect(unfolded).toContain(
      'DESCRIPTION:Номер запису AH-1. Заміна передніх гальмівних колодок\\, Заміна моторної оливи і масляного фільтра.',
    );
    expect(ics).not.toContain('�');
  });
});
