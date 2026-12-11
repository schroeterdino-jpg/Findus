# Findus: Regeln für die Arbeit

- Findus ist eine Expo-App (nur Android) für Leute, die mit Technik wenig anfangen können. Alles muss einfach, groß und auf Deutsch sein, ohne Fachwörter.
- Kleine Schritte: ein Pull Request pro Schritt, direkt auf `main`. Dino testet jeden Schritt am Handy, bevor der nächste kommt.
- Nach grünen Prüfungen darf Claude selbst mergen und sagt danach Bescheid (mit neuer Versionsnummer).
- Nur die kleinste sichere Änderung, nur betroffene Tests lokal (`npm test`, `npm run check`). Die volle Prüfung macht GitHub.
- Jeder Bericht: kurz, auf Deutsch, mit konkreten Testschritten fürs Handy, am Ende "Zu löschen: …" und "Zeitfresser: …".
- Sortier-Logik steht in `src/sorter.js` (mit Tests), Dateizugriff in `src/storage.js`, Oberfläche in `App.js`.
- Die APK steht nach jedem Merge auf main unter Releases ("neueste").
