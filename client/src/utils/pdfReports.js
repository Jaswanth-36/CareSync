import { COLORS, PAGE_W, PdfDoc } from './pdf';
import { to12h } from './dates';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p2 = (n) => String(n).padStart(2, '0');

// Locale-independent formatting: PDF fonts cannot show every locale's digits or special spaces.
export const fmtDate = (v) => {
  const d = new Date(v);
  return `${p2(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
export const fmtDateTime = (v) => {
  const d = new Date(v);
  return `${fmtDate(d)}, ${to12h(`${p2(d.getHours())}:${p2(d.getMinutes())}`)}`;
};

// Green title bar with the app name and the document type.
function titleBar(doc, subtitle) {
  doc.rect(0, 0, PAGE_W, 64, { fill: COLORS.brand });
  doc.text('CareSync', doc.margin, 20, { size: 20, bold: true, color: COLORS.white });
  doc.text(subtitle, PAGE_W - doc.margin, 26, { size: 11, bold: true, color: COLORS.white, align: 'right' });
  doc.y = 84;
}

export const statusOf = (l) => {
  if (l.action === 'Taken') return { text: 'Taken', color: COLORS.green, bg: COLORS.greenBg };
  if (l.action === 'Snoozed') return { text: 'Snoozed', color: COLORS.amber, bg: COLORS.amberBg };
  return l.auto
    ? { text: 'No response', color: COLORS.red, bg: COLORS.redBg }
    : { text: 'Skipped', color: COLORS.red, bg: COLORS.redBg };
};

/* Dose history -> PDF bytes.
 * logs: [{ medicineName, dosage, action, auto, timestamp }]   filters: short text describing what is shown */
export function buildHistoryPdf({ user, logs, filters = 'All records', generatedAt = new Date(), truncated = false }) {
  const doc = new PdfDoc({ title: 'CareSync dose history', footer: `CareSync dose history - ${user.name} - generated ${fmtDate(generatedAt)}` });
  titleBar(doc, 'Dose history');

  const taken = logs.filter((l) => l.action === 'Taken').length;
  const skipped = logs.filter((l) => l.action === 'Missed' && !l.auto).length;
  const noReply = logs.filter((l) => l.action === 'Missed' && l.auto).length;
  const snoozed = logs.filter((l) => l.action === 'Snoozed').length;
  const counted = taken + skipped + noReply;

  doc.facts([
    ['Patient', user.name + (user.username ? ` (@${user.username})` : '')],
    ['Generated', fmtDateTime(generatedAt)],
    ['Showing', filters],
    ['Records', `${logs.length}${logs.length ? ` (${fmtDate(logs[logs.length - 1].timestamp)} to ${fmtDate(logs[0].timestamp)})` : ''}`],
  ]);
  doc.space(4);
  doc.stats([
    { label: 'TAKEN', value: taken, color: COLORS.green },
    { label: 'SKIPPED', value: skipped, color: skipped ? COLORS.red : COLORS.ink },
    { label: 'NO RESPONSE', value: noReply, color: noReply ? COLORS.red : COLORS.ink },
    { label: 'SNOOZED', value: snoozed, color: COLORS.amber },
    { label: 'ADHERENCE', value: counted ? `${Math.round((taken / counted) * 100)}%` : '-', color: COLORS.brand },
  ]);

  doc.heading('Dose log');
  doc.table(
    [
      { label: 'Date & time', width: 130 },
      { label: 'Medicine', width: 170 },
      { label: 'Dose', width: 100 },
      { label: 'Status', width: 115 },
    ],
    logs.map((l) => [fmtDateTime(l.timestamp), l.medicineName, l.dosage || 'Standard dose', statusOf(l)]),
    { empty: 'No records match the current filters.' }
  );
  if (truncated) doc.paragraph('Only the most recent 500 records are included.', { size: 8.5 });
  doc.paragraph('Adherence = Taken / (Taken + Skipped + No response), based on what was recorded in CareSync. It is an aid for discussion with your doctor, not a clinical measurement. Not medical advice.', { size: 8 });
  return doc.build();
}

/* Adherence report (same data as the Reports page) -> PDF bytes. */
export function buildReportPdf({ user, report }) {
  const hp = user.healthProfile || {};
  const doc = new PdfDoc({ title: 'CareSync adherence report', footer: `CareSync adherence report - ${user.name} - last ${report.days} days` });
  titleBar(doc, 'Medication adherence report');

  doc.facts([
    ['Patient', user.name],
    ['Phone', user.phone || '-'],
    ['Report period', `Last ${report.days} days (generated ${fmtDate(report.generatedAt)})`],
    ['Overall adherence', report.overall.adherence === null ? 'No data' : `${report.overall.adherence}%`],
    ['Allergies', hp.allergies || 'None recorded'],
    ['Conditions', hp.conditions || 'None recorded'],
    ['Blood group', hp.bloodGroup || 'Not recorded'],
    ['Emergency contact', hp.emergencyName ? `${hp.emergencyName}${hp.emergencyRelation ? ` (${hp.emergencyRelation})` : ''} ${hp.emergencyPhone || ''}`.trim() : '-'],
  ]);
  if (hp.notes) doc.facts([['Other important information', hp.notes]], { cols: 1 });
  doc.space(6);

  doc.heading('Current medicines');
  doc.table(
    [
      { label: 'Medicine', width: 120 },
      { label: 'Dose', width: 70 },
      { label: 'Time', width: 62 },
      { label: 'Repeat', width: 52 },
      { label: 'Instructions', width: 140 },
      { label: 'Course ends', width: 71 },
    ],
    report.medicines.map((m) => [m.name, m.dosage, to12h(m.time), m.interval, m.notes || '-', fmtDate(`${m.endDate}T00:00:00`)]),
    { empty: 'No active medicines.' }
  );

  doc.heading('Adherence by medicine');
  doc.table(
    [
      { label: 'Medicine', width: 150 },
      { label: 'Dose', width: 90 },
      { label: 'Taken', width: 55, align: 'right' },
      { label: 'Skipped', width: 60, align: 'right' },
      { label: 'Snoozed', width: 60, align: 'right' },
      { label: 'Adherence', width: 80, align: 'right' },
    ],
    report.items.map((x) => [
      x.medicine,
      x.dosage,
      String(x.taken),
      String(x.missed),
      String(x.snoozed),
      x.adherence === null ? '-' : { text: `${x.adherence}%`, color: x.adherence >= 80 ? COLORS.green : COLORS.red, bg: x.adherence >= 80 ? COLORS.greenBg : COLORS.redBg },
    ]),
    { empty: 'No doses were logged in this period.' }
  );
  doc.paragraph('Adherence = doses marked Taken / (Taken + Skipped). It is based on what the patient recorded in CareSync and is an aid for discussion, not a clinical measurement. Not medical advice.', { size: 8 });
  return doc.build();
}
