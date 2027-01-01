# Mein 2027 Tracker

Web-App fürs iPhone ohne Konto, ohne Werbung, ohne Server-Daten. Die Dateien müssen einmal unter einer https-Adresse liegen; danach läuft die App offline.

## Auf das iPhone holen
1. GitHub Pages einschalten: im Repository *Settings → Pages → Deploy from a branch*, Branch `main`, Ordner `/ (root)`, *Save*. Nach ein bis zwei Minuten steht dort die Adresse. (Ein anderer Webspace geht genauso.) Es werden nur die Programmdateien veröffentlicht, niemals Einträge oder Fotos.
2. Die Adresse auf dem iPhone in **Safari** öffnen.
3. **Teilen → Zum Home-Bildschirm** und die App ab dann nur noch über das Symbol öffnen. Safari und Home-Bildschirm haben getrennte Speicher.

## Gut zu wissen
- Einträge und Fotos liegen nur auf diesem iPhone. Wer das Symbol löscht, löscht die Daten. Regelmäßig unter *Einstellungen → Sicherung* sichern.
- Adresse nicht wechseln, ohne vorher zu sichern: Die Daten hängen an der Adresse.
- Erinnerung: *Einstellungen → Tägliche Erinnerung* legt einen täglichen Kalendertermin an.
- Wetter: Open-Meteo.com (CC BY 4.0). Schriften Fredoka und Nunito (OFL), Icons Lucide (ISC).

## Für Änderungen
Kein Build nötig. Nach jeder Änderung in `sw.js` die `VERSION` erhöhen, sonst bleibt die alte Fassung im Offline-Speicher.
