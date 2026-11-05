const nodemailer = require('nodemailer');

// Two ways to send (the first one that is configured wins):
//  1) Brevo HTTP API  - set BREVO_API_KEY. Works on free hosts (Render free blocks SMTP ports, HTTPS is never blocked).
//  2) SMTP            - set SMTP_HOST (+ SMTP_PORT, SMTP_USER, SMTP_PASS). Fine locally or on a paid host.
const useBrevo = () => !!process.env.BREVO_API_KEY;
const useSmtp = () => !useBrevo() && !!process.env.SMTP_HOST;
const isConfigured = () => useBrevo() || useSmtp();
let transporter = null;

// "CareSync <me@mail.com>" -> { name: 'CareSync', email: 'me@mail.com' }
const parseFrom = (from) => {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(from || '');
  if (m) return { name: m[1].trim() || 'CareSync', email: m[2].trim() };
  return { name: 'CareSync', email: (from || '').trim() };
};

async function sendViaBrevo({ to, subject, html, text }) {
  const sender = parseFrom(process.env.MAIL_FROM || process.env.SMTP_USER);
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender,
      to: [{ email: to }],
      subject,
      htmlContent: html || `<p>${(text || '').replace(/\n/g, '<br>')}</p>`,
      textContent: text || undefined,
    }),
    signal: AbortSignal.timeout(20000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body.message || `Brevo API error ${res.status}`);
    err.code = body.code || `HTTP_${res.status}`;
    throw err;
  }
  return { messageId: body.messageId };
}

const getTransporter = () => {
  if (transporter) return transporter;
  const port = Number(process.env.SMTP_PORT) || 587;
  // Port 465 = implicit TLS (secure: true). Port 587 / 25 = STARTTLS (secure: false). Override with SMTP_SECURE=true|false.
  const secure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465;
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
  });
  return transporter;
};

// Sends one email. THROWS when SMTP is configured but delivery fails (so callers can react).
// Without SMTP it prints the message to the server console (development only).
async function sendMail({ to, subject, html, text }) {
  if (!isConfigured()) {
    console.log(`\n[mail:dev - no BREVO_API_KEY / SMTP_HOST set, nothing was really sent]\nTo: ${to}\nSubject: ${subject}\n${text || ''}\n`);
    return { dev: true };
  }
  const from = process.env.MAIL_FROM || process.env.SMTP_USER;
  try {
    const info = useBrevo()
      ? await sendViaBrevo({ to, subject, html, text })
      : await getTransporter().sendMail({ from, to, subject, html, text });
    console.log(`[mail] sent "${subject}" to ${to} (${info.messageId})`);
    return info;
  } catch (err) {
    console.error(`[mail] FAILED "${subject}" to ${to}: ${err.code || ''} ${err.message}`);
    throw err;
  }
}

// Same as sendMail but never throws - for notifications that must not break the main action.
async function sendMailSafe(msg) {
  try {
    return await sendMail(msg);
  } catch {
    return null;
  }
}

// Call once at startup: prints a clear message if the SMTP login is wrong.
async function verifyMailer() {
  if (!isConfigured()) {
    console.warn('[mail] Email is NOT configured - emails (OTP, reset, alerts) are only printed here. Set BREVO_API_KEY (or SMTP_*) in server/.env');
    return false;
  }
  if (useBrevo()) {
    try {
      const res = await fetch('https://api.brevo.com/v3/account', { headers: { 'api-key': process.env.BREVO_API_KEY }, signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(`Brevo answered ${res.status} - check BREVO_API_KEY`);
      console.log('[mail] Brevo API ready');
      return true;
    } catch (err) {
      console.error(`[mail] Brevo API check FAILED: ${err.message}`);
      return false;
    }
  }
  try {
    await getTransporter().verify();
    console.log(`[mail] SMTP ready (${process.env.SMTP_HOST}:${process.env.SMTP_PORT || 587})`);
    return true;
  } catch (err) {
    console.error(`[mail] SMTP login/connection FAILED: ${err.message}`);
    return false;
  }
}

module.exports = sendMail;
module.exports.sendMail = sendMail;
module.exports.sendMailSafe = sendMailSafe;
module.exports.verifyMailer = verifyMailer;
module.exports.isConfigured = isConfigured;
