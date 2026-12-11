const test = require('node:test');
const assert = require('node:assert');
const { kategorie, zielWeg, freierName, ortText, istUnfertig } = require('../src/sorter');

test('Abrechnung wird erkannt', () => {
  assert.strictEqual(kategorie('Gehaltsabrechnung_11_2026.pdf'), 'Abrechnungen');
  assert.strictEqual(kategorie('ENTGELTABRECHNUNG.PDF'), 'Abrechnungen');
});

test('Rechnung, Vertrag, Bescheid, Gesundheit', () => {
  assert.strictEqual(kategorie('Rechnung 4711.pdf'), 'Rechnungen');
  assert.strictEqual(kategorie('Mietvertrag.pdf'), 'Verträge');
  assert.strictEqual(kategorie('Steuerbescheid.pdf'), 'Bescheide und Ämter');
  assert.strictEqual(kategorie('Arztbrief.pdf'), 'Gesundheit');
});

test('Abrechnung gewinnt vor Rechnung', () => {
  assert.strictEqual(kategorie('Abrechnung_Rechnung.pdf'), 'Abrechnungen');
});

test('Unbekannte PDFs, Bilder und Dokumente', () => {
  assert.strictEqual(kategorie('doc123.pdf'), 'Weitere PDFs');
  assert.strictEqual(kategorie('foto.JPG'), 'Bilder');
  assert.strictEqual(kategorie('Brief.docx'), 'Dokumente');
});

test('Andere Dateien und unfertige Downloads bleiben liegen', () => {
  assert.strictEqual(kategorie('spiel.apk'), null);
  assert.strictEqual(kategorie('film.mp4'), null);
  assert.strictEqual(kategorie('Rechnung.pdf.crdownload'), null);
  assert.strictEqual(kategorie('.pending-123-Rechnung.pdf'), null);
  assert.strictEqual(istUnfertig('x.tmp'), true);
  assert.strictEqual(kategorie('ohne-endung'), null);
});

test('Zielweg mit Jahr und Monat', () => {
  const weg = zielWeg('Rechnung.pdf', new Date(2026, 11, 12).getTime());
  assert.deepStrictEqual(weg, ['Rechnungen', '2026', 'Dezember']);
  assert.strictEqual(ortText(weg), 'Rechnungen › 2026 › Dezember');
  assert.strictEqual(zielWeg('film.mp4', Date.now()), null);
});

test('Freier Name bei doppelten Dateien', () => {
  assert.strictEqual(freierName('a.pdf', []), 'a.pdf');
  assert.strictEqual(freierName('a.pdf', ['a.pdf']), 'a (2).pdf');
  assert.strictEqual(freierName('a.pdf', ['a.pdf', 'a (2).pdf']), 'a (3).pdf');
  assert.strictEqual(freierName('a', ['a']), 'a (2)');
});

test('Kurze Wörter lösen keinen falschen Treffer aus', () => {
  assert.strictEqual(kategorie('Gesamt.pdf'), 'Weitere PDFs');
  assert.strictEqual(kategorie('Bau_Plan.pdf'), 'Weitere PDFs');
});
