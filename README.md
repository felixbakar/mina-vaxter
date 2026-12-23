# Mina växter

App för monsteror och andra växter, med tidslinje, skötsel, sticklingar och försäljning. Den körs i mobilen via GitHub Pages och kan läggas på hemskärmen.

Sida: https://felixbakar.github.io/mina-vaxter/

## Kom igång på iPhone

1. Tryck på **Backup** och **Spara backup** i den gamla appen.
2. Öppna sidan ovan, tryck på dela-knappen och välj **Lägg till på hemskärmen**.
3. Öppna appen från hemskärmen och välj **Återställ från backup**.

## Bra att veta

- Alla växter och bilder sparas i telefonen, inte här. Repot innehåller bara appens kod.
- Hemskärmsappen och webbläsaren har var sitt minne. Flytta mellan dem med Backup.
- Grenen `original-1-1` är en exakt kopia av den gamla appen, om du vill gå tillbaka.

## Filer

| Fil | Innehåll |
| --- | --- |
| `index.html` | Sidans grund och alla dialoger |
| `css/app.css` | Originaldesignen |
| `css/plus.css` | Allt utseende som kom i version 2 |
| `js/01` till `js/12` | Originalappen, en fil per del |
| `js/13` till `js/18` | Nytt i version 2 |
| `js/99-start.js` | Startar appen |
| `sw.js` | Gör att appen fungerar utan internet |
| `version.js` | Versionsnumret |
| `tester/` | Automatiska tester |

## När något ändras

1. Ändra koden. En ny fil i `js/` eller `css/` måste även läggas in i `index.html` och i listan `FILES` i `sw.js`.
2. Höj numret i `version.js`. Annars får telefonen inte uppdateringen.
3. Kör `node tester/kor.js`.
4. Skriv ändringen högst upp i [CHANGELOG.md](CHANGELOG.md).
5. Lägg upp på `main`. Appen visar "Ny version finns" nästa gång den öppnas med internet.

Lägg aldrig backupfiler eller egna växtbilder i repot.
