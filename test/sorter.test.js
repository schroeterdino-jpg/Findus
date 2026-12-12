const test = require('node:test');
const assert = require('node:assert');
const { anzeigeTitel, dateinameFuer, datumAusName, nameSchlecht, kategorie, zielWeg, zielWegMitInhalt, datumsName, datumUhrzeitText, freierName, ortText, istUnfertig } = require('../src/sorter');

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
  assert.strictEqual(kategorie('spiel.apk'), 'Programme');
  assert.strictEqual(kategorie('film.mp4'), 'Videos');
  assert.strictEqual(kategorie('Rechnung.pdf.crdownload'), null);
  assert.strictEqual(kategorie('.pending-123-Rechnung.pdf'), null);
  assert.strictEqual(istUnfertig('x.tmp'), true);
  assert.strictEqual(kategorie('ohne-endung'), null);
});

test('Zielweg mit Jahr und Monat', () => {
  const weg = zielWeg('Rechnung.pdf', new Date(2026, 11, 12).getTime());
  assert.deepStrictEqual(weg, ['Rechnungen', '2026', 'Dezember']);
  assert.strictEqual(ortText(weg), 'Rechnungen › 2026 › Dezember');
  assert.strictEqual(zielWeg('film.mp4', Date.now())[0], 'Videos');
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

test('Monat und Jahr aus dem Dateinamen', () => {
  assert.deepStrictEqual(datumAusName('Abrechnungen AN ohne 0 Korrekturen_September_2026.pdf'), { jahr: 2026, monat: 8 });
  assert.deepStrictEqual(datumAusName('Abrechnung_09_2026.pdf'), { jahr: 2026, monat: 8 });
  assert.deepStrictEqual(datumAusName('Lohn 2025-03.pdf'), { jahr: 2025, monat: 2 });
  assert.deepStrictEqual(datumAusName('Abrechnung März 2025.pdf'), { jahr: 2025, monat: 2 });
  assert.deepStrictEqual(datumAusName('Rechnung_Mai-2024.pdf'), { jahr: 2024, monat: 4 });
});

test('Ohne Jahr oder bei unsicheren Namen wird nichts erraten', () => {
  assert.strictEqual(datumAusName('Abrechnung September.pdf'), null);
  assert.strictEqual(datumAusName('email_2026.pdf'), null);
  assert.strictEqual(datumAusName('Rechnung 4711.pdf'), null);
  assert.strictEqual(datumAusName('scan_13_2026.pdf'), null);
  assert.strictEqual(datumAusName('doc_2087_05.pdf'), null);
});

test('Zielweg nimmt den Monat aus dem Namen, sonst das Dateidatum', () => {
  const dez = new Date(2026, 11, 12).getTime();
  assert.deepStrictEqual(zielWeg('Abrechnung_September_2026.pdf', dez), ['Abrechnungen', '2026', 'September']);
  assert.deepStrictEqual(zielWeg('Abrechnung.pdf', dez), ['Abrechnungen', '2026', 'Dezember']);
});

test('Zielweg mit Inhalt: Nummern-PDF wird nach dem Text einsortiert', () => {
  const dez = new Date(2026, 11, 12).getTime();
  const inhalt = { art: { kategorie: 'Abrechnungen', titel: 'Gehaltsabrechnung' }, datum: { jahr: 2026, monat: 8 } };
  assert.deepStrictEqual(zielWegMitInhalt('84736251.pdf', dez, inhalt), ['Abrechnungen', '2026', 'September']);
  assert.strictEqual(anzeigeTitel(inhalt, ['Abrechnungen', '2026', 'September']), 'Gehaltsabrechnung, September 2026');
});

test('Zielweg mit Inhalt: Dateiname gewinnt, Inhalt ergänzt das Datum', () => {
  const dez = new Date(2026, 11, 12).getTime();
  const inhalt = { art: { kategorie: 'Rechnungen', titel: 'Rechnung' }, datum: { jahr: 2026, monat: 10 } };
  // Name sagt "Abrechnung": bleibt Abrechnung, Monat kommt aus dem Text
  assert.deepStrictEqual(zielWegMitInhalt('Abrechnung.pdf', dez, inhalt), ['Abrechnungen', '2026', 'November']);
  // Monat im Namen gewinnt vor dem Text
  assert.deepStrictEqual(zielWegMitInhalt('Abrechnung_Mai_2026.pdf', dez, inhalt), ['Abrechnungen', '2026', 'Mai']);
});

test('Zielweg mit Inhalt: ohne Inhalt wie vorher', () => {
  const dez = new Date(2026, 11, 12).getTime();
  assert.deepStrictEqual(zielWegMitInhalt('84736251.pdf', dez, null), ['Weitere PDFs', '2026', 'Dezember']);
  assert.strictEqual(zielWegMitInhalt('film.mp4', dez, null)[0], 'Videos');
  assert.strictEqual(anzeigeTitel(null, ['a', 'b', 'c']), null);
});

test('Nichtssagende Dateinamen werden erkannt', () => {
  assert.strictEqual(nameSchlecht('08fed0dab391ce54.pdf'), true);
  assert.strictEqual(nameSchlecht('84736251.pdf'), true);
  assert.strictEqual(nameSchlecht('scan_0001.pdf'), true);
  assert.strictEqual(nameSchlecht('Download.pdf'), true);
  assert.strictEqual(nameSchlecht('12.pdf'), true);
  assert.strictEqual(nameSchlecht('Gehaltsabrechnung_09_2026.pdf'), false);
  assert.strictEqual(nameSchlecht('Mietvertrag.pdf'), false);
  assert.strictEqual(nameSchlecht('Decade.pdf'), false);
  assert.strictEqual(nameSchlecht('Abrechnungen AN ohne 0 Korrekturen_September_2026.pdf'), false);
});

test('Dateiname aus Titel', () => {
  assert.strictEqual(dateinameFuer('Gehaltsabrechnung, September 2026', 'pdf'), 'Gehaltsabrechnung September 2026.pdf');
  assert.strictEqual(dateinameFuer('CarPal - Quick User Guide', 'pdf'), 'CarPal - Quick User Guide.pdf');
  assert.strictEqual(dateinameFuer('Brief: an/von "Oma"?', 'pdf'), 'Brief an von Oma.pdf');
  assert.strictEqual(dateinameFuer('   ', 'pdf'), null);
  assert.ok(dateinameFuer('x'.repeat(200), 'pdf').length <= 84);
});

test('Anzeigetitel bei Anleitung und unbekannter PDF', () => {
  const weg = ['Anleitungen', '2026', 'Dezember'];
  assert.strictEqual(anzeigeTitel({ art: { kategorie: 'Anleitungen', titel: 'Anleitung' }, datum: null, textTitel: 'CarPal - Quick User Guide' }, weg), 'CarPal - Quick User Guide');
  assert.strictEqual(anzeigeTitel({ art: null, datum: null, textTitel: 'Brief an Oma' }, ['Weitere PDFs', '2026', 'Dezember']), 'Brief an Oma');
  assert.strictEqual(anzeigeTitel({ art: null, datum: null, textTitel: null }, weg), null);
});

test('Weitere Arten und Namen aus dem Datum', () => {
  assert.strictEqual(kategorie('lied.mp3'), 'Musik');
  assert.strictEqual(kategorie('alles.zip'), 'Archive');
  assert.strictEqual(kategorie('seltsam.xyz'), 'Sonstiges');
  assert.strictEqual(kategorie('ohne-endung'), null);
  const t = new Date(2026, 11, 12, 9, 27).getTime();
  assert.strictEqual(datumsName('1000012345.jpg', t), 'Foto 2026-12-12 09.27.jpg');
  assert.strictEqual(datumsName('IMG_20261212_0927.jpg', t), 'Foto 2026-12-12 09.27.jpg');
  assert.strictEqual(datumsName('Urlaub am Strand.jpg', t), null);
  assert.strictEqual(datumsName('spiel.apk', t), null);
});

test('Tag und Uhrzeit für die Anzeige', () => {
  assert.strictEqual(datumUhrzeitText(new Date(2026, 11, 12, 17, 30).getTime()), 'Sa 12.12.2026, 17:30 Uhr');
  assert.strictEqual(datumUhrzeitText(new Date(2026, 0, 5, 7, 5).getTime()), 'Mo 05.01.2026, 07:05 Uhr');
  assert.strictEqual(datumUhrzeitText(NaN), '');
});

test('Aufräum-Vorschläge: leer und alt, leere zuerst', () => {
  const { aufraeumVorschlaege } = require('../src/sorter');
  const jetzt = Date.UTC(2026, 11, 12);
  const tag = 24 * 3600 * 1000;
  const liste = aufraeumVorschlaege([
    { name: 'neu.pdf', groesse: 100, zeit: jetzt - tag },
    { name: 'alt.pdf', groesse: 100, zeit: jetzt - 400 * tag },
    { name: 'leer.pdf', groesse: 0, zeit: jetzt - tag },
  ], jetzt);
  assert.deepEqual(liste.map((d) => d.name), ['leer.pdf', 'alt.pdf']);
});

test('Ordner nur ansehen: Fotos und Systemordner', () => {
  const { nurAnsehen } = require('../src/sorter');
  assert.equal(nurAnsehen('DCIM'), true);
  assert.equal(nurAnsehen('Pictures'), true);
  assert.equal(nurAnsehen('oma'), false);
  assert.equal(nurAnsehen('Sparkasse'), false);
});

test('Vorschau-Art: Foto, PDF, sonst nichts', () => {
  const { vorschauArt } = require('../src/sorter');
  assert.equal(vorschauArt('Foto.JPG'), 'bild');
  assert.equal(vorschauArt('a.pdf'), 'pdf');
  assert.equal(vorschauArt('a.docx'), null);
  assert.equal(vorschauArt('ohne'), null);
});

test('Textsuche: findet Wort mit Umfeld, ignoriert Groß- und Kleinschreibung', () => {
  const { textTreffer } = require('../src/sorter');
  const text = 'Rechnung der Telekom Deutschland GmbH für Dezember 2026 über 39,95 Euro';
  assert.ok(textTreffer(text, 'telekom').includes('Telekom'));
  assert.equal(textTreffer(text, 'vodafone'), null);
  assert.equal(textTreffer(text, 'a'), null);
  assert.equal(textTreffer('', 'telekom'), null);
});
