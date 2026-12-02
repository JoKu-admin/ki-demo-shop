# Fremde Bibliothek: supabase-js

| Angabe | Wert |
|---|---|
| Paket | `@supabase/supabase-js` |
| Version | **2.119.0** (veröffentlicht 04.11.2026; bewusst nicht die neueste 2.120.0 vom 30.11.2026, sondern eine Version, die mindestens zwei Wochen alt ist) |
| Lizenz | MIT, siehe `supabase-js-LIZENZ.txt` |
| Quelle | offizielles npm-Register: `https://registry.npmjs.org/@supabase/supabase-js/-/supabase-js-2.119.0.tgz` |
| Prüfsumme des Pakets (laut npm, geprüft am 02.12.2026) | `sha512-MKP49G6bJbPhvsZDegZ/IXS/ITApPgplDCF5+F65KZ5kIArS5Y90WFxwvWYALx2bsxdrSuHvkCiXHYr3dU8+sw==` |
| Datei im Projekt | `supabase-2.119.0.js` = `package/dist/umd/supabase.js` aus dem Paket, unverändert (219.856 Bytes) |
| SHA-256 der Datei | `a867edbcfb029370aeec7223dd6180b560b621fbe3bc64c6584fb0369d1b7bce` |
| `integrity` in den Seiten (SHA-384) | `sha384-uteMfOloLDGt042uDz+xHGF3ym63/WQ6rFq7murQRG8Ih7QrXGEGNtWd8688sb4O` |

Geprüft: Die Datei enthält kein `eval` und kein `new Function` (läuft mit der strengen Content-Security-Policy) und lädt nichts von fremden Servern. Sie stellt im Browser `window.supabase.createClient` bereit.

**Aktualisieren:** neue Version aus dem npm-Register laden, Prüfsumme gegen die Angabe von npm prüfen, Datei mit Versionsnummer im Namen ablegen, `integrity` in allen Seiten anpassen, diese Tabelle nachführen. Die Datei nie von Hand ändern. `.gitattributes` in diesem Ordner verhindert, dass Git die Zeilenenden umwandelt.
