// Schreibt Text und Korrekturen in ein PDF (reiner Programmtext, ohne Handy-Teil, darum mit Node testbar).
// Orte sind Anteile der Seite (0 bis 1), von oben links gerechnet.
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');

async function pdfInfo(bytes) {
  const doc = await PDFDocument.load(bytes);
  const seiten = doc.getPages().map((p) => {
    const b = p.getCropBox();
    return { w: b.width, h: b.height, gedreht: p.getRotation().angle % 360 !== 0 };
  });
  return { seiten };
}

async function pdfAnwenden(bytes, items) {
  const doc = await PDFDocument.load(bytes);
  const SCHRIFTEN = { Helvetica: StandardFonts.Helvetica, TimesRoman: StandardFonts.TimesRoman, Courier: StandardFonts.Courier };
  const geladen = {};
  const schriftFuer = async (name) => {
    const n = SCHRIFTEN[name] ? name : 'Helvetica';
    if (!geladen[n]) {
      const font = await doc.embedFont(SCHRIFTEN[n]);
      geladen[n] = { font, erlaubt: new Set(font.getCharacterSet()) };
    }
    return geladen[n];
  };
  // Zeichen, die die Standardschrift nicht kennt, werden zu "?". Umlaute und ß gehen.
  const sauberMit = (erlaubt, t) => Array.from(String(t).replace(/\s+/g, ' ').trim())
    .map((c) => (erlaubt.has(c.codePointAt(0)) ? c : '?'))
    .join('');
  const seiten = doc.getPages();
  for (const it of items) {
    const page = seiten[it.seite];
    if (!page) continue;
    const cb = page.getCropBox();
    const { font, erlaubt } = await schriftFuer(it.font);
    const text = sauberMit(erlaubt, it.text);
    if (!text) continue;
    if (it.typ === 'text') {
      const x = cb.x + it.fx * cb.width;
      const yOben = cb.y + cb.height - it.fy * cb.height;
      page.drawText(text, { x, y: yOben - it.size * 0.8, size: it.size, font, color: rgb(0, 0, 0) });
    } else if (it.typ === 'ersatz') {
      const x = cb.x + it.fx * cb.width;
      const w = it.fw * cb.width;
      const h = it.fh * cb.height;
      const y = cb.y + cb.height - (it.fy + it.fh) * cb.height;
      page.drawRectangle({ x, y, width: w, height: h, color: rgb(1, 1, 1) });
      let size = Math.max(6, h * 0.75);
      const breite = font.widthOfTextAtSize(text, size);
      if (breite > w * 1.5) size = Math.max(6, (size * w * 1.5) / breite);
      page.drawText(text, { x, y: y + (h - size * 0.7) / 2, size, font, color: rgb(0, 0, 0) });
    }
  }
  return doc.save({ useObjectStreams: false });
}

module.exports = { pdfInfo, pdfAnwenden };
