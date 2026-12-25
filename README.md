# Mina växter

A plant-tracking web app for monsteras and other houseplants, with photo timelines, care logging, cuttings and sales. It runs on the phone through GitHub Pages and can be added to the home screen. The user interface is in Swedish.

App: https://felixbakar.github.io/mina-vaxter/

## Getting started on iPhone

1. In the original app, tap **Backup** and then **Spara backup**.
2. Open the link above, tap the share button and choose **Lägg till på hemskärmen** (Add to Home Screen).
3. Open the app from the home screen and choose **Återställ från backup**.

## Good to know

- All plants and photos are stored on the device, never in this repository. The repository contains only the app's source code.
- The home screen app and the browser have separate storage. Use Backup to move data between them.
- The branch `version-2.15` is the last version with the previous layout.
- The branch `original-1-1` is an exact copy of the original app and can be used for rollback.

## Project structure

| File | Contents |
| --- | --- |
| `index.html` | Page shell and all dialogs |
| `css/app.css` | Original design |
| `css/plus.css` | Styles for the features added in version 2 |
| `css/layout.css` | The layout of version 3: header, cards, rows, tabs, icons |
| `css/forms.css` | Forms, action lists and the image viewer |
| `css/camera.css` | The camera |
| `css/dark.css` | Colour overrides for the dark theme |
| `js/00-tema.js` | Theme selection, loaded before the first paint |
| `js/01` to `js/12` | The original app, one file per area |
| `js/13` to `js/23` | Features added in version 2 |
| `js/24-bildvisare.js` | Image viewer |
| `js/25-ark.js` | Sheets: closing by tapping outside or pulling down |
| `js/26-delbilder.js` | Pictures to share, drawn on a canvas |
| `js/27-ordning.js` | The user's own order of the plants |
| `js/28-snabbval.js` | Hold a plant in the collection to log care |
| `js/29-omplantering.js` | Repotting: pot size, soil mix and reminder |
| `js/30-tidigare.js` | Plants that died or were given away |
| `js/31-milstolpar.js` | Milestones, worked out from what is already stored |
| `js/32-alla-bilder.js` | All photos of a plant, to move or delete several at once |
| `js/33-insikter.js` | How place, season, light and feeding relate to new leaves |
| `js/34-passa-in.js` | Fits a photo to the previous one, by hand or automatically |
| `js/35-kalender.js` | Month calendar with photos, care and what is planned |
| `js/36-vattenbyte.js` | New water for cuttings, and the cuttings that are rooting |
| `js/37-sikte.js` | Says how to move the camera to repeat the previous photo |
| `js/38-stilla.js` | Keeps the plant in place when the timeline is played, compared, shared or filmed |
| `js/39-mata.js` | Measures a leaf or the height in a photo, with the pot as the ruler |
| `js/40-samma-alder.js` | Two plants beside each other at the same age |
| `js/41-rad.js` | Remarks on climate, light, late leaves, old pots and stubborn problems |
| `js/42-skotselkort.js` | A picture with the care of a plant, for whoever takes it over |
| `js/43-narbilder.js` | Close-ups, which are kept out of the timeline |
| `js/44-paminnelser.js` | The user's own reminders, for a plant or the whole collection |
| `js/45-ekonomi.js` | What the plants have cost and brought in |
| `js/46-sensor.js` | Reads the log of a thermometer or hygrometer (CSV) for a place |
| `js/47-matrunda.js` | Measures the size of several plants, or the light where they stand, one after the other |
| `js/48-vitt.js` | How much of a variegated leaf is white |
| `js/49-nytt.js` | "Nytt i appen": what is new, for the user |
| `js/50-sortera.js` | Photos of several plants from the phone, sorted in one tap at a time |
| `js/51-ljus.js` | Evens out the light between the photos of a film |
| `js/52-karta.js` | A photo of a place with a pin for every plant |
| `js/53-flyttar.js` | Remembers when a plant was moved, whether that helped, and renames places |
| `js/54-dubbletter.js` | Finds photos and entries that are there twice |
| `js/55-annons.js` | Writes an ad from what has been logged |
| `js/56-vaxtvakt.js` | A list of what to do, for whoever looks after the plants |
| `js/99-start.js` | App startup |
| `sw.js` | Service worker for offline support |
| `version.js` | Version number |
| `tester/` | Automated tests |

The scripts are classic scripts that share the global scope and are loaded in numerical order.

Icons live in the SVG sprite at the top of `index.html` and are drawn on a 24 × 24 grid with a 1.8 stroke. Use `ic("name")` in the scripts.

## Design

Photos come first, and everything around them is quiet.

- **Colours** are CSS variables in `css/app.css`, `css/plus.css` and `css/forms.css`, with the dark values in `css/dark.css`. Greens carry the interface, lime marks growth, magenta is used for the main action only, and red for problems and deletion.
- **Headings** use the class `display`, a condensed cut of the typeface. On a canvas the same style comes from `canvasFont(ctx,weight,px,true)`.
- **Corners** are shaped like a leaf: two opposite corners are large and two are small, for example `28px 6px 28px 6px`.
- **Plants** are always shown with their photo: `plantPic(p)` for the small picture, `plantRow(p,text,right)` for a row and `sheetFor(dialogId,p)` under the heading of a form.
- **Forms** are built from the parts in `css/forms.css`: `.tick` (a tile that fills when chosen), `.seg` (one of a few), `.act` (a list of actions) and `.pick` (large buttons).
- **Motion** answers something the user did, except when the leaf is drawn at launch. Nothing may depend on an animation to be visible, and `calmMotion()` respects the setting for reduced motion.

## Data

- A plant is one record in the `plants` store and always passes through `normalizePlant` when it is read, so the rest of the app can rely on its fields. A new field needs a line there.
- Save one plant with `put(p)`. Change several with `changeTogether(list, change)`, which saves all of them or none.
- A plant stands where `p.info.plats` says, and its earlier places are in `p.moves`. Call `noteMove(p, place)` before changing it, and use `placeOn(p, date)` to know where it stood. A place is known by its name only, so it is renamed with `renamePlace`.
- Images are stored separately in `photos` and `thumbs`, by the ID of the photo.
- Data that belongs to no plant is registered with `share(key, {get, set, clean, merge})` and saved with `saveShared(key, value)`. It is then loaded at startup and included in backups automatically.

## Forms

- Connect a form to its button with `savesForm(buttonId, save, fields)`. It is then saved once, however many times the button is tapped, and Enter works in the fields.
- A form with text, numbers or dates belongs in `RESUMABLE` in `js/25-ark.js`, so that it can be brought back after it has been closed by accident.
- Messages are shown with `toast(text, {label, run})`. Whatever is removed or changed in one tap should have a button that undoes it.

## Making changes

1. Edit the code. New files in `js/` or `css/` must also be added to `index.html` and to the `FILES` list in `sw.js`.
2. Bump the number in `version.js`. Otherwise installed clients never receive the update.
3. Run `node tester/kor.js`, and `node tester/monkey.js` for random taps. GitHub runs the same tests in Chromium and WebKit (the engine used on iPhone) after every push.
4. Describe the change at the top of [CHANGELOG.md](CHANGELOG.md). If it is something the user can do, add it to `NEWS` in `js/49-nytt.js` as well, in Swedish.
5. Push to `main`. The app picks up the new version the next time it is opened with a network connection.

Never commit backup files or personal plant photos.

## Language policy

All technical text is written in English: code comments, documentation, the changelog, commit messages, test descriptions and developer log messages. User-facing text in the app stays in Swedish.
