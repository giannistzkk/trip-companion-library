# Trip Companion — trip library

> **This library has moved to [tripcompanion-app/trip-library](https://github.com/tripcompanion-app/trip-library).** iPhone: <https://tripcompanion-app.github.io/>. This copy stays for older versions of the app.

Ready trips for the **Trip Companion** app (Android, free, works offline). Each trip is one `tripapp/1` file (JSON):
days, times, trains, stays, budget, lists.

| Trip | Days | Language |
|---|---|---|
| [Μεσόγειος και Άλπεις](trips/med-alps-14.trip.json) | 14 | el |
| [Βαλκάνια σε 10 μέρες](trips/balkans-10.trip.json) | 10 | el |
| [DiscoverEU 21 μέρες με 300 €](trips/discovereu-21.trip.json) | 21 | el |
| [American Dream με τρένο](trips/american-dream.trip.json) | 16 | el |
| [Classic Interrail: Amsterdam → Rome](trips/classic-amsterdam-rome.trip.json) | 14 | en |
| [Scandinavia by train](trips/scandinavia-10.trip.json) | 10 | en |
| [Iberia: Lisbon → Barcelona](trips/iberia-10.trip.json) | 10 | en |
| [Alps and lakes](trips/alps-lakes-8.trip.json) | 8 | en |
| [Central Europe on a budget](trips/central-europe-budget.trip.json) | 10 | en |
| [Italy highlights](trips/italy-highlights.trip.json) | 10 | en |
| [Paris and the Low Countries](trips/france-benelux.trip.json) | 9 | en |
| [Balkans by rail and bus](trips/balkans-rail-bus.trip.json) | 12 | en |
| [Poland and the Baltics](trips/baltics-poland.trip.json) | 10 | en |
| [UK and Ireland by train](trips/uk-ireland.trip.json) | 10 | en |
| [DiscoverEU first trip](trips/discovereu-first.trip.json) | 7 | en |
| [Mediterranean coast](trips/mediterranean-coast.trip.json) | 12 | en |

## Add a trip to the app
In the app: **My trips → Tools → Trip library** → pick a trip and your start date (all days move with it).
Or download the file and open it from **Import**.

## Give your trip
In the app: **Trip library → Give your trip**. The app removes booking codes, the pass number, phone numbers and the names
of the group (expenses and the journal are never included) and opens a [new issue](../../issues/new) here: attach the file.

## Get the app and its updates
Every version of the app is published in [Releases](../../releases) (the `.apk` file).
- Download the newest `TripCompanion.apk` on the phone and open it (allow «install from this source» once).
- Automatic updates: install [Obtainium](https://github.com/ImranR98/Obtainium), tap **Add app** and paste
  `https://github.com/giannistzkk/trip-companion-library`. Obtainium checks the releases and installs new versions.
- The app also says «New version available» by itself.

## Privacy
No account, no ads, no tracking. What leaves the phone, when and to whom: [privacy page](https://giannistzkk.github.io/trip-companion-library/privacy.html).

## For the app
`config.json` holds the addresses of the free services the app uses (first = tried first) and `rules.json` the rules
(pass brands and reservations, delay compensation, per-country notes) with the date they were updated. The app reads both
when it is online, so a service that moves or a rule that changes is fixed here, without a new app version.

Times and prices are indicative; check them before you travel. Licence: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
