/* A tiny, dependency-free PDF writer (A4, built-in Helvetica fonts).
 *
 * Why not a library? It keeps the app small, works offline (PWA) and has nothing extra to install.
 * Limitation: the built-in PDF fonts only cover Western (Latin-1 / Windows-1252) characters. Any other
 * character (for example Telugu or Hindi letters) is printed as "?" - the on-screen app is not affected.
 *
 * Coordinates used by this API: points (1/72 inch), origin = TOP-LEFT of the page, y grows downward.
 */

export const PAGE_W = 595.28;
export const PAGE_H = 841.89;

// Glyph widths (1000 units per em) for ASCII 32..126, taken from the standard Helvetica AFM files.
const W_REG = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const W_BOLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];

// Unicode characters that live in the 0x80-0x9F range of Windows-1252.
const CP1252 = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88,
  0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93,
  0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b,
  0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
};
const WIDE = { 0x95: 350, 0x96: 556, 0x97: 1000, 0x85: 1000, 0x99: 1000, 0x80: 556 };

// JS string -> string of single-byte WinAnsi characters (anything unsupported becomes "?").
export function toWinAnsi(input) {
  let out = '';
  for (const ch of String(input ?? '')) {
    const c = ch.codePointAt(0);
    if (c === 0x09 || c === 0x0a || c === 0x0d || (c >= 0x2000 && c <= 0x200b) || c === 0x202f || c === 0x205f) out += ' ';
    else if (c >= 0x20 && c <= 0x7e) out += ch;
    else if (c === 0xa0) out += ' ';
    else if (c >= 0xa1 && c <= 0xff) out += ch;
    else if (c >= 0x80 && c <= 0x9f) out += ch; // already Windows-1252 (keeps this function safe to apply twice)
    else if (CP1252[c]) out += String.fromCharCode(CP1252[c]);
    else if (c === 0xad || c < 0x20) out += '';
    else out += '?';
  }
  return out;
}

export function textWidth(str, size, bold = false) {
  const table = bold ? W_BOLD : W_REG;
  let w = 0;
  for (let i = 0; i < str.length; i += 1) {
    const c = str.charCodeAt(i);
    w += c >= 32 && c <= 126 ? table[c - 32] : WIDE[c] || 556;
  }
  return (w * size) / 1000;
}

// Cuts text so it fits in maxWidth, adding "..." when something was removed.
export function fit(str, maxWidth, size, bold = false) {
  const s = toWinAnsi(str);
  if (textWidth(s, size, bold) <= maxWidth) return s;
  const dots = '...';
  let lo = 0;
  let hi = s.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (textWidth(s.slice(0, mid).trimEnd() + dots, size, bold) <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return s.slice(0, lo).trimEnd() + dots;
}

// Breaks text into lines no wider than maxWidth.
export function wrap(str, maxWidth, size, bold = false) {
  const words = toWinAnsi(str).split(' ').filter(Boolean);
  const lines = [];
  let line = '';
  words.forEach((word) => {
    const next = line ? `${line} ${word}` : word;
    if (textWidth(next, size, bold) <= maxWidth || !line) line = next;
    else {
      lines.push(line);
      line = word;
    }
  });
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}

const esc = (s) =>
  s.replace(/[\\()]/g, (m) => `\\${m}`).replace(/[^\x20-\x7e]/g, (m) => `\\${m.charCodeAt(0).toString(8).padStart(3, '0')}`);
const num = (n) => (Math.round(n * 100) / 100).toString();
const rgb = (c) => c.map((v) => num(v / 255)).join(' ');

export const COLORS = {
  ink: [15, 23, 42], muted: [100, 116, 139], line: [226, 232, 240], band: [241, 245, 249], white: [255, 255, 255],
  brand: [15, 118, 110], green: [21, 128, 61], greenBg: [220, 252, 231], red: [185, 28, 28], redBg: [254, 226, 226],
  amber: [180, 83, 9], amberBg: [254, 243, 199],
};

export class PdfDoc {
  constructor({ title = 'Document', margin = 40, footer = '' } = {}) {
    this.title = title;
    this.margin = margin;
    this.footer = footer;
    this.pages = [];
    this.y = margin;
    this.onNewPage = null; // called after a page break (used to repeat table headers)
    this.addPage();
  }

  get contentWidth() { return PAGE_W - this.margin * 2; }
  get bottom() { return PAGE_H - this.margin - 18; } // leave room for the footer

  addPage() {
    this.pages.push([]);
    this.y = this.margin;
    return this;
  }

  get ops() { return this.pages[this.pages.length - 1]; }

  // Starts a new page when `h` points do not fit below the cursor.
  ensure(h) {
    if (this.y + h <= this.bottom) return;
    this.addPage();
    if (this.onNewPage) this.onNewPage();
  }

  rect(x, y, w, h, { fill, stroke, lineWidth = 0.6 } = {}) {
    const o = [];
    if (fill) o.push(`${rgb(fill)} rg`);
    if (stroke) o.push(`${rgb(stroke)} RG ${num(lineWidth)} w`);
    o.push(`${num(x)} ${num(PAGE_H - y - h)} ${num(w)} ${num(h)} re ${fill && stroke ? 'B' : fill ? 'f' : 'S'}`);
    this.ops.push(o.join('\n'));
    return this;
  }

  line(x1, y1, x2, y2, { color = COLORS.line, width = 0.6 } = {}) {
    this.ops.push(`${rgb(color)} RG ${num(width)} w ${num(x1)} ${num(PAGE_H - y1)} m ${num(x2)} ${num(PAGE_H - y2)} l S`);
    return this;
  }

  // y is the TOP of the text line. align: left | right | center (x is then the right edge / centre).
  text(str, x, y, { size = 10, bold = false, color = COLORS.ink, align = 'left', maxWidth } = {}) {
    const s = maxWidth ? fit(str, maxWidth, size, bold) : toWinAnsi(str);
    const w = textWidth(s, size, bold);
    const px = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    const baseline = PAGE_H - y - size * 0.82;
    this.ops.push(`BT ${rgb(color)} rg /${bold ? 'F2' : 'F1'} ${num(size)} Tf ${num(px)} ${num(baseline)} Td (${esc(s)}) Tj ET`);
    return this;
  }

  // ---------- flow helpers (they move the cursor) ----------
  space(h) { this.y += h; return this; }

  heading(str, { size = 12, color = COLORS.ink, gap = 8 } = {}) {
    this.ensure(size + gap + 6);
    this.text(str, this.margin, this.y, { size, bold: true, color });
    this.y += size + 4;
    this.line(this.margin, this.y, PAGE_W - this.margin, this.y);
    this.y += gap;
    return this;
  }

  paragraph(str, { size = 9, color = COLORS.muted, leading = 1.35 } = {}) {
    wrap(str, this.contentWidth, size).forEach((ln) => {
      this.ensure(size * leading);
      this.text(ln, this.margin, this.y, { size, color });
      this.y += size * leading;
    });
    return this;
  }

  // Label / value pairs laid out in columns.
  facts(items, { cols = 2, size = 10 } = {}) {
    const colW = this.contentWidth / cols;
    for (let i = 0; i < items.length; i += cols) {
      const row = items.slice(i, i + cols);
      const lines = row.map(([, v]) => wrap(v || '-', colW - 12, size, true));
      const h = 11 + Math.max(...lines.map((l) => l.length)) * (size + 3) + 6;
      this.ensure(h);
      row.forEach(([label], c) => {
        const x = this.margin + c * colW;
        this.text(label.toUpperCase(), x, this.y, { size: 7, color: COLORS.muted, bold: true });
        lines[c].forEach((ln, k) => this.text(ln, x, this.y + 11 + k * (size + 3), { size, bold: true }));
      });
      this.y += h;
    }
    return this;
  }

  // Row of summary boxes: [{ label, value, color }]
  stats(items) {
    const gap = 8;
    const w = (this.contentWidth - gap * (items.length - 1)) / items.length;
    this.ensure(48);
    items.forEach((it, i) => {
      const x = this.margin + i * (w + gap);
      this.rect(x, this.y, w, 42, { fill: COLORS.band });
      this.text(String(it.value), x + w / 2, this.y + 7, { size: 16, bold: true, color: it.color || COLORS.ink, align: 'center' });
      this.text(it.label, x + w / 2, this.y + 28, { size: 7.5, color: COLORS.muted, align: 'center' });
    });
    this.y += 50;
    return this;
  }

  /* columns: [{ label, width, align?, key? }]  (widths are in points and should add up to contentWidth)
   * rows: arrays of cells; a cell is a string or { text, color, bg, bold }. */
  table(columns, rows, { size = 9, rowH = 20, empty = 'Nothing to show.' } = {}) {
    const total = columns.reduce((n, c) => n + c.width, 0);
    const scale = this.contentWidth / total;
    const cols = columns.map((c) => ({ ...c, width: c.width * scale }));
    const pad = 6;

    const header = () => {
      this.rect(this.margin, this.y, this.contentWidth, rowH, { fill: COLORS.brand });
      let x = this.margin;
      cols.forEach((c) => {
        const tx = c.align === 'right' ? x + c.width - pad : c.align === 'center' ? x + c.width / 2 : x + pad;
        this.text(c.label, tx, this.y + (rowH - size) / 2, { size: size - 1, bold: true, color: COLORS.white, align: c.align || 'left', maxWidth: c.width - pad * 2 });
        x += c.width;
      });
      this.y += rowH;
    };

    if (!rows.length) {
      this.paragraph(empty, { size: 10 });
      return this;
    }

    this.ensure(rowH * 2);
    header();
    const previous = this.onNewPage;
    this.onNewPage = header;

    rows.forEach((row, r) => {
      this.ensure(rowH);
      if (r % 2 === 1) this.rect(this.margin, this.y, this.contentWidth, rowH, { fill: [248, 250, 252] });
      let x = this.margin;
      cols.forEach((c, i) => {
        const cell = typeof row[i] === 'object' && row[i] !== null ? row[i] : { text: row[i] };
        const maxW = c.width - pad * 2;
        const label = fit(cell.text ?? '', maxW, size, !!cell.bold);
        if (cell.bg) {
          const bw = Math.min(maxW + 8, textWidth(label, size, true) + 14);
          const bx = c.align === 'right' ? x + c.width - pad - bw + 4 : x + pad - 4;
          this.rect(bx, this.y + 3, bw, rowH - 6, { fill: cell.bg });
        }
        const tx = c.align === 'right' ? x + c.width - pad : c.align === 'center' ? x + c.width / 2 : x + pad;
        this.text(label, tx, this.y + (rowH - size) / 2, { size, bold: !!cell.bold || !!cell.bg, color: cell.color || COLORS.ink, align: c.align || 'left' });
        x += c.width;
      });
      this.line(this.margin, this.y + rowH, PAGE_W - this.margin, this.y + rowH, { color: [235, 240, 246], width: 0.4 });
      this.y += rowH;
    });
    this.onNewPage = previous;
    this.space(10);
    return this;
  }

  // Page footers are added at the end because only then do we know the page count.
  build() {
    const total = this.pages.length;
    const streams = this.pages.map((ops, i) => {
      const extra = [];
      const footerY = PAGE_H - this.margin + 6;
      extra.push(`${rgb(COLORS.line)} RG 0.6 w ${num(this.margin)} ${num(PAGE_H - footerY + 10)} m ${num(PAGE_W - this.margin)} ${num(PAGE_H - footerY + 10)} l S`);
      const f = (s, x, align) => {
        const w = textWidth(s, 8);
        const px = align === 'right' ? x - w : x;
        extra.push(`BT ${rgb(COLORS.muted)} rg /F1 8 Tf ${num(px)} ${num(PAGE_H - footerY - 4)} Td (${esc(s)}) Tj ET`);
      };
      f(fit(this.footer, this.contentWidth - 80, 8), this.margin, 'left');
      f(`Page ${i + 1} of ${total}`, PAGE_W - this.margin, 'right');
      return `${ops.join('\n')}\n${extra.join('\n')}`;
    });

    // Objects: 1 catalog, 2 pages, 3 Helvetica, 4 Helvetica-Bold, 5 info, then (page, content) pairs.
    const objs = [];
    const firstPage = 6;
    const kids = streams.map((_, i) => `${firstPage + i * 2} 0 R`).join(' ');
    objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objs[2] = `<< /Type /Pages /Kids [${kids}] /Count ${total} >>`;
    objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    const d = new Date();
    const p2 = (n) => String(n).padStart(2, '0');
    const stamp = `D:${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
    objs[5] = `<< /Title (${esc(toWinAnsi(this.title))}) /Producer (CareSync) /Creator (CareSync) /CreationDate (${stamp}) >>`;
    streams.forEach((content, i) => {
      const pageNo = firstPage + i * 2;
      objs[pageNo] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageNo + 1} 0 R >>`;
      objs[pageNo + 1] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
    });

    let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
    const offsets = [];
    for (let n = 1; n < objs.length; n += 1) {
      offsets[n] = out.length;
      out += `${n} 0 obj\n${objs[n]}\nendobj\n`;
    }
    const xref = out.length;
    out += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
    for (let n = 1; n < objs.length; n += 1) out += `${String(offsets[n]).padStart(10, '0')} 00000 n \n`;
    out += `trailer\n<< /Size ${objs.length} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

    // Every character is < 256, so this is a straight byte copy.
    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i += 1) bytes[i] = out.charCodeAt(i) & 0xff;
    return bytes;
  }
}
