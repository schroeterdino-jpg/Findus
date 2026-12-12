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
const VIDEO = ['mp4', 'mkv', 'mov', 'avi', 'webm', '3gp', 'm4v'];
const MUSIK = ['mp3', 'm4a', 'wav', 'ogg', 'flac', 'aac', 'opus', 'amr'];
const ARCHIV = ['zip', 'rar', '7z', 'tar', 'gz'];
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
  if (VIDEO.includes(ext)) return 'Videos';
  if (MUSIK.includes(ext)) return 'Musik';
  if (ext === 'apk') return 'Programme';
  if (ARCHIV.includes(ext)) return 'Archive';
  if (ext) return 'Sonstiges';
  return null; // ohne Endung: bleibt, wo es ist
}

// Sucht Monat und Jahr im Dateinamen, zum Beispiel "Abrechnung_September_2026.pdf"
// oder "Abrechnung_09_2026.pdf". Ein Jahr muss dabei sein, sonst ist es zu unsicher.
// Gibt { jahr, monat } (monat 0 bis 11) zurück, oder null.
const MONATSNAMEN = [
  ['januar'], ['februar'], ['märz', 'maerz'], ['april'], ['mai'], ['juni'],
  ['juli'], ['august'], ['september'], ['oktober'], ['november'], ['dezember'],
];

function jahrOk(jahr) {
  return jahr >= 2000 && jahr <= new Date().getFullYear() + 1;
}

function datumAusName(name) {
  const klein = name.toLowerCase();

  // 1. Monatsname und Jahr, zum Beispiel "september_2026"
  for (let m = 0; m < 12; m += 1) {
    for (const wort of MONATSNAMEN[m]) {
      const re = new RegExp(`(^|[^a-zäöüß])${wort}([^a-zäöüß0-9]*)(20\\d{2})(\\D|$)`);
      const treffer = klein.match(re);
      if (treffer && jahrOk(Number(treffer[3]))) return { jahr: Number(treffer[3]), monat: m };
    }
  }

  // 2. Zahlen: "09_2026", "09.2026" oder "2026-09"
  let t = klein.match(/(^|\D)(0?[1-9]|1[0-2])[._-](20\d{2})(\D|$)/);
  if (t && jahrOk(Number(t[3]))) return { jahr: Number(t[3]), monat: Number(t[2]) - 1 };
  t = klein.match(/(^|\D)(20\d{2})[._-](0?[1-9]|1[0-2])(\D|$)/);
  if (t && jahrOk(Number(t[2]))) return { jahr: Number(t[2]), monat: Number(t[3]) - 1 };
  return null;
}

// Ordner-Weg unter dem Findus-Ordner, zum Beispiel ['Abrechnungen', '2026', 'Dezember'].
// Monat und Jahr kommen aus dem Dateinamen, wenn dort welche stehen, sonst vom Datum der Datei.
function zielWeg(name, aenderungsZeit) {
  const kat = kategorie(name);
  if (!kat) return null;
  const aus = datumAusName(name);
  if (aus) return [kat, String(aus.jahr), MONATE[aus.monat]];
  const d = new Date(aenderungsZeit);
  return [kat, String(d.getFullYear()), MONATE[d.getMonth()]];
}

// Wie zielWeg, nutzt aber zusätzlich, was in der PDF steht.
// inhalt = { art: { kategorie, titel } oder null, datum: { jahr, monat } oder null }
// Regel: Ein eindeutiger Dateiname gewinnt vor dem Inhalt, der Inhalt gewinnt vor dem Datum der Datei.
function zielWegMitInhalt(name, aenderungsZeit, inhalt) {
  const katName = kategorie(name);
  if (!katName) return null;
  const kat = katName === 'Weitere PDFs' && inhalt && inhalt.art ? inhalt.art.kategorie : katName;
  const datum = datumAusName(name) || (inhalt && inhalt.datum) || null;
  if (datum) return [kat, String(datum.jahr), MONATE[datum.monat]];
  const d = new Date(aenderungsZeit);
  return [kat, String(d.getFullYear()), MONATE[d.getMonth()]];
}

// Verständlicher Titel für die Anzeige, zum Beispiel "Gehaltsabrechnung, September 2026".
// Bei Anleitungen oder unbekannten PDFs sind es die ersten Zeilen der PDF.
// Gibt null zurück, wenn der Inhalt nichts hergibt.
function anzeigeTitel(inhalt, weg) {
  if (!inhalt) return null;
  if (inhalt.art && inhalt.art.kategorie !== 'Anleitungen' && weg) return `${inhalt.art.titel}, ${weg[2]} ${weg[1]}`;
  return inhalt.textTitel || (inhalt.art ? inhalt.art.titel : null) || null;
}

// Ist der Dateiname nichtssagend, zum Beispiel "08fed0dab391ce54.pdf" oder "scan_0001.pdf"?
function nameSchlecht(name) {
  const i = name.lastIndexOf('.');
  const basis = (i < 0 ? name : name.slice(0, i)).toLowerCase();
  const buchstaben = (basis.match(/[a-zäöüß]/g) || []).length;
  if (/^(?=.*[0-9])[0-9a-f]{6,}$/.test(basis.replace(/[\s_-]/g, ''))) return true; // nur Zahlen und a-f
  if (/^(doc|scan|download|file|img|image|document|dokument|bild|pdf|unbenannt|untitled|vid|video|pxl|screenshot|aufnahme|recording|voice)[\s_-]*[0-9a-f]*$/.test(basis.replace(/[\s_-]/g, ''))) return true;
  return buchstaben < 3;
}

// Macht aus einem Titel einen gültigen Dateinamen, zum Beispiel "Gehaltsabrechnung September 2026.pdf".
function dateinameFuer(titel, ext) {
  let n = String(titel || '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/[,;]/g, '')
    .replace(/\s*[–—]\s*/g, ' - ')
    .replace(/\s+/g, ' ')
    .trim();
  if (n.length > 80) n = n.slice(0, 80).trim();
  if (!n) return null;
  return ext ? `${n}.${ext}` : n;
}

// Für Dateien ohne lesbaren Inhalt (Fotos, Videos, Aufnahmen) mit nichtssagendem Namen:
// ein Name aus Art und Datum, zum Beispiel "Foto 2026-12-12 09.27.jpg". Sonst null.
const ART_NAME = { Bilder: 'Foto', Videos: 'Video', Musik: 'Aufnahme', Dokumente: 'Dokument' };
function datumsName(name, aenderungsZeit) {
  const kat = kategorie(name);
  const wort = kat && ART_NAME[kat];
  if (!wort || !nameSchlecht(name)) return null;
  const d = new Date(aenderungsZeit);
  const z = (n) => String(n).padStart(2, '0');
  return `${wort} ${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}.${z(d.getMinutes())}.${endung(name)}`;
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

// Tag und Uhrzeit für die Anzeige, zum Beispiel "Sa 12.12.2026, 17:30 Uhr".
const WOCHENTAGE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
function datumUhrzeitText(zeit) {
  const d = new Date(zeit);
  if (Number.isNaN(d.getTime())) return '';
  const z = (n) => String(n).padStart(2, '0');
  return `${WOCHENTAGE[d.getDay()]} ${z(d.getDate())}.${z(d.getMonth() + 1)}.${d.getFullYear()}, ${z(d.getHours())}:${z(d.getMinutes())} Uhr`;
}

// Text für die Anzeige: "Abrechnungen › 2026 › Dezember"
function ortText(weg) {
  return weg.join(' › ');
}

// Welche Dateien könnte man löschen? Leere Dateien und Dateien, die über ein Jahr nicht angefasst wurden.
const JAHR_MS = 365 * 24 * 3600 * 1000;
function aufraeumGrund(datei, jetzt) {
  if (datei.groesse === 0) return 'Diese Datei ist komplett leer.';
  if (datei.zeit && jetzt - datei.zeit > JAHR_MS) return 'Diese Datei ist seit über einem Jahr unverändert.';
  return null;
}
function aufraeumVorschlaege(dateien, jetzt) {
  const liste = [];
  for (const d of dateien) {
    const grund = aufraeumGrund(d, jetzt);
    if (grund) liste.push({ ...d, grund });
  }
  // Leere zuerst, dann die ältesten
  return liste.sort((a, b) => (a.groesse === 0 ? 0 : 1) - (b.groesse === 0 ? 0 : 1) || a.zeit - b.zeit);
}

// Diese Ordner zeigt Findus nur an. Fotos, Musik und Systemordner sortiert es nicht um.
const NUR_ANSEHEN = ['dcim', 'pictures', 'movies', 'music', 'alarms', 'notifications', 'podcasts', 'ringtones', 'recordings', 'audiobooks', 'samsung', 'documents'];
function nurAnsehen(ordnerName) {
  return NUR_ANSEHEN.includes(String(ordnerName).toLowerCase());
}

// Was für ein Vorschaubild geht: 'bild' (Foto), 'pdf' oder null
function vorschauArt(name) {
  const e = endung(name);
  if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'bmp'].includes(e)) return 'bild';
  if (e === 'pdf') return 'pdf';
  return null;
}

// Sucht ein Wort im gelesenen Text einer Datei. Gibt ein kurzes Stück Text um die Fundstelle zurück oder null.
function textTreffer(text, wort) {
  const w = String(wort || '').trim().toLowerCase();
  if (!text || w.length < 2) return null;
  const i = text.toLowerCase().indexOf(w);
  if (i < 0) return null;
  const von = Math.max(0, i - 30);
  const bis = Math.min(text.length, i + w.length + 50);
  return `${von > 0 ? '…' : ''}${text.slice(von, bis)}${bis < text.length ? '…' : ''}`;
}

module.exports = { textTreffer, vorschauArt, nurAnsehen, aufraeumGrund, aufraeumVorschlaege, MONATE, datumUhrzeitText, datumsName, anzeigeTitel, dateinameFuer, datumAusName, nameSchlecht, kategorie, zielWeg, zielWegMitInhalt, freierName, ortText, istUnfertig, endung };
