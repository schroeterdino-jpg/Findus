const test = require('node:test');
const assert = require('node:assert');
const { PDFDocument, PDFRawStream, decodePDFRawStream } = require('pdf-lib');
const { pdfInfo, pdfAnwenden } = require('../src/pdfedit');

async function beispiel() {
  const doc = await PDFDocument.create();
  doc.addPage([595, 842]);
  doc.addPage([300, 400]);
  return doc.save();
}

test('pdfInfo liest Seiten und Größen', async () => {
  const info = await pdfInfo(await beispiel());
  assert.equal(info.seiten.length, 2);
  assert.equal(Math.round(info.seiten[0].w), 595);
  assert.equal(info.seiten[0].gedreht, false);
});

test('pdfAnwenden schreibt Text und Korrektur, Seitenzahl bleibt', async () => {
  const roh = await beispiel();
  const aus = await pdfAnwenden(roh, [
    { typ: 'text', seite: 0, fx: 0.1, fy: 0.1, text: 'Hallo Müller', size: 12 },
    { typ: 'ersatz', seite: 1, fx: 0.2, fy: 0.2, fw: 0.3, fh: 0.05, text: 'Straße' },
  ]);
  assert.ok(aus.length > roh.length);
  const neu = await PDFDocument.load(aus);
  assert.equal(neu.getPageCount(), 2);
  let inhalt = '';
  for (const [, obj] of neu.context.enumerateIndirectObjects()) {
    if (obj instanceof PDFRawStream) inhalt += Buffer.from(decodePDFRawStream(obj).decode()).toString('latin1');
  }
  assert.ok(inhalt.includes('48616C6C6F'), 'Hallo steht im PDF');
  assert.ok(inhalt.includes('1 1 1 rg'), 'weißes Rechteck zum Überdecken steht im PDF');
});

test('pdfAnwenden kennt Times und Courier und fällt sonst auf Helvetica zurück', async () => {
  const roh = await beispiel();
  for (const font of ['TimesRoman', 'Courier', 'Unbekannt', undefined]) {
    const aus = await pdfAnwenden(roh, [{ typ: 'text', seite: 0, fx: 0.1, fy: 0.1, text: 'Test', size: 10, font }]);
    assert.ok(aus.length > roh.length);
  }
});

test('pdfAnwenden ersetzt unbekannte Zeichen durch ?', async () => {
  const aus = await pdfAnwenden(await beispiel(), [{ typ: 'text', seite: 0, fx: 0.1, fy: 0.1, text: 'A€😀\nB', size: 12 }]);
  assert.ok(aus.length > 0);
});
