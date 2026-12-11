// Sortier-Logik von Findus: reine Funktionen, ohne Zugriff auf das Handy.
// So lässt sie sich einfach testen.

const MONATE = [
  'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
];

// Reihenfolge ist wichtig: der erste Treffer gewinnt.
const REGELN = [
  { kategorie: 'Abrechnungen', woerter: ['abrechnung', 'gehalt', 'lohn', 'entgelt', 'verdienst', 'payslip', 'nebenkosten', 'jahresabrechnung'] },
  { kategorie: 'Rechnungen', woerter: ['rechnung', 'invoice', 'beleg', 'quittung', 'kassenbon', 'bestellung'] },
  { kategorie: 'Verträge', woerter: ['vertrag', 'kündigung', 'kuendigung', 'police', 'versicherung', 'mietvertrag'] },
  { kategorie: 'Bescheide und Ämter', woerter: ['bescheid', 'antrag', 'steuer', 'finanzamt', 'krankenkasse', 'rentenbescheid', 'rentenversicherung', 'bescheinigung'] },
  { kategorie: 'Gesundheit', woerter: ['arzt', 'befund', 'rezept', 'impf', 'krankschreibung', 'attest'] },
];

const BILD = ['jpg', 'jpeg', 'png', 'heic', 'webp', 'gif'];
const DOKUMENT = ['doc', 'docx', 'odt', 'txt', 'rtf', 'xls', 'xlsx', 'ods', 'csv', 'ppt', 'pptx'];

// Diese Dateien fasst Findus nie an (Downloads, die noch laufen).
const UNFERTIG = ['crdownload', 'part', 'tmp', 'download', 'pending', 'partial'];

function endung(name) {
  const i = name.lastIndexOf('.');
  return i < 0 ? '' : name.slice(i + 1).toLowerCase();
}

function istUnfertig(name) {
  return name.startsWith('.') || UNFERTIG.includes(endung(name));
}

// Gibt den Namen der Kategorie zurück, oder null, wenn Findus die Datei in Ruhe lassen soll.
function kategorie(name) {
  if (istUnfertig(name)) return null;
  const ext = endung(name);
  const klein = name.toLowerCase();

  if (ext === 'pdf' || DOKUMENT.includes(ext)) {
    for (const regel of REGELN) {
      if (regel.woerter.some((w) => klein.includes(w))) return regel.kategorie;
    }
    return ext === 'pdf' ? 'Weitere PDFs' : 'Dokumente';
  }
  if (BILD.includes(ext)) return 'Bilder';
  return null; // zum Beispiel APK, ZIP, Videos: bleiben, wo sie sind
}

// Ordner-Weg unter dem Findus-Ordner, zum Beispiel ['Abrechnungen', '2026', 'Dezember'].
function zielWeg(name, aenderungsZeit) {
  const kat = kategorie(name);
  if (!kat) return null;
  const d = new Date(aenderungsZeit);
  return [kat, String(d.getFullYear()), MONATE[d.getMonth()]];
}

// Gibt einen freien Dateinamen zurück, wenn es den Namen am Ziel schon gibt.
function freierName(name, vorhandene) {
  if (!vorhandene.includes(name)) return name;
  const i = name.lastIndexOf('.');
  const basis = i < 0 ? name : name.slice(0, i);
  const ext = i < 0 ? '' : name.slice(i);
  let n = 2;
  while (vorhandene.includes(`${basis} (${n})${ext}`)) n += 1;
  return `${basis} (${n})${ext}`;
}

// Text für die Anzeige: "Abrechnungen › 2026 › Dezember"
function ortText(weg) {
  return weg.join(' › ');
}

module.exports = { MONATE, kategorie, zielWeg, freierName, ortText, istUnfertig, endung };
