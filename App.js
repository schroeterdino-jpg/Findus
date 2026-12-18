import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  Alert, AppState, BackHandler, FlatList, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  alleDateien, aufraeumen, dateienImOrdner, dateiLoeschen, dateiOeffnen, dateiUmbenennen, dateiSenden, erlaubnisSeiteOeffnen, letzterFehler, leereOrdner, leerenOrdnerLoeschen, letzterListenFehler, ordnerAufHandy, ordnerSortieren, verlaufLesen, vorschauBild, zugriffOk,
} from './src/storage';
import PdfBearbeiten from './src/PdfBearbeiten';
import { aufraeumVorschlaege, datumUhrzeitText, endung, kategorie, ortText, textTreffer } from './src/sorter';

const PAKET = 'com.schroeterdino.findus';
const FARBE = {
  hell: '#F4F7FB', karte: '#FFFFFF', blau: '#1F5FBF', blauDunkel: '#16408A',
  text: '#14213D', grau: '#5B6577', rand: '#D5DDEA', gruen: '#1E7B3A', gruenHell: '#E3F4E8',
};

function GrosserKnopf({ titel, unter, onPress, helle }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [s.knopf, helle && s.knopfHell, pressed && s.gedrueckt]}
    >
      <Text style={[s.knopfText, helle && s.knopfTextHell]}>{titel}</Text>
      {unter ? <Text style={[s.knopfUnter, helle && { color: FARBE.grau }]}>{unter}</Text> : null}
    </Pressable>
  );
}

function Kopf({ titel, zurueck }) {
  return (
    <View style={s.kopf}>
      {zurueck ? (
        <Pressable onPress={zurueck} accessibilityRole="button" style={s.zurueck}>
          <Text style={s.zurueckText}>‹ Zurück</Text>
        </Pressable>
      ) : null}
      <Text style={s.titel}>{titel}</Text>
    </View>
  );
}

function basisName(name) {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(0, i) : name;
}

function Vorschau({ datei }) {
  const [bild, setBild] = useState(null);
  const [kaputt, setKaputt] = useState(false);
  useEffect(() => {
    let weg = false;
    setBild(null);
    setKaputt(false);
    vorschauBild(datei.uri, datei.name).then((b) => { if (!weg) setBild(b); }).catch(() => {});
    return () => { weg = true; };
  }, [datei.uri, datei.name]);
  if (bild && !kaputt) {
    return <Image source={{ uri: bild }} style={s.vorschau} resizeMode="cover" resizeMethod="resize" onError={() => setKaputt(true)} />;
  }
  return (
    <View style={[s.vorschau, s.vorschauLeer]}>
      <Text style={s.vorschauText} numberOfLines={1} adjustsFontSizeToFit>{(endung(datei.name) || 'Datei').toUpperCase()}</Text>
    </View>
  );
}

const BearbeitenContext = createContext(null);

function DateiKarte({ datei, onGeloescht }) {
  const bearbeiten = useContext(BearbeitenContext);
  const [aendern, setAendern] = useState(false);
  const [neuerName, setNeuerName] = useState('');
  const speichern = () => {
    try {
      dateiUmbenennen(datei.uri, neuerName);
      setAendern(false);
      if (onGeloescht) onGeloescht();
    } catch (e) {
      Alert.alert('Das hat leider nicht geklappt', String(e?.message || e));
    }
  };
  const fehler = (e) => Alert.alert('Das hat leider nicht geklappt', String(e?.message || e));
  const loeschen = () => {
    Alert.alert(
      'Datei löschen?',
      `„${datei.titel || datei.name}“ wird endgültig gelöscht. Das lässt sich nicht rückgängig machen.`,
      [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: 'Löschen',
          style: 'destructive',
          onPress: () => {
            try {
              dateiLoeschen(datei.uri);
              if (onGeloescht) onGeloescht();
            } catch (e) {
              fehler(e);
            }
          },
        },
      ],
    );
  };
  return (
    <View style={s.karte}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <Vorschau datei={datei} />
        <View style={{ flex: 1, marginLeft: 12 }}>
      {datei.titel ? <Text style={s.dateiName}>{datei.titel}</Text> : null}
      <Text style={datei.titel ? s.dateiKlein : s.dateiName}>{datei.name}</Text>
      <Text style={s.ort}>Gespeichert in: {ortText(datei.weg)}</Text>
      {datei.dateiZeit || datei.zeit ? <Text style={s.dateiKlein}>Datei vom: {datumUhrzeitText(datei.dateiZeit || datei.zeit)}</Text> : null}
      {datei.grund ? <Text style={s.grund}>{datei.grund}</Text> : null}
      {datei.gefunden ? <Text style={s.gefunden}>Im Text gefunden: {datei.gefunden}</Text> : null}
      {datei.vorherOrt ? <Text style={s.dateiKlein}>Vorher lag die Datei in: {datei.vorherOrt}</Text> : null}
      {datei.original ? <Text style={s.dateiKlein}>Vorher hieß die Datei: {datei.original}</Text> : null}
        </View>
      </View>
      <View style={s.zeile}>
        <Pressable style={[s.klein, { flex: 1 }]} onPress={() => dateiOeffnen(datei.uri, datei.name).catch(fehler)}>
          <Text style={s.kleinText}>Öffnen</Text>
        </Pressable>
        <Pressable style={[s.klein, s.kleinGruen, { flex: 1 }]} onPress={() => dateiSenden(datei.uri, datei.name).catch(fehler)}>
          <Text style={s.kleinText}>Senden</Text>
        </Pressable>
      </View>
      {endung(datei.name) === 'pdf' && bearbeiten ? (
        <Pressable style={[s.klein, { marginTop: 8, backgroundColor: FARBE.blauDunkel }]} onPress={() => bearbeiten(datei)}>
          <Text style={s.kleinText}>PDF bearbeiten</Text>
        </Pressable>
      ) : null}
      {aendern ? (
        <View style={{ marginTop: 8 }}>
          <Text style={s.dateiKlein}>Neuer Name (die Endung bleibt):</Text>
          <TextInput style={s.eingabe} value={neuerName} onChangeText={setNeuerName} autoFocus autoCorrect={false} />
          <View style={[s.zeile, { marginTop: 8 }]}>
            <Pressable style={[s.klein, s.kleinGruen, { flex: 1 }]} onPress={speichern}>
              <Text style={s.kleinText}>Speichern</Text>
            </Pressable>
            <Pressable style={[s.klein, { flex: 1 }]} onPress={() => setAendern(false)}>
              <Text style={s.kleinText}>Abbrechen</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={[s.zeile, { marginTop: 8 }]}>
          <Pressable style={[s.klein, { flex: 1 }]} onPress={() => { setNeuerName(basisName(datei.name)); setAendern(true); }}>
            <Text style={s.kleinText} numberOfLines={1} adjustsFontSizeToFit>Umbenennen</Text>
          </Pressable>
          <Pressable style={[s.klein, s.kleinRot, { flex: 1 }]} onPress={loeschen}>
            <Text style={s.kleinText}>Löschen</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

function OrdnerKarte({ ordner, onGeloescht }) {
  const loeschen = () => {
    Alert.alert(
      'Leeren Ordner löschen?',
      `Der Ordner „${ordner.name}“ ist leer. Möchtest du ihn löschen?`,
      [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: 'Ja, löschen',
          style: 'destructive',
          onPress: () => {
            try {
              leerenOrdnerLoeschen(ordner.uri);
              if (onGeloescht) onGeloescht();
            } catch (e) {
              Alert.alert('Das hat leider nicht geklappt', String(e?.message || e));
            }
          },
        },
      ],
    );
  };
  return (
    <View style={s.karte}>
      <Text style={s.dateiName}>Ordner: {ordner.name}</Text>
      <Text style={s.ort}>Liegt in: {ordner.weg.length > 1 ? ortText(ordner.weg.slice(0, -1)) : 'Interner Speicher'}</Text>
      <Text style={s.grund}>Dieser Ordner ist komplett leer.</Text>
      <Pressable style={[s.klein, s.kleinRot, { marginTop: 8 }]} onPress={loeschen}>
        <Text style={s.kleinText}>Ordner löschen</Text>
      </Pressable>
    </View>
  );
}

function Liste({ daten, leer, onGeloescht, kopf }) {
  return (
    <FlatList
      ListHeaderComponent={kopf || null}
      data={daten}
      keyExtractor={(d, i) => d.uri || String(i)}
      renderItem={({ item }) => <DateiKarte datei={item} onGeloescht={onGeloescht} />}
      ListEmptyComponent={<Text style={s.leer}>{leer}</Text>}
      contentContainerStyle={{ paddingBottom: 40 }}
    />
  );
}

export default function App() {
  const [seite, setSeite] = useState('laedt');
  const [meldung, setMeldung] = useState(null);
  const [statusText, setStatusText] = useState('');
  const [listenFehler, setListenFehler] = useState('');
  const [neu, setNeu] = useState([]);
  const [dateien, setDateien] = useState([]);
  const [kat, setKat] = useState(null);
  const [suche, setSuche] = useState('');
  const [versuchtNochmal, setVersuchtNochmal] = useState(false);
  const [fehlerText, setFehlerText] = useState('');
  const [ordnerInfos, setOrdnerInfos] = useState([]);
  const [fremdName, setFremdName] = useState(null);
  const [fremdDateien, setFremdDateien] = useState([]);
  const [fremdBusy, setFremdBusy] = useState(false);
  const [leereListe, setLeereListe] = useState([]);
  const [pdfDatei, setPdfDatei] = useState(null);
  const [vorherSeite, setVorherSeite] = useState('start');
  const laeuft = useRef(false);

  const neuLaden = useCallback(() => {
    try {
      setNeu(verlaufLesen());
    } catch (e) {
      setListenFehler(`Verlauf: ${String(e?.message || e)}`);
    }
    try {
      const liste = alleDateien();
      setDateien(liste);
      setListenFehler(letzterListenFehler() || (liste.length === 0 ? 'Die Liste ist leer' : ''));
    } catch (e) {
      setListenFehler(`Liste: ${String(e?.message || e)}`);
    }
  }, []);

  const ordnerLaden = useCallback(() => {
    try {
      setOrdnerInfos(ordnerAufHandy());
      setListenFehler('');
    } catch (e) {
      setListenFehler(`Ordner: ${String(e?.message || e)}`);
    }
  }, []);

  const leereLaden = useCallback(() => {
    try {
      setLeereListe(leereOrdner());
    } catch (e) {
      setLeereListe([]);
      setListenFehler(`Leere Ordner: ${String(e?.message || e)}`);
    }
  }, []);

  const fremdLaden = useCallback((name) => {
    try {
      setFremdDateien(dateienImOrdner(name));
    } catch (e) {
      setListenFehler(`Ordner ${name}: ${String(e?.message || e)}`);
    }
  }, []);

  const fremdSortieren = (name) => {
    const anzahl = fremdDateien.filter((d) => kategorie(d.name)).length;
    if (anzahl === 0) { Alert.alert('Nichts zu sortieren', 'In diesem Ordner gibt es keine Dateien, die Findus sortieren kann.'); return; }
    Alert.alert(
      `„${name}“ sortieren?`,
      `Findus verschiebt ${anzahl} ${anzahl === 1 ? 'Datei' : 'Dateien'} aus diesem Ordner in seine eigenen Ordner. Danach liegen sie nicht mehr in „${name}“. Bei jeder Datei steht dann, wo sie vorher lag.`,
      [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: 'Ja, sortieren',
          onPress: async () => {
            setFremdBusy(true);
            try {
              const r = await ordnerSortieren(name, setStatusText);
              setMeldung(`${r.verschoben} ${r.verschoben === 1 ? 'Datei' : 'Dateien'} aus „${name}“ sortiert.${r.fehler ? ` ${r.fehler} nicht.` : ''}`);
              if (r.fehler > 0) setFehlerText(letzterFehler());
            } catch (e) {
              Alert.alert('Das hat leider nicht geklappt', String(e?.message || e));
            } finally {
              setStatusText('');
              setFremdBusy(false);
              fremdLaden(name);
              neuLaden();
            }
          },
        },
      ],
    );
  };

  const pruefenUndAufraeumen = useCallback(async () => {
    if (laeuft.current) return;
    laeuft.current = true;
    try {
      if (!zugriffOk()) {
        setSeite((alt) => (alt === 'laedt' || alt === 'start' ? 'erlaubnis' : alt));
        return;
      }
      setSeite((alt) => (alt === 'laedt' || alt === 'erlaubnis' ? 'start' : alt));
      neuLaden(); // Liste sofort zeigen, nicht erst nach dem Aufräumen
      setStatusText('Schaue nach neuen Dateien …');
      const { verschoben, fehler, pdfFehler } = await aufraeumen(setStatusText);
      if (verschoben.length > 0) setMeldung(`${verschoben.length} neue ${verschoben.length === 1 ? 'Datei' : 'Dateien'} sortiert.`);
      else if (fehler > 0) setMeldung('Manche Dateien konnten nicht sortiert werden.');
      setFehlerText(fehler > 0 ? letzterFehler() : pdfFehler ? `PDF lesen: ${pdfFehler}` : '');
      neuLaden();
    } catch (e) {
      setMeldung('Beim Sortieren ist etwas schiefgegangen.');
    } finally {
      setStatusText('');
      laeuft.current = false;
    }
  }, [neuLaden]);

  useEffect(() => {
    pruefenUndAufraeumen();
    const abo = AppState.addEventListener('change', (z) => { if (z === 'active') pruefenUndAufraeumen(); });
    return () => abo.remove();
  }, [pruefenUndAufraeumen]);

  useEffect(() => {
    const abo = BackHandler.addEventListener('hardwareBackPress', () => {
      if (seite === 'ordner') { setSeite('dateien'); return true; }
      if (seite === 'fremd') { ordnerLaden(); setSeite('ordnerliste'); return true; }
      if (seite !== 'start' && seite !== 'laedt' && seite !== 'erlaubnis') { setSeite('start'); return true; }
      return false;
    });
    return () => abo.remove();
  }, [seite, ordnerLaden]);

  const zurStart = () => setSeite('start');
  let inhalt = null;

  if (seite === 'laedt') {
    inhalt = <Text style={s.leer}>Einen Moment …</Text>;
  } else if (seite === 'erlaubnis') {
    inhalt = (
      <View>
        <Kopf titel="Willkommen bei Findus" />
        <View style={s.karte}>
          <Text style={s.text}>Findus sortiert deine heruntergeladenen Dateien und sagt dir, wo sie liegen.</Text>
          <Text style={s.text}>Dafür braucht Findus einmal deine Erlaubnis:</Text>
          <Text style={s.schritt}>1. Tippe auf den blauen Knopf.</Text>
          <Text style={s.schritt}>2. Schalte bei Findus den Schalter ein.</Text>
          <Text style={s.schritt}>3. Gehe zurück zu Findus.</Text>
        </View>
        <GrosserKnopf titel="Erlaubnis geben" onPress={() => erlaubnisSeiteOeffnen(PAKET).catch(() => Alert.alert('Bitte öffne die Einstellungen', 'Suche dort nach "Zugriff auf alle Dateien" und erlaube ihn für Findus.'))} />
        <GrosserKnopf titel="Ich habe es erlaubt" helle onPress={() => { if (zugriffOk()) pruefenUndAufraeumen(); else setVersuchtNochmal(true); }} />
        {versuchtNochmal ? <Text style={s.hinweis}>Das hat noch nicht geklappt. Bitte schalte den Schalter bei Findus ein und versuche es noch einmal.</Text> : null}
        {versuchtNochmal && letzterFehler() ? <Text style={s.technik}>Technische Meldung: {letzterFehler()}</Text> : null}
      </View>
    );
  } else if (seite === 'start') {
    inhalt = (
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <Kopf titel="Findus" />
        {meldung ? (
          <Pressable style={s.meldung} onPress={() => { setMeldung(null); setSeite('neu'); }}>
            <Text style={s.meldungText}>{meldung}</Text>
            <Text style={s.meldungUnter}>Tippe hier, um zu sehen, wo sie liegen.</Text>
          </Pressable>
        ) : null}
        {statusText ? <Text style={s.technik}>Gerade: {statusText}</Text> : null}
        {fehlerText ? <Text style={s.technik}>Technische Meldung: {fehlerText}</Text> : null}
        <GrosserKnopf titel="Neu hinzugekommen" unter="Das Neueste zuerst" onPress={() => { neuLaden(); setSeite('neu'); }} />
        <GrosserKnopf titel="Meine Dateien" unter="Nach Art geordnet" onPress={() => { neuLaden(); setSeite('dateien'); }} />
        <GrosserKnopf titel="Suchen" unter="Name der Datei eintippen" onPress={() => { neuLaden(); setSuche(''); setSeite('suche'); }} />
        <GrosserKnopf titel="Alle Ordner" unter="Auch deine eigenen Ordner" onPress={() => { ordnerLaden(); setSeite('ordnerliste'); }} />
        <GrosserKnopf titel="Aufräum-Vorschläge" unter="Leere und alte Dateien, leere Ordner" onPress={() => { neuLaden(); leereLaden(); setSeite('vorschlaege'); }} />
        <GrosserKnopf titel="Jetzt aufräumen" helle onPress={pruefenUndAufraeumen} />
      </ScrollView>
    );
  } else if (seite === 'neu') {
    inhalt = (
      <View style={{ flex: 1 }}>
        <Kopf titel="Neu hinzugekommen" zurueck={zurStart} />
        <Liste onGeloescht={neuLaden} daten={neu.map((n) => ({ ...n }))} leer="Noch nichts sortiert. Lade eine Datei herunter und tippe auf „Jetzt aufräumen“." />
      </View>
    );
  } else if (seite === 'dateien') {
    const zaehler = {};
    dateien.forEach((d) => { const k = d.weg[0] || 'Sonstiges'; zaehler[k] = (zaehler[k] || 0) + 1; });
    const kategorien = Object.keys(zaehler).sort();
    inhalt = (
      <View style={{ flex: 1 }}>
        <Kopf titel="Meine Dateien" zurueck={zurStart} />
        {kategorien.length === 0 ? <Text style={s.leer}>Hier ist noch nichts. Tippe auf der Startseite auf „Jetzt aufräumen“.</Text> : null}
        {listenFehler && kategorien.length === 0 ? <Text style={s.technik}>Technische Meldung: {listenFehler}</Text> : null}
        {kategorien.map((k) => (
          <GrosserKnopf key={k} titel={k} unter={`${zaehler[k]} ${zaehler[k] === 1 ? 'Datei' : 'Dateien'}`} onPress={() => { setKat(k); setSeite('ordner'); }} />
        ))}
      </View>
    );
  } else if (seite === 'ordner') {
    inhalt = (
      <View style={{ flex: 1 }}>
        <Kopf titel={kat} zurueck={() => setSeite('dateien')} />
        <Liste onGeloescht={neuLaden} daten={dateien.filter((d) => d.weg[0] === kat)} leer="Hier ist nichts." />
      </View>
    );
  } else if (seite === 'ordnerliste') {
    inhalt = (
      <View style={{ flex: 1 }}>
        <Kopf titel="Alle Ordner" zurueck={zurStart} />
        {listenFehler ? <Text style={s.technik}>Technische Meldung: {listenFehler}</Text> : null}
        <FlatList
          data={ordnerInfos}
          keyExtractor={(o) => o.name}
          renderItem={({ item }) => (
            <GrosserKnopf
              titel={item.name}
              unter={`${item.viele ? 'über ' : ''}${item.anzahl} ${item.anzahl === 1 ? 'Datei' : 'Dateien'}${item.nurAnsehen ? ' (nur ansehen)' : ''}`}
              helle={item.nurAnsehen}
              onPress={() => { setFremdName(item.name); fremdLaden(item.name); setSeite('fremd'); }}
            />
          )}
          ListEmptyComponent={<Text style={s.leer}>Keine Ordner gefunden.</Text>}
          contentContainerStyle={{ paddingBottom: 40 }}
        />
      </View>
    );
  } else if (seite === 'fremd') {
    const sortierbar = !ordnerInfos.find((o) => o.name === fremdName)?.nurAnsehen;
    inhalt = (
      <View style={{ flex: 1 }}>
        <Kopf titel={fremdName} zurueck={() => { ordnerLaden(); setSeite('ordnerliste'); }} />
        {statusText ? <Text style={s.technik}>Gerade: {statusText}</Text> : null}
        {sortierbar ? (
          <GrosserKnopf titel="Diesen Ordner sortieren" unter="Findus räumt die Dateien in seine Ordner" onPress={() => { if (!fremdBusy) fremdSortieren(fremdName); }} />
        ) : (
          <Text style={s.hinweis}>Diesen Ordner zeigt Findus nur an. Du kannst Dateien öffnen, senden, umbenennen und löschen.</Text>
        )}
        <Liste onGeloescht={() => { fremdLaden(fremdName); neuLaden(); }} daten={fremdDateien} leer="Hier sind keine Dateien." />
      </View>
    );
  } else if (seite === 'pdf' && pdfDatei) {
    inhalt = (
      <PdfBearbeiten
        datei={pdfDatei}
        onZurueck={() => setSeite(vorherSeite)}
        onFertig={() => { neuLaden(); if (fremdName) fremdLaden(fremdName); setSeite(vorherSeite); }}
      />
    );
  } else if (seite === 'vorschlaege') {
    inhalt = (
      <View style={{ flex: 1 }}>
        <Kopf titel="Aufräum-Vorschläge" zurueck={zurStart} />
        <Liste
          onGeloescht={() => { neuLaden(); leereLaden(); }}
          daten={aufraeumVorschlaege(dateien, Date.now())}
          kopf={<View>{leereListe.map((o) => <OrdnerKarte key={o.uri} ordner={o} onGeloescht={leereLaden} />)}</View>}
          leer={leereListe.length ? 'Keine leeren oder alten Dateien.' : 'Alles in Ordnung. Es gibt nichts zum Löschen.'}
        />
      </View>
    );
  } else if (seite === 'suche') {
    const wort = suche.trim().toLowerCase();
    const treffer = wort
      ? dateien
        .map((d) => {
          if (d.name.toLowerCase().includes(wort) || d.weg[0].toLowerCase().includes(wort)) return d;
          const stelle = textTreffer(d.text, wort);
          return stelle ? { ...d, gefunden: stelle } : null;
        })
        .filter(Boolean)
      : [];
    inhalt = (
      <View style={{ flex: 1 }}>
        <Kopf titel="Suchen" zurueck={zurStart} />
        <TextInput
          style={s.eingabe}
          value={suche}
          onChangeText={setSuche}
          placeholder="Name oder Wort aus dem Text"
          placeholderTextColor={FARBE.grau}
          autoFocus
        />
        <Liste onGeloescht={neuLaden} daten={treffer} leer={wort ? 'Nichts gefunden.' : 'Tippe ein Wort ein. Mit dem Mikrofon auf der Tastatur kannst du auch sprechen.'} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.root}>
        <StatusBar style="dark" />
        <BearbeitenContext.Provider value={(d) => { setPdfDatei(d); setVorherSeite(seite); setSeite('pdf'); }}>
          {inhalt}
        </BearbeitenContext.Provider>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: FARBE.hell, paddingHorizontal: 18 },
  kopf: { paddingTop: 12, paddingBottom: 10 },
  titel: { fontSize: 34, fontWeight: '800', color: FARBE.text },
  zurueck: { paddingVertical: 10, alignSelf: 'flex-start' },
  zurueckText: { fontSize: 22, color: FARBE.blau, fontWeight: '700' },
  knopf: { backgroundColor: FARBE.blau, borderRadius: 18, paddingVertical: 20, paddingHorizontal: 22, marginTop: 14, minHeight: 84, justifyContent: 'center' },
  knopfHell: { backgroundColor: FARBE.karte, borderWidth: 2, borderColor: FARBE.blau },
  gedrueckt: { opacity: 0.75 },
  knopfText: { fontSize: 26, fontWeight: '800', color: '#FFFFFF' },
  knopfTextHell: { color: FARBE.blau },
  knopfUnter: { fontSize: 18, color: '#DCE7FA', marginTop: 4 },
  karte: { backgroundColor: FARBE.karte, borderRadius: 18, padding: 18, marginTop: 14, borderWidth: 1, borderColor: FARBE.rand },
  dateiName: { fontSize: 22, fontWeight: '700', color: FARBE.text },
  dateiKlein: { fontSize: 16, color: FARBE.grau, marginTop: 4 },
  vorschau: { width: 84, height: 112, borderRadius: 10, backgroundColor: '#E8EDF5' },
  vorschauLeer: { alignItems: 'center', justifyContent: 'center', padding: 6 },
  vorschauText: { fontSize: 22, fontWeight: '800', color: FARBE.grau },
  ort: { fontSize: 18, color: FARBE.grau, marginTop: 6 },
  zeile: { flexDirection: 'row', gap: 12, marginTop: 14 },
  klein: { backgroundColor: FARBE.blau, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  kleinGruen: { backgroundColor: FARBE.gruen },
  kleinRot: { backgroundColor: '#b3261e' },
  kleinText: { color: '#FFFFFF', fontSize: 22, fontWeight: '800' },
  leer: { fontSize: 20, color: FARBE.grau, marginTop: 30, lineHeight: 28 },
  text: { fontSize: 22, color: FARBE.text, lineHeight: 30, marginBottom: 12 },
  schritt: { fontSize: 22, color: FARBE.text, lineHeight: 32, fontWeight: '600' },
  technik: { fontSize: 15, color: FARBE.grau, marginTop: 12, lineHeight: 21 },
  hinweis: { fontSize: 20, color: '#9A2A1E', marginTop: 16, lineHeight: 28 },
  meldung: { backgroundColor: FARBE.gruenHell, borderRadius: 16, padding: 16, marginTop: 8, borderWidth: 2, borderColor: FARBE.gruen },
  meldungText: { fontSize: 22, fontWeight: '800', color: FARBE.gruen },
  meldungUnter: { fontSize: 18, color: FARBE.text, marginTop: 4 },
  gefunden: { fontSize: 18, color: FARBE.gruen, marginTop: 4 },
  grund: { fontSize: 18, fontWeight: '700', color: '#B3261E', marginTop: 4 },
  eingabe: { backgroundColor: FARBE.karte, borderWidth: 2, borderColor: FARBE.blau, borderRadius: 14, fontSize: 24, paddingHorizontal: 16, paddingVertical: 14, color: FARBE.text, marginTop: 6 },
});
