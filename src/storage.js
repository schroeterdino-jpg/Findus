// Zugriff auf Dateien des Handys für Findus.
import { Directory, File, Paths } from 'expo-file-system';
import { getContentUriAsync } from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as IntentLauncher from 'expo-intent-launcher';
import { extractTextFromPage, isAvailable as pdfLesenMoeglich } from 'expo-pdf-text-extract';
import { anzeigeTitel, endung, freierName, kategorie, zielWegMitInhalt } from './sorter';
import { artAusText, datumAusText } from './inhalt';

export const DOWNLOAD_URI = 'file:///storage/emulated/0/Download';
export const FINDUS_URI = 'file:///storage/emulated/0/Documents/Findus';
const WURZEL_URI = 'file:///storage/emulated/0';
const FINDUS_WEG = ['Documents', 'Findus'];
const LOG_NAME = 'findus-verlauf.json';
const MIN_ALTER_MS = 60 * 1000; // Dateien jünger als 1 Minute werden noch nicht angefasst
const TITEL_NAME = 'findus-titel.json';
const MAX_PDF_BYTES = 15 * 1024 * 1024; // größere PDFs werden nicht gelesen (dauert zu lange)
const MAX_NACHSORTIEREN = 25; // so viele alte Nummern-PDFs pro Durchgang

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
    letzterFehlerText = '';
    return true;
  } catch (e) {
    fehlerMerken(e);
    return false;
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

// ---------- Titel-Merkzettel ----------
// Merkt sich für jede Datei den verständlichen Titel und welche PDFs schon gelesen wurden.

function indexLesen() {
  try {
    const f = new File(Paths.document, TITEL_NAME);
    if (!f.exists) return { titel: {}, geprueft: [] };
    const x = JSON.parse(f.textSync());
    return { titel: x.titel || {}, geprueft: Array.isArray(x.geprueft) ? x.geprueft : [] };
  } catch (e) {
    return { titel: {}, geprueft: [] };
  }
}

function indexSchreiben(idx) {
  try {
    const f = new File(Paths.document, TITEL_NAME);
    if (!f.exists) f.create();
    f.writeSync(JSON.stringify({ titel: idx.titel, geprueft: idx.geprueft.slice(-2000) }));
  } catch (e) {
    // nur Komfort
  }
}

// ---------- PDF lesen ----------

// Liest die erste Seite einer PDF und erkennt Art und Monat.
// Gibt null zurück, wenn nichts Eindeutiges drinsteht (zum Beispiel bei gescannten PDFs).
async function pdfInhalt(datei) {
  if (endung(datei.name) !== 'pdf') return null;
  try {
    if (!pdfLesenMoeglich() || datei.size > MAX_PDF_BYTES) return null;
    const text = await extractTextFromPage(datei.uri, 1);
    if (!text || text.trim().length < 20) return null;
    const art = artAusText(text);
    if (!art) return null;
    return { art, datum: datumAusText(text) };
  } catch (e) {
    return null;
  }
}

// ---------- Aufräumen ----------

// Verschiebt eine Datei in den Zielordner (legt ihn bei Bedarf an) und gibt Name und neuen Ort zurück.
async function einsortieren(eintrag, weg) {
  const zielOrdner = ordnerSicher([...FINDUS_WEG, ...weg]);
  const quelle = eintrag.parentDirectory;
  const nachbarn = quelle.list().filter((e) => e.uri !== eintrag.uri).map((e) => e.name);
  const belegt = [...zielOrdner.list().map((e) => e.name), ...nachbarn];
  const neuerName = freierName(eintrag.name, belegt);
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

// Sortiert alle passenden Dateien aus Downloads in den Findus-Ordner und
// sortiert danach alte PDFs aus "Weitere PDFs" nach, wenn ihr Inhalt erkannt wird.
// Gibt zurück, was verschoben wurde und was nicht geklappt hat.
export async function aufraeumen() {
  const verschoben = [];
  let fehler = 0;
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
      const inhalt = await pdfInhalt(eintrag);
      const weg = zielWegMitInhalt(name, zeit, inhalt);
      const titel = anzeigeTitel(inhalt, weg);
      const ziel = await einsortieren(eintrag, weg);
      if (titel) idx.titel[ziel.uri] = titel;
      idx.geprueft.push(ziel.uri);
      verschoben.push({ id: `${jetzt}-${verschoben.length}-${ziel.name}`, name: ziel.name, weg, uri: ziel.uri, zeit: jetzt, titel });
    } catch (e) {
      fehler += 1;
      fehlerMerken(e);
    }
  }

  // 2. Alte PDFs ohne erkennbaren Namen noch einmal anschauen (jede nur einmal)
  try {
    const weitere = new Directory(`${FINDUS_URI}/Weitere PDFs`);
    if (weitere.exists) {
      const kandidaten = [];
      dateienIn(weitere, kandidaten);
      let geprueftJetzt = 0;
      for (const datei of kandidaten) {
        if (geprueftJetzt >= MAX_NACHSORTIEREN) break;
        if (endung(datei.name) !== 'pdf' || idx.geprueft.includes(datei.uri)) continue;
        geprueftJetzt += 1;
        idx.geprueft.push(datei.uri);
        const inhalt = await pdfInhalt(datei);
        if (!inhalt) continue;
        const weg = zielWegMitInhalt(datei.name, zeitVon(datei), inhalt);
        if (!weg || weg[0] === 'Weitere PDFs') continue;
        try {
          const titel = anzeigeTitel(inhalt, weg);
          const ziel = await einsortieren(datei, weg);
          if (titel) idx.titel[ziel.uri] = titel;
          idx.geprueft.push(ziel.uri);
          verschoben.push({ id: `${jetzt}-n${verschoben.length}-${ziel.name}`, name: ziel.name, weg, uri: ziel.uri, zeit: jetzt, titel });
        } catch (e) {
          fehler += 1;
          fehlerMerken(e);
        }
      }
    }
  } catch (e) {
    fehlerMerken(e);
  }

  indexSchreiben(idx);
  if (verschoben.length > 0) {
    verlaufSchreiben([...verschoben.slice().reverse(), ...verlaufLesen()]);
  }
  return { verschoben, fehler };
}

// ---------- Alle Dateien im Findus-Ordner ----------

function sammeln(dir, weg, ergebnis, idx) {
  let eintraege = [];
  try {
    eintraege = dir.list();
  } catch (e) {
    return;
  }
  for (const e of eintraege) {
    if (e instanceof Directory) sammeln(e, [...weg, e.name], ergebnis, idx);
    else if (e instanceof File) {
      ergebnis.push({ name: e.name, weg, uri: e.uri, zeit: zeitVon(e), groesse: e.size, titel: idx.titel[e.uri] || null });
    }
  }
}

export function alleDateien() {
  const ergebnis = [];
  const wurzel = new Directory(FINDUS_URI);
  if (!wurzel.exists) return ergebnis;
  sammeln(wurzel, [], ergebnis, indexLesen());
  ergebnis.sort((a, b) => b.zeit - a.zeit);
  return ergebnis;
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
