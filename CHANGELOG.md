# Changelog

Newest version first. The app's user interface is in Swedish, so Swedish UI labels are quoted as they appear in the app.

## 3.52.0 – 2026-12-25

- The light is measured plant by plant from the map of a place: "Ljus" marks plants without a reading where they stand with a question mark, and "Mät ljuset, växt för växt" goes through them in the order of the shelves. `lightTour` in `js/52-karta.js`, `startTour` in `js/47-matrunda.js`
- "Att tänka på" tells whether new leaves come clearly faster or slower since a plant was moved, once there are two gaps between leaves on both sides of the move. `moveEffect` in `js/53-flyttar.js`

## 3.51.1 – 2026-12-25

- A plant that has been moved is judged by its new place. Remarks, the daily light, the care card and the map used the last reading from the old place. The air is now taken from the latest reading at the new place, and the light has to be measured again. `readingHere` in `js/53-flyttar.js`, `latestClimate` in `js/41-rad.js`

## 3.51.0 – 2026-12-25

- When a backup is restored, "Välj vilka växter" restores some of the plants and leaves everything else in the app as it is. The list says which of them the app already has. `choosePlants` in `js/11-backup.js`
- The dates on the photos for an ad can be read on bright photos too.
- A question without a field focuses its heading, so that no button looks chosen from the start.

## 3.50.0 – 2026-12-25

- When the map of a place shows the days to the next watering, all plants there that need water can be logged with one tap. `waterHereHtml` in `js/52-karta.js`

## 3.49.2 – 2026-12-25

- The collection can be sorted by "Där de står": place by place, and along the shelves where a place has a map. `visiblePlants` in `js/04-hem.js`

## 3.49.1 – 2026-12-25

- Going back from an empty collection to the overview or the sales of the other one opens it, and not the start of the collection. `syncView` in `js/03-navigering.js`

## 3.49.0 – 2026-12-25

- "Lista till en växtvakt" in the planning part of the overview: a text with everything that has to be done while the user is away, day by day, and what to do before leaving. The pictures that go with it tell which plant is which: the maps with names on them, and a photo of each of the other plants. `js/56-vaxtvakt.js`

## 3.48.1 – 2026-12-25

- When a plant has been marked as sold, the message offers its care card for the buyer.
- A place that is typed with other capitals than before is the same place. `knownPlace` in `js/53-flyttar.js`

## 3.48.0 – 2026-12-25

- "Annons" on a plant that is for sale opens a sheet with a heading, a text and photos, written from the log. All of it can be changed, copied and shared, with as many photos as wanted. A problem that the plant has, or had in the last two months, is part of the text. It replaces the short text that was shared with a single photo. `js/55-annons.js`

## 3.47.0 – 2026-12-25

- The photo round and the measuring round go one place at a time, and on a place with a map one shelf at a time from the left. `walkOrder` in `js/52-karta.js`
- A film can be made sharper, 1080 × 1350 instead of 720 × 900. `js/16-film.js`

## 3.46.2 – 2026-12-25

- "Leta efter dubbletter" and "Sortera in bilder" compare colours as well as brightness, so that photos of different plants in front of the same or an equally bright wall are not taken for the same photo. `sameColours` in `js/50-sortera.js`
- Fast taps in the map of a place put out one plant each while the phone is busy saving. `setPins` in `js/52-karta.js`

## 3.46.1 – 2026-12-25

- When several photos are added, those that the plant already has are left out, and the message says how many. For a single photo the form says where it already is. `hasPhoto` in `js/02-bilder.js`

## 3.46.0 – 2026-12-25

- The map of a place can show names, light, days to the next watering or the number of leaves instead of pictures. With the light measured at every plant it becomes a map of the light in the cabinet. `MAP_VIEWS` in `js/52-karta.js`
- Photos are made smaller with the best smoothing the browser has. `resizeImage` in `js/01-databas.js`

## 3.45.1 – 2026-12-25

- "Sortera in bilder" recognises photos that the app already has. It only worked for small photos, not for those of a phone, since a canvas skips pixels when a large picture becomes very small. Each photo is also decoded fewer times. `squaresOf` in `js/50-sortera.js`
- Holding a pin in the map of a place opens the quick log, as for a plant in the collection.

## 3.45.0 – 2026-12-25

- "Leta efter dubbletter" in the settings finds photos from the same day that look the same, also on two different plants, and entries, plants, wishes, reminders and costs that are there twice. It is meant for what the double taps fixed in 3.42.1 and 3.42.2 may have left behind. Nothing is removed until the user says which one, and a removal can be undone. `js/54-dubbletter.js`
- The button in a message can be tapped while a sheet is open. `hostToast` in `js/03-navigering.js`

## 3.44.0 – 2026-12-25

- Moves are remembered. "Flyttad till Fönstret" is shown among the events of the plant, readings without a place are counted where the plant stood that day, and "Vad ger blad?" leaves out a leaf that was on its way during a move. `js/53-flyttar.js`
- A place can get another name. Plants, readings, sensor logs, moves and the map follow along. The name of an existing place joins the two, after a question. Before, a new name left the old readings behind. `renamePlace` in `js/53-flyttar.js`

## 3.43.1 – 2026-12-25

- The map of a place is also shown in the collection when only that place is chosen, and under "Om växten", where the pin of the plant is marked. `mapPicture` and `whereHtml` in `js/52-karta.js`
- A place that has been given a new name can take over the map of the old one.

## 3.43.0 – 2026-12-25

- A place can have a map: a photo of the cabinet, shelf or window, with a pin for every plant that stands there. A pin opens its plant and shows when there is something to do. Pins are placed by tapping the photo, dragged to move, and tapped to be placed again. `js/52-karta.js`
- The reminder about feeding can be undone, like the one about watering. `feedNow` in `js/13-skotsel.js`
- The part of a backup that holds everything outside the plants may be longer than 6 MB. `readExtras` in `js/11-backup.js`

## 3.42.2 – 2026-12-25

- A form is saved once, however many times the button is tapped. While the phone was busy saving photos, a second tap created the plant, the wish, the reminder, the cost, the problem or the logged care once more. The button is dimmed when saving takes a while. `savesForm` in `js/03-navigering.js`, which also replaces the separate guards some forms had.
- "Köpt" on a wish could create the plant twice, and a second tap on "Vattnad" removed the button that undoes the first.
- A double tap on a button at the bottom of a sheet no longer reaches what is behind the sheet.

## 3.42.1 – 2026-12-25

- A double tap no longer counts twice. In the photo round the second tap photographed the next plant with the picture of the one before. In the list of reminders it answered the next reminder, or removed the button that undoes the first tap. The measuring round and "Sortera in bilder" had the same weakness. `restAfterTap` in `js/03-navigering.js`
- "Jämför platserna" goes through the measurements once instead of three times. `js/19-platser.js`

## 3.42.0 – 2026-12-25

- "Dela alla i en bild" under "Till salu" puts every plant for sale in one picture with its name and price, and "Samlingen som bild" in the overview does the same for the collection. `wallImage` in `js/26-delbilder.js`

## 3.41.0 – 2026-12-25

- "Jämna ut ljuset" in "Gör film" lifts dark photos to the brighter ones around them and takes away a cast from a lamp, so that the film does not flicker. The photos themselves are not changed. `js/51-ljus.js`
- "Håll växten stilla" in the film form starts out the same as in the timeline.

## 3.40.0 – 2026-12-25

- "Sortera in bilder" in the overview, for photos taken with the phone's own camera. Choose photos of several plants at once, and tap the plant that each of them shows. The date is read from the photo, a photo that the app already has is recognised, a step can be undone, and a new plant can be created on the way. New leaves are marked in the summary at the end. `js/50-sortera.js`
- The question that is asked before a sheet closes by accident is now chosen in one place. `closeQuestion` in `js/25-ark.js`

## 3.39.0 – 2026-12-25

- "Jämför platserna" draws the light, humidity and temperature of up to four places in one chart, for the last three months, with the average of each place and the good range shaded. It shares its code with "Jämför tillväxt". `COMPARE` and `comparisonHtml` in `js/19-platser.js`
- With "Håll växten stilla" turned on, the plant is also in the same place in the "Jämför" slider, in "Dela som bild" and in "Tidslinjen som bild". `steadyPlaces` and `placeIn` in `js/38-stilla.js`, `drawPhoto` in `js/26-delbilder.js`
- Edges that a moved photo does not reach show the photo itself instead of a bright strip.

## 3.38.0 – 2026-12-25

- "Nytt i appen" in the settings lists what can be done and where it is. After an update a message offers the list, with what has arrived since the version that was used before marked. `js/49-nytt.js`

## 3.37.0 – 2026-12-25

- When the phone gets full while several photos are added, the app says how many were saved and closes the form. It used to say that nothing had been saved and keep the form open, so trying again added the first photos twice. `saveMany` in `js/02-bilder.js`
- When the phone gets full while a backup is restored, the app says how many plants were restored and that the same file can be restored again. `js/11-backup.js`

## 3.36.0 – 2026-12-25

- Changes to several plants are written in one transaction, so that all of them are saved or none: "Logga flera", watering and feeding everything that is due, new water for cuttings, the order of the plants, the leaves marked after a photo round, and moving a family to the other collection. If the phone ran out of space half way, some plants used to be changed and others not, while the message said that nothing had been saved. `changeTogether` and `putTogether` in `js/01-databas.js`

## 3.35.1 – 2026-12-25

- The measuring round waits until everything has been saved before it says how many plants were measured, and leaves out those that could not be saved. `js/47-matrunda.js`

## 3.35.0 – 2026-12-25

- "Blad för blad" shows the size of each leaf, and how white it is, when that was measured on the day of its photo. `leafSizeText` in `js/14-tillvaxt.js`
- The photo round said that a photo had been saved before it was. It now says that it has been taken, and still reports if saving fails. `js/20-fotorunda.js`

## 3.34.0 – 2026-12-25

- The log of a sensor may contain light, as PPFD or lux. Only the hours when the lamp is on are counted, lux is turned into PPFD with a rule of thumb for white LED lamps (60 lux per PPFD), and the daily light of the plants at the place is worked out from it. `js/46-sensor.js`, `dliInfo` in `js/13-skotsel.js`

## 3.33.2 – 2026-12-25

- "Vitt" says that the outline has to follow the edge of the leaf, since a light wall behind it is counted as white. `js/48-vitt.js`
- The main button of a form is dimmed until there is something to save. `css/forms.css`

## 3.33.1 – 2026-12-25

- "Fukta mosspinnen" is among the suggested reminders for a plant. `CHORE_PRESETS` in `js/44-paminnelser.js`

## 3.33.0 – 2026-12-25

- "Vitt" in "Mät i bilden" works out how much of a variegated leaf is white, from an outline drawn with the finger. What counts as white is marked, so that the result can be judged. It is saved as a reading of its own and drawn as a curve. `js/48-vitt.js`
- The camera no longer says how to move, unless it is turned on under "Kameran" in the settings. `js/37-sikte.js`
- A plant whose cuttings have been sold shows what is left after its own price, for pots that are bought to be divided.
- Each way of measuring in a photo describes itself in `MEASURE_MODES`, `js/39-mata.js`.

## 3.32.0 – 2026-12-25

- During the first week of a month the collection shows what happened in the one before: new leaves, photos, the plant with the most leaves and the one that grew the most. It can be shared as the picture of the month. `monthRecapHtml` in `js/21-vaxtaret.js`
- "Rotutveckling" is no longer shown, empty, on plants that are not cuttings and have no photos of roots.

## 3.31.0 – 2026-12-25

- A cutting that has been sold, given away or has died no longer keeps counting its days, and the family tree says what became of it. `goneOn` and `goneText` in `js/30-tidigare.js`
- A plant that has been sold is no longer offered care, reminders and repotting, and the sale is among its events and in the calendar.
- "1 månader sedan" was shown after two months, since the number was rounded down. Longer times are given in years. `agoText` in `js/13-skotsel.js`

## 3.30.0 – 2026-12-25

- "Mät växter" in "Logga flera" goes through the chosen plants one at a time and asks for height, leaves and the largest leaf, with the latest values in the empty fields. Enter goes to the next field and the next plant. `js/47-matrunda.js`
- Everything stored outside the plants (mixes, wishes, reminders, costs, sensor readings) is registered with `share()` by the module that owns it, and is loaded, backed up and restored in one place. `js/01-databas.js`

## 3.29.0 – 2026-12-25

- Leaves can be counted in a photo: "Antal blad" in "Mät i bilden" numbers every leaf that is tapped, and saves the number on the day of the photo. `js/39-mata.js`
- The forms for reminders, costs, photo reminders and sensor readings can be brought back when they are closed by accident, like the others. A test makes sure that new forms are not forgotten. `RESUMABLE` in `js/25-ark.js`

## 3.28.0 – 2026-12-25

- "Läs in mätvärden från en sensor" under "Platser" reads the log of a thermometer or hygrometer, saved as a CSV file from its app. The columns, the separator, the date format and Fahrenheit are recognised. Each day becomes an average with the lowest and highest, drawn as an area in the chart of the place, and the remarks and the care card of the plants that stand there use them. `js/46-sensor.js`
- Messages with a button could reach outside the right edge of the screen. `css/app.css`

## 3.27.0 – 2026-12-25

- "Senaste bilder" under "Samlingen" shows the latest photos of all plants, and "Alla" opens every photo in the collection by month. `js/32-alla-bilder.js`
- The charts of temperature and humidity shade the values that suit monstera. `goodRange` in `js/41-rad.js`
- The screen stays on while a film is made, a backup is made or restored, several photos are added and the camera is open. The phone pauses the app when the screen turns off, which used to stop the work. `keepScreenOn` in `js/01-databas.js`
- The choice of how often in "Ny påminnelse" was cut off on narrow phones.

## 3.26.0 – 2026-12-25

- "Tidslinjen som bild" in the menu of a plant makes one picture of up to twelve photos, evenly spread from the first to the latest. `seriesImage` in `js/26-delbilder.js`
- "Ekonomi" counts soil, pots, lamps and other costs, and can be shown for one year at a time. The costs are part of the backup. It also shows which plants have sold the most cuttings, and a plant shows what its cuttings have been sold for. `js/45-ekonomi.js`

## 3.25.0 – 2026-12-25

- Photos can belong to a problem. "Fota" on the card of a problem takes a close-up for it, and the card shows them in order with the day of the problem, so that it is clear whether it gets better. `issuePhotos` in `js/22-halsa.js`
- "Bildpåminnelse" in the menu of a plant sets how often a new photo is asked for: every week, every other week, every month or never, for one plant or all of them. `js/44-paminnelser.js`
- The height chart and the milestones say when the next round height is reached at the pace of the latest three months. `heightGoal` in `js/31-milstolpar.js`

## 3.24.0 – 2026-12-25

- "Egna påminnelser": anything that comes back or has to be done once, for one plant or for the whole collection. They are listed under "Planering" and "Skötsel", appear among the other reminders, in "Kommande" and in the calendar, and are part of the backup. "Vrid växten" and "Torka av bladen" are tied to the care log, so doing one does the other. `js/44-paminnelser.js`

## 3.23.0 – 2026-12-25

- The app keeps count of the leaves. "Tappade blad" can be filled in when documenting, and "Blad för blad" says how many leaves there are now: the latest count, plus the new and minus the lost ones since. The ad and the care card use the same number. `leavesNow` in `js/14-tillvaxt.js`
- Two more kinds of care: "Avtorkad" for wiped leaves and "Vriden" for a turned plant. `CARE` in `js/13-skotsel.js`
- All plants are read in one transaction at startup instead of one each, dates are compared without language rules (`byDate`), and checked dates are remembered. The calendar and the places read each entry once. `js/01-databas.js`, `js/19-platser.js`, `js/35-kalender.js`

## 3.22.0 – 2026-12-25

- A photo can be marked as "Närbild". Close-ups are left out of the timeline, the film, the comparisons and the camera's previous photo, but still count as photos and new leaves. They have a row of their own under "Tillväxt", and several can be marked at once under all photos. `js/43-narbilder.js`
- "Dela skötselkort" makes a picture for whoever takes over a plant: how it is watered and fed, its light, air, soil and pot. Notes, prices and places are never on it. `js/42-skotselkort.js`
- The three parts of the overview did not fit on the smallest phones. `css/layout.css`

## 3.21.0 – 2026-12-25

- The overview is divided into "Planering", "Tillväxt" and "Samlingen". It used to be one page, about seven screens long. The row of shortcuts is no longer needed. `renderStats` in `js/15-oversikt.js`
- "Att tänka på" under "Skötsel" gives short remarks from the plant's own figures: temperature, humidity and light outside the guidelines for monstera, a late leaf, an old pot, and a problem that remains after several treatments. Each can be hidden for a month. `js/41-rad.js`
- Places say when they are too dry, cold or warm for monstera.
- "Antal växter" shows the size of the collection over time. `sizePoints` in `js/15-oversikt.js`
- Charts of things that are counted have whole numbers on the axis.
- The stored places of photos in the steady timeline are cleared when a backup is restored, since a photo in the file may have been turned or cropped. `js/11-backup.js`

## 3.20.0 – 2026-12-25

- A month in the calendar can be shared as a picture, with the photos in the days. `monthImage` in `js/35-kalender.js`
- "Samma ålder" in the overview shows two plants beside each other as they looked the same number of days after the start, for example cuttings in different media. `js/40-samma-alder.js`
- Pictures to share are drawn, kept and shared by one function (`shareImage` in `js/26-delbilder.js`) instead of one per picture.

## 3.19.0 – 2026-12-25

- "Mät i bilden" in the photo viewer: a line across the pot, whose width is known, is the ruler for a second line over a leaf or along the plant. The result is saved as "Största blad" or "Höjd" on the day of the photo. A magnifying glass shows the spot under the finger. The form says that the measure is approximate. `js/39-mata.js`
- "Blad för blad" says how long the leaf on its way has been visible and how long leaves usually take to unfold. `unfurlTimes` in `js/14-tillvaxt.js`

## 3.18.1 – 2026-12-25

- The view for fitting a photo was completely black on tablets, computers and phones held sideways. A test now opens the camera and the fitting on four screen sizes. `css/layout.css`
- With the phone held sideways, the camera and the fitting show the picture to the left and the controls to the right, and the buttons on the large photo are no longer covered by the bar at the bottom. `css/camera.css`
- The installed app may be turned sideways on Android tablets. `manifest.webmanifest`

## 3.18.0 – 2026-12-25

- A button beside the play button keeps the plant in place while the timeline is played or scrubbed. Every photo is fitted to the one before, without changing the photos. The places are stored, so only new photos have to be fitted. Films use the same places. `js/38-stilla.js`
- The sliders in the camera were almost invisible in Safari, whose own track is black. `css/camera.css`

## 3.17.0 – 2026-12-25

- The camera says how to move to repeat the previous photo ("Gå närmare", "Rikta åt höger", "Luta åt vänster"), and the frame turns green when it is right. Nothing is said when the two cannot be compared. `js/37-sikte.js`
- "Logga flera" can photograph the chosen plants one after the other. `js/13-skotsel.js`
- Fitting a photo to the previous one takes about half the time, with the same accuracy in the test pictures. `js/34-passa-in.js`
- Tests run several at a time in Chromium, and corrupt data is tried in the new fields, forms and tabs as well. `tester/kor.js`, `tester/fuzz.js`

## 3.16.0 – 2026-12-25

- Cuttings in water can be reminded of new water. "Nya sticklingar" turns it on for a week at a time, and "Stickling och släkt" changes the interval. It ends when the cutting is potted or moved to another medium. `js/36-vattenbyte.js`
- "Rotning" in the overview shows every cutting that is rooting, on its way through the days when roots usually show.
- The Excel export includes the size of the new pot.
- Singular forms were wrong in a few places ("1 dagar", "Titta på dem" about one plant).
- The plant page is built by smaller functions, all reminders are described in one table (`DUE_KINDS` in `js/04-hem.js`), and plants are looked up with `plantById`. The result is identical in 40 compared views.

## 3.15.0 – 2026-12-25

- "Kalender" in the overview: one month at a time with photos, watering, feeding and problems per day, and what is planned ahead. Tapping a day lists it. It replaces the short list "Senaste". Waterings from the drop are included. `js/35-kalender.js`
- The watering form suggests "Som du brukar", the interval that matches the latest waterings, with the season taken into account. `ownInterval` in `js/09-vattning.js`
- The film form could show black corners in Chrome, and its choices are now visible without scrolling on most phones.

## 3.14.0 – 2026-12-25

- A photo can be fitted to the previous one: drag, pinch and turn it under the previous photo, or let the app find the place. The button is on the photo in "Ny bild" and "Redigera bild". Edges the photo does not reach are filled with its own blurred colours. `js/34-passa-in.js`
- "Håll växten stilla" for films fits every photo to the one before, so that only the growth moves. `filmFits` in `js/16-film.js`
- The camera compares with the photo that is closest in time.

## 3.13.0 – 2026-12-25

- "Alla bilder": every photo of a plant in one place, by year, including root photos. Several can be chosen and moved to another plant or deleted at once, and undone. Opened from the number of photos on the plant page. `js/32-alla-bilder.js`
- "Vad ger blad?" in the overview compares how quickly new leaves come by place, season, light and feeding. Groups with fewer than two gaps are left out, and the page says when the figures are uncertain. `js/33-insikter.js`
- Moving and deleting one photo use the same code as moving and deleting several. `js/02-bilder.js`
- Headings no longer reach the button beside them while the web font is loading.
- The overview is drawn faster with a large collection, since date calculations are remembered. `dayNum` in `js/01-databas.js`
- "Milstolpar" under "Om växten": leaves, size, height, roots, cuttings and time at home, worked out from what is already stored. The next one is shown first, and a milestone is mentioned on the photo in the collection on the day itself. `js/31-milstolpar.js`
- "Dött eller bortskänkt" in the plant menu: the plant leaves the collection, the reminders and the averages, but keeps its photos and history under "Tidigare växter" in the overview. Until now the only choice was to delete it. `js/30-tidigare.js`
- The rooting section says how many cuttings survived, when some did not.
- Declarations that later rules always override were removed from the stylesheets.

## 3.11.0 – 2026-12-25

- "Planta om" is new: old and new pot size with a pot drawn to scale, how much soil is needed, and a soil mix in parts that is remembered and converted to decilitres. It updates the plant card and is saved as documentation. A reminder after one to three years is optional. `js/29-omplantering.js`
- "Kruka och jord" under "Skötsel" shows the pot, its volume, the soil and the latest and next repotting.
- "Blad för blad" under "Tillväxt" shows every new leaf with its photo, number and the days since the one before, with the next leaf last in the row. It replaces the bars and the forecast box. `leavesHtml` in `js/14-tillvaxt.js`
- Repotting is marked in the growth chart, so that its effect can be seen.
- Logging "Omplanterad" with one tap offers to fill in the pot.
- The mark for a problem on the "Skötsel" tab was almost invisible in the dark theme, and had the colour of growth when the tab was open.

## 3.10.0 – 2026-12-25

- New camera view. The previous photo is a button that turns the overlay on and off, the strength is remembered, thirds are drawn when there is nothing to aim at, and the lamp and zoom are shown on phones that offer them. `js/12-kamera.js`, `css/camera.css`
- "Min ordning" can now be changed. It was listed among the sort options but there was no way to set it. Choose "Ändra min ordning" in the sort menu and drag the plants. New plants come last. `js/27-ordning.js`
- Holding a finger on a plant in the collection opens "Gjort idag" for it, so that watering and care can be logged without leaving the list. `js/28-snabbval.js`
- "Då och nu" at the end of the collection shows the first and latest photo of a plant, a new one every day. `thenNowHtml` in `js/04-hem.js`
- A search or filter no longer follows along to the other collection.
- A photo with a new leaf is marked with a small leaf in the comparison instead of text that wrapped.

## 3.9.1 – 2026-12-24

- A wish with a link made the overview wider than the screen on the smallest phones (320 px). `css/plus.css`

## 3.9.0 – 2026-12-24

- Forms are lifted above the keyboard, so that "Spara" and the field being filled in are visible while typing. Safari lays the keyboard over the page, which hid the buttons at the bottom. Tested with a simulated keyboard only. `liftSheets` in `js/25-ark.js`
- The design is described in `README.md`.

## 3.8.0 – 2026-12-24

- Saving a photo with "Nytt blad" shows which leaf it is ("Nytt blad! Nummer 5 på Albo #1"), with a leaf that is drawn beside the text. `leafToast` in `js/02-bilder.js`
- The tiles under "Gjort idag" answer a tap with a small movement.

## 3.7.0 – 2026-12-24

- "Önskelista" and "Platser" are drawn as matching cards. A wish shows its price in large figures, and a place shows photos of the plants that stand there. `js/23-onskelista.js`, `js/19-platser.js`
- Closing "Ny bild" with an unsaved photo by pulling down, tapping outside or pressing Escape now asks first. A photo taken with the camera in the app exists nowhere else until it is saved. `js/25-ark.js`
- A question that opened right after another one could close by itself. `ask` in `js/03-navigering.js`
- The dots over Ä and Ö in the headings of forms were partly covered by the handle.

## 3.6.1 – 2026-12-24

- The overview was slow with a very large collection after 3.2.0 (1.9 s for 200 plants with 120 entries each, now 0.16 s). Notes are written out only when they are shown, and number formatters are reused. `js/06-vaxt.js`, `js/13-skotsel.js`
- A long plant name no longer pushes the number of leaves out of the shared year picture. `js/21-vaxtaret.js`

## 3.6.0 – 2026-12-24

- Long names get a smaller size on the photo, on the sale card, in the film and in shared pictures. A name of 60 characters used to cover the whole plant. `longNameStyle` in `js/09-vattning.js`
- The plant page ends with a shelf of the other plants, those standing in the same place first. `shelfHtml` in `js/06-vaxt.js`
- A chosen filter or measurement is scrolled into view, for example when a place is opened from the overview. `revealChosen` in `js/04-hem.js`

## 3.5.0 – 2026-12-24

Pictures to share.

- "Jämför" has a new button, "Dela som bild". It puts the two chosen photos beside each other with the days, the dates, the name and the number of new leaves. `js/26-delbilder.js`
- The film shows the name and the day in the same way as the photo in the plant view. `js/16-film.js`
- Shared pictures use the condensed headings of the app.
- New leaves are drawn as leaves under the growth curve. `js/14-tillvaxt.js`

## 3.4.0 – 2026-12-24

Forms behave like sheets on a phone.

- Every form has a handle at the top. Pulling it down closes the form, and a quick flick is enough. `js/25-ark.js`, `css/forms.css`
- A form that is closed with unsaved changes, by pulling, tapping outside or pressing Escape, can be opened again with everything still filled in ("Fortsätt"). "Avbryt" still closes without asking.
- One listener per dialog replaces twelve separate ones for tapping outside. This now also works for "Släktträd", "Stickling och släkt" and "Film".

## 3.3.0 – 2026-12-24

The sale view, tablets and computers.

- Plants for sale are shown on cards that look like an ad: a large photo with the name and the price on it, then the note. `js/05-salu.js`, `css/layout.css`
- "Sålda" and "Papperskorg" show the photo of each plant.
- After a photo round, "Nytt blad" is a tile to tap and a bad photo is removed with the bin next to it. `js/20-fotorunda.js`
- The page behind the "Mer" menu is dimmed.
- Wide screens use their width. The plant photo and the timeline stay in place on the left while the content scrolls on the right, the collection has four columns and the overview two, and forms open in the middle of the screen.

## 3.2.0 – 2026-12-24

The plant page opens with the photo.

- The latest photo fills the top of the page from edge to edge, with the name and the day on it. Reminders and figures come after the timeline. `js/06-vaxt.js`, `css/layout.css`
- Swiping sideways on the large photo moves along the timeline.
- A plant without photos has the same page with a large leaf and a button for the first photo.
- "Händelser" is a stem with a symbol for each event. Photos are shown as themselves and open when tapped, and measurements are written out.
- The date menus under "Jämför" show the whole date, and the two buttons below are on the same line.
- Measurements under "Dokumentation" use a decimal comma like the rest of the app.
- If Safari cannot read a new photo while saving it, the app tries again instead of giving up. `js/01-databas.js`
- Tests: no name may be declared twice in the shared scope, and no view may show `NaN` or `undefined`. `tester/kor.js`

## 3.1.0 – 2026-12-24

The forms, the image viewer and the first page get the look of version 3.

**Forms**

- Every form is named after what it does ("Vattning", "Näring", "Växtkort") and shows the photo and name of the plant below. Before, the heading was only the name of the plant. `sheetFor` in `js/03-navigering.js`, `css/forms.css`
- "Ny bild" starts with two large buttons, "Ta bild" and "Välj bild". Once a photo is chosen they shrink, and the photo is shown with a turn button in its corner.
- What the photo shows ("Blad på väg", "Nytt blad", "Rötter") and the care log ("Vattnad", "Gödslad") are tiles that fill with green when tapped. Checkboxes are small leaves.
- "Dokumentera" is divided under headings and has an icon for each measurement.
- "Logga flera" shows the photo of every plant in the list.
- "Backup och inställningar" shows the latest backup next to the button that makes a new one, and explains that everything is stored on the device only.

**Image viewer**

- The photo follows the finger. Swiping shows the next photo beside the current one, and pulling down closes the viewer. `js/24-bildvisare.js`
- The date is followed by the position in the timeline, the number of days since the first photo and the note.

**Other**

- The first page of an empty collection opens with a large leaf that draws itself.
- Messages at the bottom of the screen use its full width, so most of them fit on one or two lines.
- The film preview no longer has green bars on both sides.
- Reopening a photo form immediately after closing it could clear the new form. `js/02-bilder.js`
- All form styles have moved to `css/forms.css`.

## 3.0.0 – 2026-12-24

A new layout. The colours, the typeface and the leaf-shaped corners are the same, but photos now come first and everything around them is quieter. The previous look is kept in the branch `version-2.15`.

**Collection**

- The header is one line instead of three, and search, filters and sorting share one row. The first plants are visible on the first screen. `js/04-hem.js`, `css/layout.css`
- Reminders are cards in a row to swipe through ("Att göra"), with the photo of the plant and an icon for the task. When nothing is due, the app says what comes next.
- Marking a plant as watered from a reminder, and recording the first roots, can be undone. `js/09-vattning.js`, `js/08-rotning.js`
- At most two labels per photo, placed at the bottom so that the plant is not covered.
- Coming back from a plant returns to the same place in the list, and the photo grows into the plant view where the browser supports it. `js/03-navigering.js`

**Plant view**

- Everything below the photo is divided into three tabs: "Tillväxt", "Skötsel" and "Om växten". A dot shows that the plant has a problem. `js/06-vaxt.js`
- Documentation entries are deleted from the edit dialog, so the list is calmer. `js/02-bilder.js`

**Overview**

- Every new leaf is drawn as a leaf on that month's plant. Bars are used if a month has more than six. `js/15-oversikt.js`
- The agenda, recent events, ranking and family tree show the photo of each plant. Tasks for the same plant on the same day are one row.

**Everywhere**

- One set of line icons replaces all emojis. A test makes sure that every icon exists and that no emoji returns. `index.html`
- The buttons of a dialog stay visible while a long form scrolls.
- Photos fade in on a calm placeholder instead of flashing dark.

## 2.15.0 – 2026-12-24

- **Curves per place** ("Kurva" under "Platser" in the overview): light, humidity and temperature over time, with lowest, highest and average. `js/19-platser.js`
- New readings remember where they were taken, so they stay with the place when a plant is moved. `js/19-platser.js`, `js/13-skotsel.js`, `js/02-bilder.js`
- **Share a photo** ("Dela") directly from the image viewer. `js/02-bilder.js`
- Fixed: a plant that had just been created could not be documented until the app was reloaded, and could stop the search and the Excel export. Found by the random tap test. `js/02-bilder.js`
- Fixed: the error page could appear for a moment when a waiting update was activated while the app was still loading. Updates now wait until everything has loaded. `js/18-app.js`
- If a file cannot be loaded, the app tries once more and then explains what is wrong, instead of blaming the database. `js/00-tema.js`
- Fixed: a shortcut in the overview stopped working once its section had been redrawn. `js/15-oversikt.js`

## 2.14.0 – 2026-12-24

- **One tap for everything that is due**: two or more watering or feeding reminders share a row with "Alla vattnade" or "Alla gödslade", which can be undone. "En i taget" opens the list. `js/04-hem.js`, `js/13-skotsel.js`
- **Turn a photo** ("Rotera bilden") and **move it to another plant** ("Hör till") in the photo dialog. Both plants are written in one transaction. `js/02-bilder.js`, `js/01-databas.js`
- The leaf in the header is drawn when the app starts. Turned off when the device is set to reduce motion. `css/plus.css`
- Fixed: undoing the latest watering removed an older one if the latest had been logged under "Skötsel" or in the documentation. `js/09-vattning.js`
- Fixed: setting "Senast vattnad" to a day before a documented watering appeared to work but had no effect. The app now says where to change it.
- Fixed: a backup made between midnight and 01:00 (02:00 in summer) was shown with yesterday's date. `js/11-backup.js`
- Fixed: editing a cutting while its parent was in the trash removed the link to the parent. `js/10-slakt.js`
- Fixed: cuttings accepted dates in the future.
- The watering log keeps 400 entries per plant instead of 80, so that the year in review counts every watering.

## 2.13.0 – 2026-12-24

- **Search in notes**: the search field also finds text in photo notes, documentation, plant cards and problems, and shows the matching note. `js/04-hem.js`
- **Export measurements to Excel** in the backup and settings dialog: a CSV file with all documentation, formatted for Swedish Excel. Notes can never run as formulas. `js/11-backup.js`
- New random tap test that runs in both engines on GitHub. `tester/monkey.js`, `tester/server.js`

## 2.12.1 – 2026-12-24

- The test suite now also runs in WebKit, the engine behind Safari and every browser on iPhone. All tests pass there, including the database, backups, camera and photo round. `.github/workflows/tester.yml`, `tester/kor.js`
- Screenshots from both engines are attached to every test run on GitHub.
- Fixed in WebKit: select menus were drawn with a grey system background. `css/plus.css`
- Dialogs focus their heading instead of the first field, so that the keyboard does not open unexpectedly on a phone. `js/99-start.js`
- Long problem names no longer widen the overview.

## 2.12.0 – 2026-12-24

- **Fertilizer mix** ("Blandning" in the feeding dialog): enter the dose from the bottle, the amount of water and full, half or quarter strength. The result is remembered and shown in the feeding reminder. `js/23-onskelista.js`
- **Wish list** ("Önskelista" in the overview): name, price, link and note. "Köpt" turns a wish into a plant with purchase date and price. `js/23-onskelista.js`
- Both are stored in a new database store and included in complete backups under `extras`. Older backups can still be imported. `js/01-databas.js`, `js/11-backup.js`
- Shortcuts to every section at the top of the overview. `js/15-oversikt.js`

## 2.11.0 – 2026-12-24

- **Health** ("Problem" in the "Mer" menu): track pests and other problems from discovery to solved, with a reminder for repeated treatments, undo, and the plants at the same location that may be affected. `js/22-halsa.js`
- Active problems appear as labels in the collection, as a filter, in the agenda and in the event list.
- Treatments from both versions are kept when a backup is merged. `js/11-backup.js`

## 2.10.0 – 2026-12-24

- **Undo** ("Ångra") for eight seconds after a photo, a documentation entry or a plant is deleted, and after bulk logging or moving plants. Images are restored as well. `js/03-navigering.js`, `js/07-meny.js`, `js/13-skotsel.js`
- Deleting a documentation entry no longer asks for confirmation, because it can be undone.
- The overview stays short for large collections: agenda rows that cover more than three plants are grouped, and the ranking and comparison lists show eight rows with a button for the rest. `js/15-oversikt.js`, `js/19-platser.js`
- Measured with 200 plants, 12,000 photo records and 24,000 log entries: startup 0.6 s, every view under 0.2 s (Chrome on a server).

## 2.9.0 – 2026-12-24

- **Year in review** ("Växtåret 2026"): new leaves, photos, new plants, rooted cuttings and waterings, with the plant of the year shown before and after. Visible in the overview from 10 December to the end of January, and can be shared as an image. `js/21-vaxtaret.js`

## 2.8.0 – 2026-12-24

- **Photo round** ("Fotorunda"): photograph every plant with an overdue photo without leaving the camera. Each plant shows its own ghost image, shots are saved immediately, and the summary is where new leaves are marked and bad shots are removed. `js/20-fotorunda.js`
- Overdue photos share one reminder instead of one per plant. "En i taget" shows them individually. `js/04-hem.js`
- The camera is now covered by automated tests that use a simulated camera. `tester/kor.js`

## 2.7.0 – 2026-12-24

- **Dark theme**: choose light, dark or the system setting ("Utseende") in the backup and settings dialog. Light remains the default. `css/dark.css`, `js/00-tema.js`
- Text contrast is at least 4.5:1 in both themes. Secondary text and pink buttons are slightly darker than in the original design. `css/plus.css`
- Larger tap targets for collapsible sections and presets.
- Chart colours for the growth comparison are defined per theme and validated for colour vision deficiency.

## 2.6.0 – 2026-12-24

- **Places** ("Platser" in the overview): every location with its latest PPFD, humidity and temperature. "Logga" records a reading on every plant there, "Visa" filters the collection. `js/19-platser.js`
- **Bulk logging** also takes PPFD, humidity and temperature, selects all plants at a location with one tap, and can move the selected plants to a new location. `js/13-skotsel.js`
- **Compare growth** ("Jämför tillväxt"): height, leaf count or largest leaf for up to four plants, aligned by days since the first measurement. `js/19-platser.js`
- **Recent events** ("Senaste") across the collection, grouped per day. `js/19-platser.js`
- All charts share the same readout, which also picks the correct line when several lines are close together. `js/14-tillvaxt.js`

## 2.5.0 – 2026-12-24

### Safer backups

- Restoring a backup no longer overwrites existing plants. The file is merged with what is already in the app: photos, documentation, waterings and root counts from both sides are kept, and single values such as the name come from the most recently changed version. `js/11-backup.js`
- Images that are missing on the device are recovered from the file, and identical images are not written again.
- **Save a single plant to a file** ("Spara som fil" in the "Mer" menu). It can be imported like a backup. `js/11-backup.js`

### Fixed

- Every record read from the database or a file is now coerced to the expected types. Random testing with corrupt data went from 162 distinct problems to none. `js/01-databas.js`
- Backup export and cleanup use validated records as well, so a corrupt entry can no longer make the backup fail.
- Long words without spaces made the page wider than the screen. `css/plus.css`
- The leaf count in the overview covers the last 12 months instead of the calendar year, so it does not drop to zero at New Year. `js/15-oversikt.js`
- Negative measurements and a humidity above 100 % are rejected.

### Changed

- The plant menu is grouped in two columns so that every choice fits on the screen. `js/07-meny.js`
- New tests: random corrupt data, long words and merging. `tester/kor.js`, `tester/fuzz.js`

## 2.4.5 – 2026-12-23

- All code comments, developer log messages, test descriptions and documentation are now in English. No functional changes.
- Corrected the release dates of versions 2.2.0 to 2.4.4 in this file.

## 2.4.4 – 2026-12-23

- Fixed an issue from the original app: the monstera leaf was invisible on plants without a photo. `css/plus.css`

## 2.4.3 – 2026-12-23

- Fixed: missing capital letter in the next-leaf forecast. `js/14-tillvaxt.js`

## 2.4.2 – 2026-12-23

- The example text in the sale dialog no longer mentions a location, because the repository is public. `index.html`

## 2.4.1 – 2026-12-23

- Shows progress while images from an older version are moved to the new storage format. `js/99-start.js`

## 2.4.0 – 2026-12-23

- If a new version is already waiting when the app opens, it is activated automatically. If it arrives while the app is in use, the user can choose "Uppdatera" or dismiss the notice. `js/18-app.js`
- Image viewer: pinching works even when one finger is outside the image. `js/02-bilder.js`
- The documentation dialog shows the previous value in each field, for example "senast 82". `js/02-bilder.js`
- Memory usage stays bounded even when a plant has a very large number of photos. `js/01-databas.js`

## 2.3.0 – 2026-12-23

- **Edit documentation**: every entry has an "Ändra" button, including the photo of a damaged leaf. `js/02-bilder.js`
- Long documentation lists show the eight most recent entries, with a button for the rest. `js/06-vaxt.js`
- Empty documentation entries are no longer saved.
- Fixed: double taps in the image viewer were missed on a busy device, and a single tap could zoom right after startup. `js/02-bilder.js`
- Improved screen reader support: all dialogs, buttons and fields have accessible names. `js/99-start.js`
- More values are validated when plants are loaded. `js/01-databas.js`

## 2.2.0 – 2026-12-23

- **New cuttings from a plant** ("Nya sticklingar härifrån" in the "Mer" menu): creates 1 to 12 cuttings at once, linked to the parent plant, with medium, start date and first photo. `js/10-slakt.js`
- **Share** ("Dela") for plants that are for sale: photo and ready-made ad text with leaf count, height, pot size and price. `js/05-salu.js`
- **Rooting** in the overview: average number of days until rooting, per medium. `js/15-oversikt.js`
- Automated tests run on GitHub on every change. `.github/workflows/tester.yml`

## 2.1.0 – 2026-12-23

The storage layer has been rebuilt from the ground up. Existing data is migrated automatically, and the backup file format is unchanged.

### Performance and reliability

Measured with 12 plants and 360 photos of 1 MB each, in Chrome on a server (not on an iPhone):

| | Before | After |
| --- | --- | --- |
| Memory after startup | 356 MB | 2 MB |
| Startup time | 927 ms | 203 ms |
| Saving a single checkbox | 137 ms | 4 ms |
| Decoded thumbnails in the plant view | 260 MB | 35 MB |

- Images are stored in separate database records and loaded on demand. `js/01-databas.js`
- Real thumbnails replace scaled-down originals.
- Backups are written and read one plant at a time. A corrupt file is rejected before anything is saved. `js/11-backup.js`
- If storage runs out, the user is told and the screen shows what is actually stored.
- The app recovers when iOS closes the database in the background.
- A missing date or other corrupt value no longer stops the entire app.
- The app shows the correct day even if it is left open overnight.
- A content security policy restricts external requests to the web font. No other data can be sent to or loaded from other origins. `index.html`

### Added

- **Date from photo**: when an older photo is selected, its capture date is used. `js/02-bilder.js`
- **Multiple photos at once**, each with its own date.
- **Zoom in the image viewer**: pinch, double tap and drag.

### Removed

- Code that only applied when the app was hosted in Claude, and an unused function for deleting photos.

## 2.0.0 – 2026-12-23

Everything in 1.0.0 is still available. Data and backup files use the same format, so a backup from the original app can be imported directly.

### Added

- **Overview** ("Översikt", new tab): key figures, two-week agenda, new leaves per month, fastest-growing plants and economy. `js/15-oversikt.js`
- **Growth** ("Tillväxt") on every plant: charts for height, leaf count, largest leaf, PPFD, humidity and temperature, plus a next-leaf forecast. `js/14-tillvaxt.js`
- **Daily light** ("Ljus"): PPFD multiplied by lamp hours, shown on a scale for monstera. `js/13-skotsel.js`
- **Care** ("Skötsel"): log watering, feeding, repotting and pruning with one tap. `js/13-skotsel.js`
- **Feeding reminder** with its own interval per plant, also for monsteras. `js/13-skotsel.js`
- **Plant card** ("Växtkort"): variety, location, pot, soil, lamp, purchase details and price. `js/13-skotsel.js`
- **Bulk logging** ("Logga flera") for several plants at once. `js/13-skotsel.js`
- **Search, sort and filter** once the collection has at least three plants. `js/04-hem.js`
- **Timeline film** that can be saved or shared. `js/16-film.js`
- **Trash** ("Papperskorg"): deleted plants can be restored for 30 days. `js/17-papperskorg.js`
- **Home screen app** that starts offline and announces new versions. `sw.js`, `version.js`, `manifest.webmanifest`, `js/18-app.js`
- **Backup reminder** every 14 days. `js/18-app.js`

### Fixed (issues from the original app)

- The rooting guide used the wrong guideline values for perlite ("Perlite" in the code but "Perlit" in the list). `js/08-rotning.js`
- The "Ta bort bild" button stayed red the next time a photo was opened. `js/02-bilder.js`
- "Blad på väg" was shown indefinitely. It now disappears once the new leaf has been recorded. `js/14-tillvaxt.js`
- Backups are built plant by plant so that they do not run out of memory when there are many photos. `js/11-backup.js`
- Long reminder lists are collapsed. `js/04-hem.js`

## 1.0.0 – 2026-12-23

Exact copy of the app "Monstera Timeline" (`monstera-ny-design.html`), split into several files.

- `css/app.css`: all styles, unchanged.
- `js/01` to `js/99`: the same code in the same order, one file per area of the app.
- The only code change, `js/01-databas.js` line 1:
  - before: `const DB_NAME = "MonsteraTimelineDB";`
  - after: `const DB_NAME = "MinaVaxterDB";`
  - reason: the app gets its own database and cannot conflict with older plant apps on the same origin.

## 0.0.1 – 2026-12-23

- Repository created with a start page that verifies GitHub Pages.
