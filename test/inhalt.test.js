const test = require('node:test');
const assert = require('node:assert');
const { artAusText, datumAusText } = require('../src/inhalt');

const ABRECHNUNG = `Entgeltabrechnung
Abrechnungsmonat: September 2026
Personalnummer 12345 Steuerklasse 1
Brutto 3.000,00 Netto 2.100,00 Auszahlungsbetrag 2.100,00`;

const RECHNUNG = `Musterfirma GmbH
Rechnungsnummer 4711
Rechnungsdatum: 12.11.2026
Zwischensumme 100,00 MwSt 19,00 Gesamtbetrag 119,00 IBAN DE00 0000`;

test('Gehaltsabrechnung wird am Inhalt erkannt', () => {
  assert.deepStrictEqual(artAusText(ABRECHNUNG), { kategorie: 'Abrechnungen', titel: 'Gehaltsabrechnung' });
});

test('Rechnung wird am Inhalt erkannt', () => {
  assert.deepStrictEqual(artAusText(RECHNUNG), { kategorie: 'Rechnungen', titel: 'Rechnung' });
});

test('Bescheid und Arztunterlagen', () => {
  assert.strictEqual(artAusText('Steuerbescheid 2025 Finanzamt Aktenzeichen 123').kategorie, 'Bescheide und Ämter');
  assert.strictEqual(artAusText('Arbeitsunfähigkeitsbescheinigung des Patienten').kategorie, 'Gesundheit');
});

test('Unklarer oder leerer Text liefert nichts', () => {
  assert.strictEqual(artAusText(''), null);
  assert.strictEqual(artAusText(null), null);
  assert.strictEqual(artAusText('Hallo, hier ist ein Brief an Oma. Liebe Grüße'), null);
  assert.strictEqual(artAusText('Das Netto ist niedrig'), null); // ein schwaches Wort reicht nicht
});

test('Monat aus Abrechnungstext', () => {
  assert.deepStrictEqual(datumAusText(ABRECHNUNG), { jahr: 2026, monat: 8 });
  assert.deepStrictEqual(datumAusText('Abrechnungszeitraum 01.10.2026 - 31.10.2026 Brutto 1'), { jahr: 2026, monat: 9 });
  assert.deepStrictEqual(datumAusText('Abrechnungszeitraum: 08/2026'), { jahr: 2026, monat: 7 });
});

test('Monat aus dem Rechnungsdatum', () => {
  assert.deepStrictEqual(datumAusText(RECHNUNG), { jahr: 2026, monat: 10 });
});

test('Kein Datum im Text', () => {
  assert.strictEqual(datumAusText('Liebe Oma, danke für alles'), null);
  assert.strictEqual(datumAusText(''), null);
});
