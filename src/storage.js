// Zugriff auf Dateien des Handys für Findus.
import { Directory, File, Paths } from 'expo-file-system';
import { getContentUriAsync } from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as IntentLauncher from 'expo-intent-launcher';
import { extractTextFromPage, isAvailable as pdfLesenMoeglich } from 'expo-pdf-text-extract';
import { vorschauArt, nurAnsehen, ortText, anzeigeTitel, dateinameFuer, datumsName, endung, freierName, kategorie, nameSchlecht, zielWegMitInhalt } from './sorter';
import { extractTextFromImage } from 'expo-text-extractor';
import PdfThumbnail from 'react-native-pdf-thumbnail';
import { artAusText, datumAusText, textTitel } from './inhalt';

export const DOWNLOAD_URI = 'file:///storage/emulated/0/Download';
export const FINDUS_URI = 'file:///storage/emulated/0/Documents/Findus';
const WURZEL_URI = 'file:///storage/emulated/0';
const FINDUS_WEG = ['Documents', 'Findus'];
const LOG_NAME = 'findus-verlauf.json';
const MIN_ALTER_MS = 60 * 1000; // Dateien jünger als 1 Minute werden noch nicht angefasst
const TITEL_NAME = 'findus-titel.json';
const MAX_PDF_BYTES = 15 * 1024 * 1024; // größere PDFs werden nicht gelesen (dauert zu lange)
const MAX_NACHSORTIEREN = 25; // so viele alte PDFs pro Durchgang werden nachträglich gelesen
const INDEX_VERSION = 8; // erhöhen, wenn alle PDFs noch einmal gelesen werden sollen

const MIME = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', heic: 'image/heic',
  webp: 'image/webp', gif: 'image/gif',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  txt: 'text/plain',
};

export function mimeFuer(name) {
  const i = name.lastIndexOf('.');
  const ext = i < 0 ? '' : name.slice(i + 1).toLowerCase();
  return MIME[ext] || '*/*';
}

function zeitVon(datei) {
  const t = datei.lastModified ?? datei.modificationTime;
  if (!t) return Date.now();
  return t < 1e12 ? t * 1000 : t; // Sekunden in Millisekunden umrechnen
}

let letzterFehlerText = '';
export function letzterFehler() {
  return letzterFehlerText;
}
function fehlerMerken(e) {
  letzterFehlerText = String(e?.message || e);
}

// Expo erlaubt "Ordner anlegen" nur in schon vorhandenen Ordnern.
// Deshalb gehen wir Schritt für Schritt: vorhandenen Unterordner nehmen, sonst neu anlegen.
function unterordner(eltern, name) {
  const vorhanden = eltern.list().find((e) => e instanceof Directory && e.name === name);
  return vorhanden || eltern.createDirectory(name);
}

function ordnerSicher(weg) {
  let dir = new Directory(WURZEL_URI);
  for (const teil of weg) dir = unterordner(dir, teil);
  return dir;
}

// Prüft, ob Findus auf Download-Ordner und Zielordner zugreifen darf.
export function zugriffOk() {
  try {
    new Directory(DOWNLOAD_URI).list();
    ordnerSicher(FINDUS_WEG);
    lesenTesten();
    letzterFehlerText = '';
    return true;
  } catch (e) {
    fehlerMerken(e);
    return false;
  }
}

// Ordner anlegen und auflisten geht manchmal auch ohne die große Erlaubnis. Eine Datei lesen geht nur mit ihr.
// Darum probieren wir, aus einer Datei im Findus-Ordner ein Byte zu lesen. Nur eine fehlende Erlaubnis zählt als Fehler.
function lesenTesten() {
  const liste = [];
  dateienIn(new Directory(FINDUS_URI), liste);
  const datei = liste[0];
  if (!datei) {
    // Ohne die große Erlaubnis zeigt Android einen leeren Ordner, statt einen Fehler zu melden.
    // Wenn Findus früher schon Dateien einsortiert hat, der Ordner jetzt aber leer wirkt, fehlt die Erlaubnis.
    if (verlaufLesen().length > 0) throw new Error('Findus-Ordner wirkt leer, obwohl dort Dateien sein müssten (Erlaubnis fehlt?)');
    return;
  }
  let griff = null;
  try {
    griff = datei.open();
    griff.readBytes(1);
  } catch (e) {
    if (/permission|erlaubnis|denied/i.test(String(e?.message || e))) throw e;
  } finally {
    try {
      if (griff) griff.close();
    } catch (e) {
      // schließen ist nicht wichtig
    }
  }
}

// ---------- Verlauf ("Neu hinzugekommen") ----------

function verlaufDatei() {
  return new File(Paths.document, LOG_NAME);
}

export function verlaufLesen() {
  try {
    const f = verlaufDatei();
    if (!f.exists) return [];
    const liste = JSON.parse(f.textSync());
    return Array.isArray(liste) ? liste : [];
  } catch (e) {
    return [];
  }
}

function verlaufSchreiben(liste) {
  try {
    const f = verlaufDatei();
    if (!f.exists) f.create();
    f.writeSync(JSON.stringify(liste.slice(0, 200)));
  } catch (e) {
    // Verlauf ist nur Komfort, ein Fehler darf das Sortieren nicht stoppen
  }
}

// ---------- Merkzettel ----------
// Merkt sich pro Datei den verständlichen Titel, den früheren Namen und welche PDFs schon gelesen wurden.

function indexLesen() {
  const leer = { titel: {}, original: {}, text: {}, geprueft: [], hinweis: '' };
  try {
    const f = new File(Paths.document, TITEL_NAME);
    if (!f.exists) return leer;
    const x = JSON.parse(f.textSync());
    return {
      titel: x.titel || {},
      original: x.original || {},
      text: x.text || {},
      hinweis: typeof x.hinweis === 'string' ? x.hinweis : '',
      geprueft: x.v === INDEX_VERSION && Array.isArray(x.geprueft) ? x.geprueft : [],
    };
  } catch (e) {
    return leer;
  }
}

function indexSchreiben(idx) {
  try {
    const f = new File(Paths.document, TITEL_NAME);
    if (!f.exists) f.create();
    f.writeSync(JSON.stringify({ v: INDEX_VERSION, titel: idx.titel, original: idx.original, text: idx.text || {}, hinweis: idx.hinweis || '', geprueft: idx.geprueft.slice(-2000) }));
  } catch (e) {
    // nur Komfort
  }
}

// ---------- PDF lesen ----------

// Liest die erste Seite einer PDF: erkennt Art und Monat und merkt sich die ersten Zeilen als Titel.
// Gibt null zurück, wenn auch die Texterkennung nichts findet.
let letzterPdfFehlerText = '';
let statusRueckruf = null;
function status(text) {
  try {
    if (statusRueckruf) statusRueckruf(text);
  } catch (e) {
    // nur Anzeige
  }
}
export function letzterPdfFehler() {
  return letzterPdfFehlerText;
}

// Für PDFs, die nur aus Bildern bestehen: erste Seite als Bild, dann Texterkennung auf dem Handy.
function mitZeitlimit(versprechen, sekunden, text) {
  let timer;
  const limit = new Promise((_, nein) => {
    timer = setTimeout(() => nein(new Error(text)), sekunden * 1000);
  });
  return Promise.race([versprechen, limit]).finally(() => clearTimeout(timer));
}

const GENUG_ZEICHEN = 40; // so viel Text reicht, um die PDF zu verstehen
const MAX_SEITEN = 3; // Titelseiten bestehen oft nur aus einem Logo, deshalb bis zu 3 Seiten

// Für PDFs, die nur aus Bildern bestehen: Seiten als Bild, dann Texterkennung auf dem Handy.
// Gibt { text, zeichen } zurück; text ist null bei einem Fehler.
async function textPerErkennung(datei) {
  let text = '';
  for (let seite = 0; seite < MAX_SEITEN; seite += 1) {
    let bild = null;
    let schritt = 'Bild machen';
    try {
      status(`Mache Bild von Seite ${seite + 1}: ${datei.name}`);
      const b = await mitZeitlimit(PdfThumbnail.generate(entschluesseln(datei.uri).replace('file://', ''), seite, { quality: 90, maxWidth: 1600, maxHeight: 2400 }), 30, 'Seite als Bild machen dauerte zu lange');
      bild = b.uri;
      schritt = 'Text erkennen';
      status(`Erkenne Text auf Seite ${seite + 1}: ${datei.name}`);
      const bloecke = await mitZeitlimit(extractTextFromImage(bild.replace('file://', '')), 30, 'Texterkennung dauerte zu lange');
      text += `${(bloecke || []).join('\n')}\n`;
    } catch (e) {
      if (seite === 0) {
        letzterPdfFehlerText = `Texterkennung (${schritt}): ${String(e?.message || e)}`;
        return null;
      }
      break; // weniger Seiten als gedacht
    } finally {
      try {
        if (bild) new File(bild).delete();
      } catch (e) {
        // aufräumen im Zwischenspeicher ist nicht wichtig
      }
    }
    if (text.trim().length >= GENUG_ZEICHEN) break;
  }
  return text;
}

// Text aus den ersten Seiten, wenn die PDF echten Text enthält.
async function textDirekt(datei) {
  if (datei.size > MAX_PDF_BYTES) return '';
  let text = '';
  for (let seite = 1; seite <= MAX_SEITEN; seite += 1) {
    try {
      const t = await mitZeitlimit(extractTextFromPage(entschluesseln(datei.uri), seite), 30, 'PDF-Text lesen dauerte zu lange');
      text += `${t || ''}\n`;
    } catch (e) {
      if (seite === 1) throw e;
      break;
    }
    if (text.trim().length >= GENUG_ZEICHEN) break;
  }
  return text;
}

async function pdfInhalt(datei) {
  status(`Lese: ${datei.name}`);
  if (endung(datei.name) !== 'pdf') return null;
  try {
    if (!pdfLesenMoeglich()) {
      letzterPdfFehlerText = 'PDF-Leser ist nicht verfügbar';
      return null;
    }
    let text = await textDirekt(datei);
    const direkt = text.trim().length;
    let erkannt = 0;
    if (direkt < 20) {
      const t = await textPerErkennung(datei);
      if (t === null) return null;
      text = t;
      erkannt = t.trim().length;
    }
    if (text.trim().length < 20) {
      letzterPdfFehlerText = `Kein Text erkannt in ${datei.name} (gelesen: ${direkt} Zeichen, Erkennung: ${erkannt} Zeichen)`;
      return null;
    }
    const art = artAusText(text);
    return { art, datum: art ? datumAusText(text) : null, textTitel: textTitel(text), text: text.replace(/\s+/g, ' ').trim().slice(0, 1500) };
  } catch (e) {
    letzterPdfFehlerText = String(e?.message || e);
    return null;
  }
}

// Neuer Dateiname aus dem Titel, aber nur wenn der alte nichtssagend ist.
function wunschName(name, titel) {
  if (!titel || !nameSchlecht(name)) return null;
  return dateinameFuer(titel, endung(name));
}

// ---------- Aufräumen ----------

function nachbarnVon(datei) {
  return datei.parentDirectory.list().filter((e) => e.uri !== datei.uri).map((e) => e.name);
}

// Verschiebt eine Datei in den Zielordner (legt ihn bei Bedarf an), gibt ihr auf Wunsch einen neuen Namen
// und gibt Name und neuen Ort zurück.
async function einsortieren(eintrag, weg, neuerWunschName) {
  const zielOrdner = ordnerSicher([...FINDUS_WEG, ...weg]);
  const belegt = [...zielOrdner.list().map((e) => e.name), ...nachbarnVon(eintrag)];
  const neuerName = freierName(neuerWunschName || eintrag.name, belegt);
  if (neuerName !== eintrag.name) eintrag.rename(neuerName);
  try {
    await eintrag.move(zielOrdner);
  } catch (e) {
    // Zweiter Weg: kopieren und danach das Original löschen
    await eintrag.copy(zielOrdner);
    eintrag.delete();
  }
  return { name: neuerName, uri: new File(zielOrdner, neuerName).uri };
}

function entschluesseln(text) {
  try {
    return decodeURIComponent(text);
  } catch (e) {
    return text;
  }
}

function dateienIn(dir, liste) {
  let eintraege = [];
  try {
    eintraege = dir.list();
  } catch (e) {
    return;
  }
  for (const e of eintraege) {
    if (e instanceof Directory) dateienIn(e, liste);
    else if (e instanceof File) liste.push(e);
  }
}

// Liest die Datei, sucht Ziel und Namen, verschiebt sie und gibt den Eintrag für den Verlauf zurück.
async function eineDateiSortieren(eintrag, idx, jetzt, nummer, vorherOrt) {
  const name = eintrag.name;
  const zeit = zeitVon(eintrag);
  const inhalt = await pdfInhalt(eintrag);
  const weg = zielWegMitInhalt(name, zeit, inhalt);
  const titel = anzeigeTitel(inhalt, weg);
  const ziel = await einsortieren(eintrag, weg, wunschName(name, titel) || datumsName(name, zeit));
  if (titel) idx.titel[ziel.uri] = titel;
  if (inhalt && inhalt.text) idx.text[ziel.uri] = inhalt.text;
  if (ziel.name !== name) idx.original[ziel.uri] = name;
  idx.geprueft.push(ziel.uri);
  return { id: `${jetzt}-${nummer}-${ziel.name}`, name: ziel.name, weg, uri: ziel.uri, zeit: jetzt, dateiZeit: zeit, titel, original: ziel.name !== name ? name : null, vorherOrt };
}

// Sortiert alle passenden Dateien aus Downloads in den Findus-Ordner (mit sinnvollem Namen, wenn der alte
// nichtssagend ist) und schaut danach alte PDFs im Findus-Ordner einmal an.
// Gibt zurück, was verschoben wurde und was nicht geklappt hat.
export async function aufraeumen(rueckruf) {
  statusRueckruf = rueckruf || null;
  const verschoben = [];
  let fehler = 0;
  letzterPdfFehlerText = '';
  let fehlerGemerkt = '';
  const idx = indexLesen();
  const jetzt = Date.now();

  // 1. Neue Dateien aus Downloads
  for (const eintrag of new Directory(DOWNLOAD_URI).list()) {
    if (!(eintrag instanceof File)) continue;
    const name = eintrag.name;
    if (!kategorie(name)) continue;
    const zeit = zeitVon(eintrag);
    if (jetzt - zeit < MIN_ALTER_MS) continue;

    try {
      verschoben.push(await eineDateiSortieren(eintrag, idx, jetzt, verschoben.length, null));
    } catch (e) {
      fehler += 1;
      fehlerMerken(e);
    }
  }

  // 2. Alte PDFs im Findus-Ordner, die noch nie gelesen wurden (jede nur einmal)
  try {
    const wurzel = new Directory(FINDUS_URI);
    if (wurzel.exists) {
      const kandidaten = [];
      dateienIn(wurzel, kandidaten);
      let geprueftJetzt = 0;
      for (const datei of kandidaten) {
        if (geprueftJetzt >= MAX_NACHSORTIEREN) break;
        if (endung(datei.name) !== 'pdf' || idx.geprueft.includes(datei.uri)) continue;
        geprueftJetzt += 1;
        letzterPdfFehlerText = '';
        const inhalt = await pdfInhalt(datei);
        const hatFehler = letzterPdfFehlerText !== '' && !letzterPdfFehlerText.startsWith('Kein Text');
        if (!inhalt) {
          // Bei einem Fehler später noch einmal versuchen, sonst nie wieder anschauen.
          if (!hatFehler) idx.geprueft.push(datei.uri);
          if (letzterPdfFehlerText) fehlerGemerkt = letzterPdfFehlerText;
          continue;
        }
        idx.geprueft.push(datei.uri);

        const alterName = datei.name;
        const aktuell = entschluesseln(datei.uri.slice(FINDUS_URI.length + 1)).split('/').slice(0, -1);
        let weg = aktuell;
        // Verschoben wird nur aus "Weitere PDFs". Was schon in einem anderen Ordner liegt, bleibt dort.
        if (aktuell[0] === 'Weitere PDFs') {
          const neu = zielWegMitInhalt(alterName, zeitVon(datei), inhalt);
          if (neu && neu[0] !== 'Weitere PDFs') weg = neu;
        }
        const titel = anzeigeTitel(inhalt, weg.length === 3 ? weg : null);
        const neuerWunsch = wunschName(alterName, titel);
        const umziehen = weg.join('/') !== aktuell.join('/');

        try {
          let uri = datei.uri;
          let name = alterName;
          if (umziehen) {
            const z = await einsortieren(datei, weg, neuerWunsch);
            uri = z.uri;
            name = z.name;
          } else if (neuerWunsch) {
            name = freierName(neuerWunsch, nachbarnVon(datei));
            datei.rename(name);
            uri = datei.uri;
          }
          if (titel) idx.titel[uri] = titel;
          if (inhalt.text) idx.text[uri] = inhalt.text;
          if (name !== alterName) idx.original[uri] = alterName;
          idx.geprueft.push(uri);
          if (umziehen || name !== alterName) {
            verschoben.push({ id: `${jetzt}-n${verschoben.length}-${name}`, name, weg, uri, zeit: jetzt, dateiZeit: zeitVon(datei), titel, original: name !== alterName ? alterName : null });
          }
        } catch (e) {
          fehler += 1;
          fehlerMerken(e);
        }
      }
    }
  } catch (e) {
    fehlerMerken(e);
    fehlerGemerkt = fehlerGemerkt || `Nachsortieren: ${String(e?.message || e)}`;
  }

  status('');
  statusRueckruf = null;
  if (fehlerGemerkt) idx.hinweis = fehlerGemerkt;
  else if (letzterPdfFehlerText) idx.hinweis = letzterPdfFehlerText;
  else if (verschoben.length > 0) idx.hinweis = '';
  indexSchreiben(idx);
  if (verschoben.length > 0) {
    verlaufSchreiben([...verschoben.slice().reverse(), ...verlaufLesen()]);
  }
  return { verschoben, fehler, pdfFehler: fehlerGemerkt || letzterPdfFehlerText || idx.hinweis };
}

// ---------- Alle Dateien im Findus-Ordner ----------

let letzterListenFehlerText = '';
export function letzterListenFehler() {
  return letzterListenFehlerText;
}

function sammeln(dir, weg, ergebnis, idx) {
  let eintraege = [];
  try {
    eintraege = dir.list();
  } catch (e) {
    letzterListenFehlerText = `Ordner ${weg.join('/') || 'Findus'} lesen: ${String(e?.message || e)}`;
    return;
  }
  for (const e of eintraege) {
    try {
      if (e instanceof Directory) sammeln(e, [...weg, e.name], ergebnis, idx);
      else if (e instanceof File) {
        let groesse = 0;
        try {
          groesse = e.size;
        } catch (x) {
          // Größe ist nur Zusatz
        }
        ergebnis.push({ name: e.name, weg, uri: e.uri, zeit: zeitVon(e), groesse, titel: idx.titel[e.uri] || null, original: idx.original[e.uri] || null, text: idx.text[e.uri] || '' });
      }
    } catch (x) {
      letzterListenFehlerText = `Datei ${e && e.name}: ${String(x?.message || x)}`;
    }
  }
}

export function alleDateien() {
  letzterListenFehlerText = '';
  const ergebnis = [];
  const wurzel = new Directory(FINDUS_URI);
  if (!wurzel.exists) {
    letzterListenFehlerText = 'Der Ordner Documents/Findus wurde nicht gefunden';
    return ergebnis;
  }
  sammeln(wurzel, [], ergebnis, indexLesen());
  ergebnis.sort((a, b) => b.zeit - a.zeit);
  return ergebnis;
}

// ---------- Eigene Ordner auf dem Handy ----------

const MAX_ORDNER_DATEIEN = 2000;

// Sammelt alle Dateien unter einem Ordner (ohne den Findus-Ordner und ohne Android-Daten).
function dateienMitWeg(dir, weg, liste) {
  if (liste.length >= MAX_ORDNER_DATEIEN) return;
  let eintraege = [];
  try {
    eintraege = dir.list();
  } catch (e) {
    return;
  }
  for (const e of eintraege) {
    if (liste.length >= MAX_ORDNER_DATEIEN) return;
    if (e instanceof Directory) {
      if (e.name === 'Findus' || e.name.startsWith('.')) continue;
      dateienMitWeg(e, [...weg, e.name], liste);
    } else if (e instanceof File) {
      liste.push({ datei: e, weg });
    }
  }
}

// Alle Ordner im Hauptspeicher, die Findus nicht selbst verwaltet, mit Anzahl der Dateien.
export function ordnerAufHandy() {
  const ergebnis = [];
  for (const e of new Directory(WURZEL_URI).list()) {
    if (!(e instanceof Directory)) continue;
    if (e.name.startsWith('.') || e.name === 'Android' || e.name === 'Download') continue;
    const liste = [];
    dateienMitWeg(e, [e.name], liste);
    ergebnis.push({ name: e.name, anzahl: liste.length, viele: liste.length >= MAX_ORDNER_DATEIEN, nurAnsehen: nurAnsehen(e.name) });
  }
  return ergebnis.sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

// Alle Dateien in einem Ordner (mit Unterordnern) für die Anzeige.
export function dateienImOrdner(ordnerName) {
  const liste = [];
  dateienMitWeg(new Directory(`${WURZEL_URI}/${ordnerName}`), [ordnerName], liste);
  return liste
    .map(({ datei, weg }) => {
      let groesse = 0;
      try {
        groesse = datei.size;
      } catch (x) {
        // Größe ist nur Zusatz
      }
      return { name: datei.name, weg, uri: datei.uri, zeit: zeitVon(datei), groesse };
    })
    .sort((a, b) => b.zeit - a.zeit);
}

// Sortiert die passenden Dateien eines eigenen Ordners in den Findus-Ordner.
// Nur auf ausdrücklichen Wunsch der Person. Gibt { verschoben, fehler } zurück.
export async function ordnerSortieren(ordnerName, rueckruf) {
  if (nurAnsehen(ordnerName)) throw new Error('Diesen Ordner sortiert Findus nicht um.');
  statusRueckruf = rueckruf || null;
  letzterPdfFehlerText = '';
  const liste = [];
  dateienMitWeg(new Directory(`${WURZEL_URI}/${ordnerName}`), [ordnerName], liste);
  const idx = indexLesen();
  const jetzt = Date.now();
  const verschoben = [];
  let fehler = 0;
  for (const { datei, weg } of liste) {
    if (!kategorie(datei.name)) continue;
    try {
      verschoben.push(await eineDateiSortieren(datei, idx, jetzt, verschoben.length, ortText(weg)));
    } catch (e) {
      fehler += 1;
      fehlerMerken(e);
    }
  }
  status('');
  statusRueckruf = null;
  indexSchreiben(idx);
  if (verschoben.length > 0) verlaufSchreiben([...verschoben.slice().reverse(), ...verlaufLesen()]);
  return { verschoben: verschoben.length, fehler };
}

// ---------- Leere Ordner ----------

const SYSTEM_ORDNER = ['android', 'dcim', 'documents', 'download', 'movies', 'music', 'pictures', 'alarms', 'notifications', 'podcasts', 'ringtones', 'recordings', 'audiobooks'];
const MAX_ORDNER_PRUEFEN = 800;

// Gibt zurück, ob unter dem Ordner irgendwo eine Datei liegt. Ordner ganz ohne Dateien kommen in "leer".
function pruefeOrdner(dir, weg, leer, zaehler) {
  let eintraege = [];
  try {
    eintraege = dir.list();
  } catch (e) {
    return true; // nicht lesbar: lieber nicht vorschlagen
  }
  zaehler.n += 1;
  let hatDatei = false;
  for (const e of eintraege) {
    if (e instanceof File) hatDatei = true;
    else if (e instanceof Directory) {
      if (e.name === 'Findus' || e.name.startsWith('.')) { hatDatei = true; continue; }
      if (zaehler.n >= MAX_ORDNER_PRUEFEN) { hatDatei = true; continue; }
      if (pruefeOrdner(e, [...weg, e.name], leer, zaehler)) hatDatei = true;
    }
  }
  if (!hatDatei) {
    // Was darunter schon als leer vorgemerkt wurde, zählt jetzt zu diesem Ordner
    for (let i = leer.length - 1; i >= 0; i -= 1) {
      if (leer[i].weg.length > weg.length && weg.every((w, k) => leer[i].weg[k] === w)) leer.splice(i, 1);
    }
    leer.push({ name: weg[weg.length - 1], weg, uri: dir.uri });
  }
  return hatDatei;
}

// Ordner im Hauptspeicher, in denen nirgends mehr eine Datei liegt. Systemordner wie Music oder DCIM selbst nicht.
export function leereOrdner() {
  const leer = [];
  const zaehler = { n: 0 };
  for (const e of new Directory(WURZEL_URI).list()) {
    if (!(e instanceof Directory) || e.name.startsWith('.') || e.name === 'Android') continue;
    pruefeOrdner(e, [e.name], leer, zaehler);
  }
  return leer
    .filter((o) => !(o.weg.length === 1 && SYSTEM_ORDNER.includes(o.weg[0].toLowerCase())))
    .sort((a, b) => a.weg.join('/').localeCompare(b.weg.join('/'), 'de'));
}

// Löscht einen Ordner nur, wenn wirklich keine Datei darin liegt.
export function leerenOrdnerLoeschen(uri) {
  const dir = new Directory(uri);
  const test = [];
  dateienMitWeg(dir, [], test);
  if (test.length > 0) throw new Error('In dem Ordner liegt doch noch eine Datei. Er wird nicht gelöscht.');
  dir.delete();
}

// ---------- Vorschaubilder ----------

const vorschauMerker = new Map();

// Gibt die Adresse eines kleinen Vorschaubilds zurück (oder null, wenn es keins gibt).
export async function vorschauBild(uri, name) {
  const art = vorschauArt(name);
  if (!art) return null;
  if (art === 'bild') return uri;
  if (vorschauMerker.has(uri)) return vorschauMerker.get(uri);
  try {
    const f = new File(uri);
    if (f.size > MAX_PDF_BYTES || f.size === 0) throw new Error('zu groß oder leer');
    const b = await mitZeitlimit(PdfThumbnail.generate(entschluesseln(uri).replace('file://', ''), 0, { quality: 60, maxWidth: 300, maxHeight: 400 }), 15, 'Vorschau dauerte zu lange');
    vorschauMerker.set(uri, b.uri);
    return b.uri;
  } catch (e) {
    vorschauMerker.set(uri, null);
    return null;
  }
}

// ---------- PDF bearbeiten ----------

const MAX_BEARBEITEN_BYTES = 25 * 1024 * 1024;

export async function pdfBytes(uri) {
  const f = new File(uri);
  if (f.size > MAX_BEARBEITEN_BYTES) throw new Error('Dieses PDF ist zu groß zum Bearbeiten.');
  return new Uint8Array(await f.arrayBuffer());
}

// Eine Seite als Bild (für die Anzeige beim Bearbeiten)
export async function pdfSeiteAlsBild(uri, seite, breite = 1400) {
  return mitZeitlimit(PdfThumbnail.generate(entschluesseln(uri).replace('file://', ''), seite, { quality: 85, maxWidth: breite }), 30, 'Die Seite anzeigen dauerte zu lange');
}

// Speichert das bearbeitete PDF als neue Datei neben dem Original. Das Original bleibt unverändert.
export function pdfKopieSpeichern(uri, bytes) {
  const orig = new File(uri);
  const basis = orig.name.replace(/\.pdf$/i, '');
  const name = freierName(`${basis} bearbeitet.pdf`, [...nachbarnVon(orig), orig.name]);
  const neu = new File(orig.parentDirectory, name);
  neu.create();
  neu.writeBytesSync(bytes);
  return { name, uri: neu.uri };
}

// ---------- Öffnen und Senden ----------

// Android gibt Dateien aus dem freien Speicher nicht direkt an andere Apps weiter.
// Darum legt Findus kurz eine Kopie im eigenen Zwischenspeicher an und gibt diese weiter.
async function kopieFuerWeitergabe(uri, name) {
  const ordnerKurz = new Directory(Paths.cache, 'findus-weitergabe');
  if (ordnerKurz.exists) ordnerKurz.delete();
  ordnerKurz.create({ intermediates: true, idempotent: true });
  await new File(uri).copy(ordnerKurz);
  return new File(ordnerKurz, name).uri;
}

export async function dateiOeffnen(uri, name) {
  const kopie = await kopieFuerWeitergabe(uri, name);
  const inhaltsUri = await getContentUriAsync(kopie);
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: inhaltsUri,
    flags: 1, // Leserecht für die andere App
    type: mimeFuer(name),
  });
}

export async function dateiSenden(uri, name) {
  const kopie = await kopieFuerWeitergabe(uri, name);
  await Sharing.shareAsync(kopie, { mimeType: mimeFuer(name), dialogTitle: 'Senden' });
}

// Gibt einer Datei einen neuen Namen (die Endung bleibt) und führt Verlauf und Merkzettel mit.
// Gibt { name, uri } zurück.
export function dateiUmbenennen(uri, neuerName) {
  const datei = new File(uri);
  const alterName = datei.name;
  const wunsch = dateinameFuer(neuerName, endung(alterName));
  if (!wunsch) throw new Error('Bitte gib einen Namen ein.');
  if (wunsch === alterName) return { name: alterName, uri };
  if (nachbarnVon(datei).includes(wunsch)) throw new Error('Eine Datei mit diesem Namen gibt es hier schon.');
  datei.rename(wunsch);
  const neueUri = datei.uri;
  try {
    verlaufSchreiben(verlaufLesen().map((e) => (e.uri === uri ? { ...e, uri: neueUri, name: wunsch, original: e.original || alterName } : e)));
  } catch (e) {
    // Verlauf ist nur Komfort
  }
  try {
    const idx = indexLesen();
    if (idx.titel[uri]) {
      idx.titel[neueUri] = idx.titel[uri];
      delete idx.titel[uri];
    }
    idx.original[neueUri] = idx.original[uri] || alterName;
    delete idx.original[uri];
    if (idx.text[uri]) {
      idx.text[neueUri] = idx.text[uri];
      delete idx.text[uri];
    }
    idx.geprueft = idx.geprueft.map((u) => (u === uri ? neueUri : u));
    indexSchreiben(idx);
  } catch (e) {
    // Merkzettel ist nur Komfort
  }
  return { name: wunsch, uri: neueUri };
}

// Löscht eine Datei endgültig und entfernt sie aus dem Verlauf und aus dem Merkzettel.
export function dateiLoeschen(uri) {
  const datei = new File(uri);
  if (datei.exists) datei.delete();
  try {
    verlaufSchreiben(verlaufLesen().filter((e) => e.uri !== uri));
  } catch (e) {
    // Verlauf ist nur Komfort
  }
  try {
    const idx = indexLesen();
    delete idx.titel[uri];
    delete idx.original[uri];
    delete idx.text[uri];
    idx.geprueft = idx.geprueft.filter((u) => u !== uri);
    indexSchreiben(idx);
  } catch (e) {
    // Merkzettel ist nur Komfort
  }
}

// ---------- Erlaubnis ----------

export async function erlaubnisSeiteOeffnen(paket) {
  try {
    await IntentLauncher.startActivityAsync('android.settings.MANAGE_APP_ALL_FILES_ACCESS_PERMISSION', {
      data: `package:${paket}`,
    });
  } catch (e) {
    await IntentLauncher.startActivityAsync('android.settings.MANAGE_ALL_FILES_ACCESS_PERMISSION');
  }
}
