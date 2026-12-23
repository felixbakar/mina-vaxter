# Ändringslogg

Nyaste versionen överst.

## 2.4.4 – 2026-12-24

- Rättat från originalet: monsterabladet syntes inte på växter utan bild. `css/plus.css`

## 2.4.3 – 2026-12-24

- Rättat: stor bokstav i texten om nästa blad. `js/14-tillvaxt.js`

## 2.4.2 – 2026-12-24

- Exempeltexten vid försäljning nämner inte längre någon ort, eftersom repot är publikt. `index.html`

## 2.4.1 – 2026-12-24

- Visar hur långt appen har kommit när bilder från en äldre version flyttas till den nya lagringen. `js/99-start.js`

## 2.4.0 – 2026-12-24

- Väntar en ny version när appen öppnas startar den av sig själv. Kommer den medan du använder appen kan du välja Uppdatera eller ×. `js/18-app.js`
- Bildvisaren: det går att nypa även om ett finger hamnar utanför bilden. `js/02-bilder.js`
- Dokumentera visar förra värdet i varje fält, till exempel "senast 82". `js/02-bilder.js`
- Minnet hålls nere även när en växt har väldigt många bilder. `js/01-databas.js`

## 2.3.0 – 2026-12-24

- **Ändra dokumentation**: varje post har en Ändra-knapp, även för bilden av skadat blad. `js/02-bilder.js`
- Långa dokumentationslistor visar de åtta senaste, med en knapp för resten. `js/06-vaxt.js`
- En helt tom dokumentation sparas inte längre.
- Rättat: dubbeltryck i bildvisaren missades när telefonen var upptagen, och ett enda tryck kunde zooma direkt efter start. `js/02-bilder.js`
- Bättre stöd för skärmläsare: alla dialoger, knappar och fält har namn. `js/99-start.js`
- Fler uppgifter kontrolleras när växter läses in. `js/01-databas.js`

## 2.2.0 – 2026-12-24

- **Nya sticklingar härifrån** i menyn Mer: skapar 1 till 12 sticklingar på en gång, kopplade till moderväxten, med medium, startdatum och första bild. `js/10-slakt.js`
- **Dela** på växter till salu: bild och färdig annonstext med blad, höjd, kruka och pris. `js/05-salu.js`
- **Rotning** i Översikt: hur många dagar dina sticklingar har behövt i varje medium. `js/15-oversikt.js`
- Automatiska tester körs på GitHub vid varje ändring. `.github/workflows/tester.yml`

## 2.1.0 – 2026-12-23

Lagringen är ombyggd från grunden. Gamla data flyttas över automatiskt, och backupfilen har samma format som förut.

### Snabbare och säkrare

Mätt med 12 växter och 360 bilder på 1 MB styck, i Chrome på en server (inte på en iPhone):

| | Före | Efter |
| --- | --- | --- |
| Minne efter start | 356 MB | 2 MB |
| Starttid | 927 ms | 203 ms |
| Spara ett kryss | 137 ms | 4 ms |
| Miniatyrer i växtvyn | 260 MB | 35 MB |

- Bilderna ligger i egna poster i databasen och läses in när de behövs. `js/01-databas.js`
- Riktiga miniatyrer i stället för förminskade originalbilder.
- Backupen skrivs och läses en växt i taget. En trasig fil avvisas innan något sparas. `js/11-backup.js`
- Tar utrymmet slut får du veta det, och skärmen visar det som verkligen är sparat.
- Appen klarar att iPhone stänger databasen i bakgrunden.
- Ett datum som saknas eller en trasig uppgift stoppar inte längre hela appen.
- Appen visar rätt dag även om den legat öppen över natten.
- Sidan får bara hämta typsnittet utifrån. Inget annat kan skickas eller laddas från andra adresser. `index.html`

### Nytt

- **Datum ur bilden**: väljer du en äldre bild används dagen då den togs. `js/02-bilder.js`
- **Flera bilder samtidigt**, var och en med sitt eget datum.
- **Zooma i bildvisaren**: nyp, dubbeltryck och dra.

### Borttaget

- Kod som bara gällde när appen låg i Claude, och en oanvänd funktion för att ta bort bilder.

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
