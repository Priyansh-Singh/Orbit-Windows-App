import { describe, expect, it } from 'vitest';
import { calendarUrl, eventsOn, ParsedCalendar, taskFromEvent } from '../src/model/calendar';

const zone = `BEGIN:VTIMEZONE
TZID:America/New_York
BEGIN:DAYLIGHT
TZOFFSETFROM:-0500
TZOFFSETTO:-0400
TZNAME:EDT
DTSTART:19700308T020000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU
END:DAYLIGHT
BEGIN:STANDARD
TZOFFSETFROM:-0400
TZOFFSETTO:-0500
TZNAME:EST
DTSTART:19701101T020000
RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU
END:STANDARD
END:VTIMEZONE
`;
const cal = (events: string) => `BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//Google Inc//Google Calendar 70.9054//EN\nX-WR-CALNAME:Work\n${zone}${events}END:VCALENDAR\n`.replace(/\n/g, '\r\n');
const event = (body: string) => `BEGIN:VEVENT\n${body}\nEND:VEVENT\n`;
const read = (events: string) => new ParsedCalendar('c', cal(events));
const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min);
const utc = (y: number, m: number, d: number, h = 0, min = 0) => Date.UTC(y, m - 1, d, h, min);

describe('calendar addresses', () => {
  it('takes https and webcal', () => {
    expect(calendarUrl(' webcal://p1.icloud.com/x ')).toBe('https://p1.icloud.com/x');
    expect(calendarUrl('https://calendar.google.com/a/basic.ics')).toBe('https://calendar.google.com/a/basic.ics');
    for (const bad of ['http://x.com/a.ics', 'file:///etc/passwd', 'hello', '', 'https://localhost/x']) expect(calendarUrl(bad)).toBeUndefined();
  });
});

describe('reading a calendar', () => {
  it('knows its name, and says no to a web page', () => {
    expect(read('').name).toBe('Work');
    expect(() => new ParsedCalendar('c', '<html>sign in</html>')).toThrow();
  });

  it('puts a time in another time zone at the right moment, summer and winter', () => {
    const c = read(event('UID:a\nSUMMARY:Stand-up\nLOCATION:Room 4\nDTSTART;TZID=America/New_York:20261222T090000\nDTEND;TZID=America/New_York:20261222T093000')
      + event('UID:b\nSUMMARY:Summer\nDTSTART;TZID=America/New_York:20260701T090000\nDTEND;TZID=America/New_York:20260701T093000'));
    const [w] = c.between(at(2026, 12, 20), at(2026, 12, 25));
    expect(w.start.getTime()).toBe(utc(2026, 12, 22, 14));
    expect(w.end.getTime()).toBe(utc(2026, 12, 22, 14, 30));
    expect(w).toMatchObject({ title: 'Stand-up', place: 'Room 4', allDay: false });
    expect(c.between(at(2026, 6, 30), at(2026, 7, 3))[0].start.getTime()).toBe(utc(2026, 7, 1, 13));
  });

  it('repeats, with days taken out, moved and cancelled', () => {
    const c = read(event('UID:r\nSUMMARY:Class\nDTSTART:20261201T100000Z\nDTEND:20261201T110000Z\nRRULE:FREQ=WEEKLY;BYDAY=TU,TH\nEXDATE:20261203T100000Z')
      + event('UID:r\nSUMMARY:Class (moved)\nRECURRENCE-ID:20261208T100000Z\nDTSTART:20261209T120000Z\nDTEND:20261209T130000Z')
      + event('UID:r\nSUMMARY:Class\nSTATUS:CANCELLED\nRECURRENCE-ID:20261210T100000Z\nDTSTART:20261210T100000Z\nDTEND:20261210T110000Z'));
    const got = c.between(at(2026, 12, 1), at(2026, 12, 18)).map((e) => [e.title, e.start.toISOString().slice(5, 16)]);
    expect(got).toEqual([['Class', '12-01T10:00'], ['Class (moved)', '12-09T12:00'], ['Class', '12-15T10:00'], ['Class', '12-17T10:00']]);
    expect(new Set(c.between(at(2026, 12, 1), at(2027, 1, 18)).map((e) => e.id)).size).toBe(c.between(at(2026, 12, 1), at(2027, 1, 18)).length);
  });

  it('finds a repeat moved in from far away, and stops at UNTIL and COUNT', () => {
    const c = read(event('UID:m\nSUMMARY:Rent\nDTSTART:20260101T100000Z\nDTEND:20260101T101000Z\nRRULE:FREQ=MONTHLY;COUNT=6')
      + event('UID:m\nSUMMARY:Rent late\nRECURRENCE-ID:20260301T100000Z\nDTSTART:20260915T100000Z\nDTEND:20260915T101000Z')
      + event('UID:u\nSUMMARY:Gym\nDTSTART:20260901T100000Z\nDTEND:20260901T110000Z\nRRULE:FREQ=DAILY;UNTIL=20260903T235959Z'));
    expect(c.between(at(2026, 9, 1), at(2026, 10, 1)).map((e) => e.title)).toEqual(['Gym', 'Gym', 'Gym', 'Rent late']);
    expect(c.between(at(2026, 7, 1), at(2026, 9, 1))).toEqual([]);
  });

  it("isn't slow with a daily event from years ago", () => {
    const c = read(event('UID:d\nSUMMARY:Pill\nDTSTART:20050101T080000Z\nDTEND:20050101T080500Z\nRRULE:FREQ=DAILY'));
    const t = performance.now();
    expect(c.between(at(2026, 12, 1), at(2026, 12, 8))).toHaveLength(7);
    expect(performance.now() - t).toBeLessThan(1500);
  });

  it('keeps all-day events on their own dates', () => {
    const c = read(event('UID:h\nSUMMARY:Trip\nDTSTART;VALUE=DATE:20261224\nDTEND;VALUE=DATE:20261227') + event('UID:b\nSUMMARY:Birthday\nDTSTART;VALUE=DATE:20001225\nRRULE:FREQ=YEARLY'));
    const all = c.between(at(2026, 12, 1), at(2027, 1, 1));
    const on = (d: number) => eventsOn(all, at(2026, 12, d)).map((e) => e.event.title);
    expect([on(23), on(24), on(25), on(26), on(27)]).toEqual([[], ['Trip'], ['Trip', 'Birthday'], ['Trip'], []]);
    expect(eventsOn(all, at(2026, 12, 24))[0]).toMatchObject({ allDay: true, timeOfDay: 'anytime' });
  });

  it('a broken event leaves the others alone', () => {
    const c = read(event('UID:x\nSUMMARY:No date') + event('UID:y\nSUMMARY:Fine\nDTSTART:20261222T100000Z\nDTEND:20261222T110000Z'));
    expect(c.between(at(2026, 12, 20), at(2026, 12, 25)).map((e) => e.title)).toEqual(['Fine']);
  });
});

describe('events in a day', () => {
  const ev = (start: Date, end: Date) => ({ id: 'i', calendarId: 'c', title: 'Party', allDay: false, start, end });
  it('splits one that runs past midnight', () => {
    const e = ev(at(2026, 12, 31, 22), at(2027, 1, 1, 2));
    expect(eventsOn([e], at(2026, 12, 31))[0]).toMatchObject({ startMinute: 1320, minutes: 120, timeOfDay: 'evening' });
    expect(eventsOn([e], at(2027, 1, 1))[0]).toMatchObject({ startMinute: 0, minutes: 120, timeOfDay: 'morning' });
    expect(eventsOn([e], at(2027, 1, 2))).toEqual([]);
  });
  it('ends at midnight without touching the next day, and shows one with no length', () => {
    expect(eventsOn([ev(at(2026, 12, 31, 22), at(2027, 1, 1))], at(2027, 1, 1))).toEqual([]);
    expect(eventsOn([ev(at(2026, 12, 31), at(2026, 12, 31))], at(2026, 12, 31))).toHaveLength(1);
  });
  it('becomes a task', () => {
    const [e] = eventsOn([{ ...ev(at(2026, 12, 31, 9, 15), at(2026, 12, 31, 10)), place: 'Hall' }], at(2026, 12, 31));
    expect(taskFromEvent(e, at(2026, 12, 31), '🎉', 3)).toMatchObject({ title: 'Party', startMinute: 555, minutes: 45, timeOfDay: 'morning', notes: 'Hall', date: '2026-12-31', repeatDays: [] });
  });
});
