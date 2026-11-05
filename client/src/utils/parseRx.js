import { localISO, addDaysISO } from './dates';

const PERIOD_TIMES = { morning: '08:00', afternoon: '14:00', evening: '18:00', night: '21:00', bedtime: '22:00' };

// Lightweight on-device "smart fill": "Paracetamol 500mg daily at 9:30 pm for 7 days"
export function parsePrescription(text) {
  const t = (text || '').trim();
  if (!t) return null;

  const name = t.split(/\s+(?=\d|daily|weekly|every|at|for|once|twice|morning|afternoon|evening|night|bedtime)/i)[0].replace(/[,.:;]+$/, '');
  const dose = t.match(/(\d+(?:\.\d+)?)\s*(mg|mcg|g|ml|iu|tablets?|tabs?|pills?|capsules?|caps?|drops?|puffs?)\b/i);

  let time = '';
  const ampm = t.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  const h24 = t.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (ampm) {
    let h = Number(ampm[1]) % 12;
    if (ampm[3].toLowerCase() === 'pm') h += 12;
    time = `${String(h).padStart(2, '0')}:${ampm[2] || '00'}`;
  } else if (h24) {
    time = `${h24[1].padStart(2, '0')}:${h24[2]}`;
  } else {
    const k = Object.keys(PERIOD_TIMES).find((w) => new RegExp(`\\b${w}\\b`, 'i').test(t));
    if (k) time = PERIOD_TIMES[k];
  }

  let days = 7;
  const span = t.match(/for\s+(\d+)\s*(day|week|month)s?/i);
  if (span) days = Number(span[1]) * ({ day: 1, week: 7, month: 30 }[span[2].toLowerCase()]);

  const today = localISO();
  return {
    name,
    dosage: dose ? dose[0].replace(/\s+/g, ' ') : '1 tablet',
    time,
    startDate: today,
    endDate: addDaysISO(today, Math.max(0, days - 1)),
    interval: /weekly|once a week|every week/i.test(t) ? 'Weekly' : 'Daily',
  };
}
