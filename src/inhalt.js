// Erkennt aus dem Text einer PDF, was für ein Dokument es ist und aus welchem Monat.
// Reine Funktionen ohne Zugriff auf das Handy, deshalb gut testbar.
// Der Text selbst kommt später aus der PDF (Teil des nächsten Schritts).

const { datumAusName } = require('./sorter');

// Jede Gruppe: Kategorie, Anzeigename, starke Wörter (3 Punkte), schwache Wörter (1 Punkt).
const ARTEN = [
  {
    kategorie: 'Abrechnungen',
    titel: 'Gehaltsabrechnung',
    stark: ['entgeltabrechnung', 'gehaltsabrechnung', 'lohnabrechnung', 'verdienstabrechnung', 'abrechnung der bezüge', 'auszahlungsbetrag'],
    schwach: ['brutto', 'netto', 'steuerklasse', 'sozialversicherung', 'lohnsteuer', 'krankenversicherung', 'rentenversicherung', 'personalnummer'],
  },
  {
    kategorie: 'Rechnungen',
    titel: 'Rechnung',
    stark: ['rechnungsnummer', 'rechnungsdatum', 'rechnung nr', 'rechnungs-nr', 'invoice', 'zahlbar bis', 'zahlungsziel'],
    schwach: ['umsatzsteuer', 'mwst', 'ust-id', 'gesamtbetrag', 'zwischensumme', 'bankverbindung', 'iban'],
  },
  {
    kategorie: 'Verträge',
    titel: 'Vertrag',
    stark: ['vertragsnummer', 'kündigungsfrist', 'vertragslaufzeit', 'vertrag zwischen', 'versicherungsschein', 'police nr'],
    schwach: ['vertrag', 'laufzeit', 'kündigung', 'vertragspartner'],
  },
  {
    kategorie: 'Bescheide und Ämter',
    titel: 'Bescheid',
    stark: ['bescheid', 'rechtsbehelfsbelehrung', 'aktenzeichen', 'finanzamt', 'steuernummer'],
    schwach: ['widerspruch', 'bescheinigung', 'antrag', 'behörde', 'amt'],
  },
  {
    kategorie: 'Anleitungen',
    titel: 'Anleitung',
    stark: ['bedienungsanleitung', 'user guide', 'user manual', 'quick start', 'kurzanleitung', 'gebrauchsanweisung', 'installationsanleitung', 'benutzerhandbuch', 'handbuch', 'instruction manual', "owner's manual", 'montageanleitung'],
    schwach: ['anleitung', 'manual', 'warranty', 'garantie', 'sicherheitshinweise', 'safety instructions', 'troubleshooting', 'warning'],
  },
  {
    kategorie: 'Gesundheit',
    titel: 'Arztunterlagen',
    stark: ['arbeitsunfähigkeitsbescheinigung', 'krankschreibung', 'arztbrief', 'befundbericht', 'diagnose', 'rezept'],
    schwach: ['patient', 'praxis', 'medikament', 'behandlung', 'krankenkasse'],
  },
];

const MINDEST_PUNKTE = 3;

function zaehle(text, woerter, punkte) {
  let summe = 0;
  for (const w of woerter) if (text.includes(w)) summe += punkte;
  return summe;
}

// Gibt { kategorie, titel } zurück oder null, wenn der Text nicht eindeutig genug ist.
function artAusText(text) {
  if (!text) return null;
  const klein = text.toLowerCase();
  let beste = null;
  let bestePunkte = 0;
  for (const art of ARTEN) {
    const punkte = zaehle(klein, art.stark, 3) + zaehle(klein, art.schwach, 1);
    if (punkte > bestePunkte) {
      bestePunkte = punkte;
      beste = art;
    }
  }
  if (!beste || bestePunkte < MINDEST_PUNKTE) return null;
  return { kategorie: beste.kategorie, titel: beste.titel };
}

function jahrOk(jahr) {
  return jahr >= 2000 && jahr <= new Date().getFullYear() + 1;
}

// Sucht den Monat, um den es im Dokument geht.
// Reihenfolge: nach Stichwörtern wie "Abrechnungszeitraum", dann das Datum "TT.MM.JJJJ" nach "Rechnungsdatum", dann der Anfang des Textes.
function datumAusText(text) {
  if (!text) return null;
  const klein = text.toLowerCase();

  const stichworte = ['abrechnungszeitraum', 'abrechnungsmonat', 'abrechnung für', 'abrechnung fuer', 'lohnmonat', 'zeitraum', 'entgeltabrechnung'];
  for (const wort of stichworte) {
    const i = klein.indexOf(wort);
    if (i < 0) continue;
    const ausschnitt = klein.slice(i, i + 120);
    const ausName = datumAusName(ausschnitt);
    if (ausName) return ausName;
    // "01.09.2026 - 30.09.2026": der Monat des letzten Datums zählt
    const daten = [...ausschnitt.matchAll(/(\d{1,2})\.(\d{1,2})\.(20\d{2})/g)];
    if (daten.length > 0) {
      const d = daten[daten.length - 1];
      const monat = Number(d[2]) - 1;
      const jahr = Number(d[3]);
      if (monat >= 0 && monat <= 11 && jahrOk(jahr)) return { jahr, monat };
    }
    // "09/2026"
    const mj = ausschnitt.match(/(^|\D)(0?[1-9]|1[0-2])[/.-](20\d{2})(\D|$)/);
    if (mj && jahrOk(Number(mj[3]))) return { jahr: Number(mj[3]), monat: Number(mj[2]) - 1 };
  }

  for (const wort of ['rechnungsdatum', 'datum', 'ausstelldatum', 'ausgestellt am']) {
    const i = klein.indexOf(wort);
    if (i < 0) continue;
    const t = klein.slice(i, i + 60).match(/(\d{1,2})\.(\d{1,2})\.(20\d{2})/);
    if (t) {
      const monat = Number(t[2]) - 1;
      const jahr = Number(t[3]);
      if (monat >= 0 && monat <= 11 && jahrOk(jahr)) return { jahr, monat };
    }
  }

  return datumAusName(klein.slice(0, 2000));
}

// Macht aus den ersten Zeilen des Textes einen kurzen Titel, zum Beispiel "CarPal - Quick User Guide".
// Wird gebraucht, wenn die Art nicht erkannt wurde.
function textTitel(text) {
  if (!text) return null;
  const zeilen = text
    .split(/\r?\n/)
    .map((z) => z.replace(/\s+/g, ' ').trim())
    .filter((z) => z.length >= 3 && /[a-zäöüß]{3}/i.test(z));
  const genommen = [];
  for (const z of zeilen) {
    if (genommen.length >= 2) break;
    const kurz = z.slice(0, 45).trim();
    if (!genommen.includes(kurz)) genommen.push(kurz);
  }
  const titel = genommen.join(' - ').trim();
  return titel.length >= 3 ? titel : null;
}

module.exports = { artAusText, datumAusText, textTitel };
