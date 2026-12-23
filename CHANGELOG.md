# Ändringslogg

Nyaste versionen överst.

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
