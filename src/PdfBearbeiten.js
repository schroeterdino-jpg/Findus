import React, { useEffect, useRef, useState } from 'react';
import {
  Alert, BackHandler, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import { pdfAnwenden, pdfInfo } from './pdfedit';
import { pdfBytes, pdfKopieSpeichern, pdfSeiteAlsBild } from './storage';

const BLAU = '#1F5FBF';
const ROT = '#B3261E';
const GRUEN = '#1E7B3A';
const FAMILIE = { Helvetica: 'sans-serif', TimesRoman: 'serif', Courier: 'monospace' };
const SCHRIFT_NAME = { Helvetica: 'Arial', TimesRoman: 'Times', Courier: 'Schreibmaschine' };
const SCHRIFT_FOLGE = ['Helvetica', 'TimesRoman', 'Courier'];

export default function PdfBearbeiten({ datei, onFertig, onZurueck }) {
  const { width } = useWindowDimensions();
  const [fehler, setFehler] = useState('');
  const [info, setInfo] = useState(null);
  const bytesRef = useRef(null);
  const [seite, setSeite] = useState(0);
  const [bilder, setBilder] = useState({});
  const [modus, setModus] = useState('text');
  const [punkt, setPunkt] = useState(null);
  const [ecke, setEcke] = useState(null);
  const [rechteck, setRechteck] = useState(null);
  const [eingabe, setEingabe] = useState('');
  const [groesse, setGroesse] = useState(10);
  const [schrift, setSchrift] = useState('Helvetica');
  const [zoom, setZoom] = useState(1);
  const [items, setItems] = useState([]);
  const [speichert, setSpeichert] = useState(false);

  // PDF laden
  useEffect(() => {
    let weg = false;
    (async () => {
      try {
        const bytes = await pdfBytes(datei.uri);
        const i = await pdfInfo(bytes);
        if (weg) return;
        if (i.seiten.some((p) => p.gedreht)) {
          setFehler('Dieses PDF ist gedreht. Das kann Findus noch nicht bearbeiten.');
          return;
        }
        bytesRef.current = bytes;
        setInfo(i);
      } catch (e) {
        const m = String(e?.message || e);
        setFehler(/encrypt/i.test(m) ? 'Dieses PDF ist durch ein Passwort geschützt. Das kann Findus nicht bearbeiten.' : `Das PDF lässt sich nicht öffnen: ${m}`);
      }
    })();
    return () => { weg = true; };
  }, [datei.uri]);

  // Seite als Bild holen
  const scharf = zoom > 1;
  const bildKey = `${seite}-${scharf ? 'scharf' : 'normal'}`;
  useEffect(() => {
    if (!info || bilder[bildKey]) return undefined;
    let weg = false;
    pdfSeiteAlsBild(datei.uri, seite, scharf ? 2800 : 1400)
      .then((b) => { if (!weg) setBilder((alt) => ({ ...alt, [bildKey]: b.uri })); })
      .catch((e) => { if (!weg) setFehler(`Die Seite lässt sich nicht anzeigen: ${String(e?.message || e)}`); });
    return () => { weg = true; };
  }, [info, bildKey, bilder, seite, scharf, datei.uri]);
  const bildUri = bilder[bildKey] || bilder[`${seite}-normal`] || bilder[`${seite}-scharf`];

  // Zurück-Taste
  const zurueck = () => {
    if (items.length === 0) { onZurueck(); return; }
    Alert.alert('Ohne Speichern verlassen?', 'Deine Änderungen gehen dann verloren.', [
      { text: 'Hierbleiben', style: 'cancel' },
      { text: 'Verlassen', style: 'destructive', onPress: onZurueck },
    ]);
  };
  const zurueckRef = useRef(zurueck);
  zurueckRef.current = zurueck;
  useEffect(() => {
    const abo = BackHandler.addEventListener('hardwareBackPress', () => { zurueckRef.current(); return true; });
    return () => abo.remove();
  }, []);

  const seitenInfo = info ? info.seiten[seite] : null;
  const dw = (width - 24) * zoom;
  const dh = seitenInfo ? (dw * seitenInfo.h) / seitenInfo.w : 0;
  const pt = seitenInfo ? dw / seitenInfo.w : 1; // Bildschirm-Pixel pro PDF-Punkt

  const leeren = () => { setPunkt(null); setEcke(null); setRechteck(null); setEingabe(''); };
  const modusWechseln = (m) => { setModus(m); leeren(); };

  const antippen = (e) => {
    const { locationX, locationY } = e.nativeEvent;
    const fx = Math.min(1, Math.max(0, locationX / dw));
    const fy = Math.min(1, Math.max(0, locationY / dh));
    if (modus === 'text') {
      setPunkt({ fx, fy });
    } else if (!ecke || rechteck) {
      setEcke({ fx, fy });
      setRechteck(null);
    } else {
      const r = { fx: Math.min(ecke.fx, fx), fy: Math.min(ecke.fy, fy), fw: Math.abs(fx - ecke.fx), fh: Math.abs(fy - ecke.fy) };
      if (r.fw < 0.01 || r.fh < 0.004) {
        Alert.alert('Das Kästchen ist zu klein', 'Tippe auf die obere linke und dann auf die untere rechte Ecke des Wortes.');
        setEcke(null);
        return;
      }
      setRechteck(r);
    }
  };

  const hinzufuegen = () => {
    const t = eingabe.trim();
    if (!t) { Alert.alert('Bitte schreibe etwas hin.'); return; }
    if (modus === 'text' && punkt) setItems((alt) => [...alt, { typ: 'text', seite, ...punkt, text: t, size: groesse, font: schrift }]);
    else if (modus === 'korrektur' && rechteck) setItems((alt) => [...alt, { typ: 'ersatz', seite, ...rechteck, text: t, font: schrift }]);
    else return;
    leeren();
  };

  const speichern = async () => {
    if (items.length === 0 || speichert) return;
    setSpeichert(true);
    try {
      const aus = await pdfAnwenden(bytesRef.current, items);
      const r = pdfKopieSpeichern(datei.uri, aus);
      Alert.alert('Gespeichert', `Die neue Datei heißt „${r.name}“ und liegt im selben Ordner wie das Original. Das Original ist unverändert.`, [{ text: 'OK', onPress: () => onFertig(r) }]);
    } catch (e) {
      Alert.alert('Das hat leider nicht geklappt', String(e?.message || e));
    } finally {
      setSpeichert(false);
    }
  };

  if (fehler) {
    return (
      <View style={{ flex: 1 }}>
        <Pressable onPress={onZurueck}><Text style={st.zurueck}>‹ Zurück</Text></Pressable>
        <Text style={st.fehler}>{fehler}</Text>
      </View>
    );
  }
  if (!info) {
    return (
      <View style={{ flex: 1 }}>
        <Pressable onPress={onZurueck}><Text style={st.zurueck}>‹ Zurück</Text></Pressable>
        <Text style={st.hinweis}>Das PDF wird geöffnet …</Text>
      </View>
    );
  }

  let hinweis;
  if (modus === 'text') hinweis = punkt ? 'Schreibe jetzt den Text.' : 'Tippe auf die Stelle, an der der Text stehen soll.';
  else if (!ecke) hinweis = 'Tippe auf die obere linke Ecke des falschen Wortes.';
  else if (!rechteck) hinweis = 'Tippe jetzt auf die untere rechte Ecke des Wortes.';
  else hinweis = 'Schreibe das richtige Wort.';
  const eingabeSichtbar = (modus === 'text' && punkt) || (modus === 'korrektur' && rechteck);
  const hier = items.filter((it) => it.seite === seite);

  return (
    <View style={{ flex: 1 }}>
      <View style={st.kopfZeile}>
        <Pressable onPress={zurueck}><Text style={st.zurueck}>‹ Zurück</Text></Pressable>
        <Text style={st.titel} numberOfLines={1}>{datei.titel || datei.name}</Text>
      </View>

      <View style={st.zeile}>
        <Pressable style={[st.knopf, modus === 'text' ? st.an : st.aus]} onPress={() => modusWechseln('text')}>
          <Text style={[st.knopfText, modus !== 'text' && st.ausText]}>Text hinsetzen</Text>
        </Pressable>
        <Pressable style={[st.knopf, modus === 'korrektur' ? st.an : st.aus]} onPress={() => modusWechseln('korrektur')}>
          <Text style={[st.knopfText, modus !== 'korrektur' && st.ausText]}>Fehler ändern</Text>
        </Pressable>
      </View>

      <Text style={st.hinweis}>{hinweis}</Text>

      {eingabeSichtbar ? (
        <View style={st.eingabeBox}>
          <TextInput style={st.eingabe} value={eingabe} onChangeText={setEingabe} autoFocus autoCorrect={false} placeholder={modus === 'text' ? 'Text' : 'Richtiges Wort'} placeholderTextColor="#5B6577" />
          <View style={st.zeile}>
            <Pressable style={[st.klein, st.aus]} onPress={() => setSchrift((f) => SCHRIFT_FOLGE[(SCHRIFT_FOLGE.indexOf(f) + 1) % SCHRIFT_FOLGE.length])}><Text style={st.ausText}>Schrift: {SCHRIFT_NAME[schrift]}</Text></Pressable>
            <Pressable style={[st.klein, { backgroundColor: GRUEN }]} onPress={hinzufuegen}><Text style={st.knopfText}>Hinzufügen</Text></Pressable>
          </View>
          {modus === 'text' ? (
            <View style={st.zeile}>
              <Pressable style={[st.klein, st.aus]} onPress={() => setGroesse((g) => Math.max(6, g - 1))}><Text style={st.ausText}>Kleiner</Text></Pressable>
              <Text style={st.seiteText}>Größe {groesse}</Text>
              <Pressable style={[st.klein, st.aus]} onPress={() => setGroesse((g) => Math.min(32, g + 1))}><Text style={st.ausText}>Größer</Text></Pressable>
            </View>
          ) : null}
        </View>
      ) : null}

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 16 }} nestedScrollEnabled>
        <ScrollView horizontal nestedScrollEnabled contentContainerStyle={{ paddingHorizontal: zoom > 1 ? 0 : 12 }}>
        <Pressable onPress={antippen} style={{ width: dw, height: dh, backgroundColor: '#E8EDF5' }}>
          {bildUri ? <Image source={{ uri: bildUri }} style={{ width: dw, height: dh }} resizeMode="stretch" pointerEvents="none" /> : <Text style={st.hinweis}>Seite wird geladen …</Text>}
          {hier.map((it, i) => (it.typ === 'text' ? (
            <Text key={i} pointerEvents="none" style={{ position: 'absolute', left: it.fx * dw, top: it.fy * dh, fontSize: it.size * pt, fontFamily: FAMILIE[it.font] || 'sans-serif', color: '#000', backgroundColor: 'rgba(31,95,191,0.12)' }}>{it.text}</Text>
          ) : (
            <View key={i} pointerEvents="none" style={{ position: 'absolute', left: it.fx * dw, top: it.fy * dh, width: it.fw * dw, height: it.fh * dh, backgroundColor: '#FFF', justifyContent: 'center', borderWidth: 1, borderColor: GRUEN }}>
              <Text numberOfLines={1} style={{ fontSize: Math.max(6, it.fh * dh * 0.75), fontFamily: FAMILIE[it.font] || 'sans-serif', color: '#000' }}>{it.text}</Text>
            </View>
          )))}
          {punkt && modus === 'text' ? <View pointerEvents="none" style={[st.marke, { left: punkt.fx * dw - 8, top: punkt.fy * dh - 8 }]} /> : null}
          {ecke && !rechteck ? <View pointerEvents="none" style={[st.marke, { left: ecke.fx * dw - 8, top: ecke.fy * dh - 8, borderColor: ROT }]} /> : null}
          {rechteck ? <View pointerEvents="none" style={{ position: 'absolute', left: rechteck.fx * dw, top: rechteck.fy * dh, width: rechteck.fw * dw, height: rechteck.fh * dh, borderWidth: 2, borderColor: ROT }} /> : null}
        </Pressable>
        </ScrollView>
      </ScrollView>

      <View style={st.zeile}>
        <Pressable style={[st.klein, st.aus, zoom <= 1 && st.matt]} onPress={() => setZoom((z) => Math.max(1, z - 1))}><Text style={st.ausText}>Kleiner −</Text></Pressable>
        <Text style={st.seiteText}>{zoom}×</Text>
        <Pressable style={[st.klein, st.aus, zoom >= 4 && st.matt]} onPress={() => setZoom((z) => Math.min(4, z + 1))}><Text style={st.ausText}>Größer +</Text></Pressable>
      </View>
      <View style={st.zeile}>
        <Pressable style={[st.klein, st.aus, seite === 0 && st.matt]} onPress={() => { if (seite > 0) { setSeite(seite - 1); leeren(); } }}><Text style={st.ausText}>‹ Seite</Text></Pressable>
        <Text style={st.seiteText}>{seite + 1} / {info.seiten.length}</Text>
        <Pressable style={[st.klein, st.aus, seite >= info.seiten.length - 1 && st.matt]} onPress={() => { if (seite < info.seiten.length - 1) { setSeite(seite + 1); leeren(); } }}><Text style={st.ausText}>Seite ›</Text></Pressable>
      </View>
      <View style={st.zeile}>
        <Pressable style={[st.klein, st.aus, items.length === 0 && st.matt]} onPress={() => setItems((alt) => alt.slice(0, -1))}><Text style={st.ausText}>Letzte Änderung zurück</Text></Pressable>
        <Pressable style={[st.klein, { backgroundColor: items.length === 0 ? '#9AA5B8' : GRUEN }]} onPress={speichern}><Text style={st.knopfText}>{speichert ? 'Speichert …' : 'Speichern'}</Text></Pressable>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  kopfZeile: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  zurueck: { fontSize: 20, fontWeight: '700', color: BLAU, paddingVertical: 6 },
  titel: { flex: 1, fontSize: 16, fontWeight: '800', color: '#14213D' },
  zeile: { flexDirection: 'row', gap: 8, marginTop: 6, alignItems: 'center' },
  knopf: { flex: 1, borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  klein: { flex: 1, borderRadius: 12, paddingVertical: 9, paddingHorizontal: 4, alignItems: 'center' },
  an: { backgroundColor: BLAU },
  aus: { backgroundColor: '#E1E8F4' },
  matt: { opacity: 0.4 },
  knopfText: { color: '#FFFFFF', fontSize: 17, fontWeight: '800', textAlign: 'center' },
  ausText: { color: '#14213D', fontSize: 16, fontWeight: '700', textAlign: 'center' },
  seiteText: { fontSize: 17, fontWeight: '800', color: '#14213D', paddingHorizontal: 8 },
  hinweis: { fontSize: 17, color: '#5B6577', marginVertical: 4, lineHeight: 22 },
  fehler: { fontSize: 22, color: '#9A2A1E', marginTop: 16, lineHeight: 30 },
  eingabeBox: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 10, borderWidth: 2, borderColor: BLAU },
  eingabe: { fontSize: 24, color: '#14213D', paddingVertical: 8, paddingHorizontal: 6 },
  marke: { position: 'absolute', width: 16, height: 16, borderRadius: 8, borderWidth: 3, borderColor: BLAU, backgroundColor: 'rgba(255,255,255,0.7)' },
});
