const test = require('node:test');
const assert = require('node:assert');
const { artAusText, datumAusText, textTitel } = require('../src/inhalt');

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

const ANLEITUNG = `CarPal
Quick User Guide
Full System Diagnosis
Thank you for purchasing the TOPDON CarPal. This quick user guide will walk you through the basic setup.
Download & Install the APP
Please go to the App Store or Google Play and search for the CarPal`;

test('Anleitung wird erkannt', () => {
  assert.deepStrictEqual(artAusText(ANLEITUNG), { kategorie: 'Anleitungen', titel: 'Anleitung' });
  assert.strictEqual(artAusText('Bedienungsanleitung für den Toaster. Sicherheitshinweise beachten.').kategorie, 'Anleitungen');
});

test('Titel aus den ersten Zeilen', () => {
  assert.strictEqual(textTitel(ANLEITUNG), 'CarPal - Quick User Guide');
  assert.strictEqual(textTitel('12\n34\n\n  \nBrief an Oma\nLiebe Oma'), 'Brief an Oma - Liebe Oma');
  assert.strictEqual(textTitel('123 456\n--'), null);
  assert.strictEqual(textTitel(''), null);
  assert.ok(textTitel('a'.repeat(5) + ' ' + 'b'.repeat(200)).length <= 100);
});
