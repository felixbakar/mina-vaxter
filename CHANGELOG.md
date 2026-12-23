# Ändringslogg

Nyaste versionen överst.

## 2.0.0 – 2026-12-23

Allt i 1.0.0 finns kvar. Data och backupfiler har samma format, så en backup från gamla appen går rakt in.

### Nytt

- **Översikt** (ny flik): nyckeltal, kalender för två veckor framåt, nya blad per månad, vilka växter som växer snabbast och ekonomi. `js/15-oversikt.js`
- **Tillväxt** på varje växt: diagram för höjd, antal blad, största blad, PPFD, luftfuktighet och temperatur, plus prognos för nästa blad. `js/14-tillvaxt.js`
- **Ljus per dygn**: PPFD gånger lampans timmar, visat på en skala för monstera. `js/13-skotsel.js`
- **Skötsel**: logga Vattnad, Gödslad, Omplanterad och Beskuren med ett tryck. `js/13-skotsel.js`
- **Näringspåminnelse** med eget intervall per växt, även för monsteror. `js/13-skotsel.js`
- **Växtkort**: sort, plats, kruka, jord, lampa, inköp och pris. `js/13-skotsel.js`
- **Logga flera** växter samtidigt. `js/13-skotsel.js`
- **Sök, sortera och filtrera** samlingen när den har minst tre växter. `js/04-hem.js`
- **Film** av tidslinjen som går att spara eller dela. `js/16-film.js`
- **Papperskorg**: borttagna växter kan återställas i 30 dagar. `js/17-papperskorg.js`
- **App på hemskärmen** som startar utan internet och säger till när en ny version finns. `sw.js`, `version.js`, `manifest.webmanifest`, `js/18-app.js`
- **Backuppåminnelse** var 14:e dag. `js/18-app.js`

### Rättat från originalet

- Rotguiden hade fel riktvärde för perlit (stavat "Perlite" i koden men "Perlit" i listan). `js/08-rotning.js`
- Knappen "Ta bort bild" förblev röd nästa gång man öppnade en bild. `js/02-bilder.js`
- "Blad på väg" låg kvar för alltid. Nu försvinner det när det nya bladet har registrerats. `js/14-tillvaxt.js`
- Backupen byggs växt för växt, så att den inte tar slut på minnet när det finns många bilder. `js/11-backup.js`
- Fler än tre påminnelser fälls ihop. `js/04-hem.js`

## 1.0.0 – 2026-12-23

1:1-kopia av appen "Monstera Timeline" (`monstera-ny-design.html`), uppdelad i flera filer.

- `css/app.css`: all design, oförändrad.
- `js/01` till `js/99`: samma kod i samma ordning, en fil per del av appen.
- Enda ändringen i koden, `js/01-databas.js` rad 2:
  - före: `const DB_NAME = "MonsteraTimelineDB";`
  - efter: `const DB_NAME = "MinaVaxterDB";`
  - varför: appen får en egen databas och kan inte krocka med äldre växtappar på samma adress.

## 0.0.1 – 2026-12-23

- Repot skapat med en startsida som visar att GitHub Pages fungerar.
