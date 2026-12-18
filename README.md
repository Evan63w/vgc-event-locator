# VGC Event Locator

A browser-based search page for Pokémon League Challenges and Cups. No AI, account, API key, backend, or packages are required. Internet access is required.

## GitHub Pages

The site can be hosted entirely on GitHub Pages: in the repository's **Settings → Pages**, choose **Deploy from a branch**, select `main` and `/ (root)`, and save. Once published, open https://evan63w.github.io/vgc-event-locator/. The browser fetches tournament data directly from Pokedata and performs all filtering locally.

## Run locally

Node.js 20 or newer is needed only for the optional local server and tests:

```sh
git clone https://github.com/Evan63w/vgc-event-locator.git
cd vgc-event-locator
npm start
```

Open http://127.0.0.1:4179 in a browser to search. The form defaults to VGC Challenges and Cups within 25 miles of downtown Seattle over the next 90 days. Change the coordinates or select **Use my location** (with browser permission); check the country code separately. Dates are inclusive. Select **Search events** to see results and official listing links.

The browser uses coordinates locally for filtering and does not send them to Pokedata. **Use my location** asks the browser for your device's location; how the browser obtains it depends on its settings and location provider.

The optional local server also exposes the existing API, independently of the page. For example:

```sh
curl 'http://127.0.0.1:4179/api/tournaments?latitude=47.6062&longitude=-122.3321&radius=25&country=US&game=vgc&type=challenge&type=cup&from=2026-12-18&to=2027-02-28'
```

Adjust the dates before running the API search. Stop the server with Ctrl+C. To use a different port, run `PORT=4180 npm start` and open http://127.0.0.1:4180.

## Search parameters

All parameters are required:

| Parameter | Meaning |
| --- | --- |
| `latitude`, `longitude` | Search-center coordinates, in decimal degrees |
| `radius` | Straight-line radius in miles, from 0 to 1000 |
| `country` | Two-letter country code, e.g. `US` |
| `game` | `vgc`, `tcg`, or `go` |
| `type` | `challenge` or `cup`; repeat to select both |
| `from`, `to` | Inclusive event-local calendar dates in `YYYY-MM-DD` |

The JSON response contains the search parameters, source, events sorted by local start time, and `excludedWithoutCoordinates` for otherwise matching events that could not be located. `localStart` is a local wall-clock value supplied without a time zone; do not treat it as UTC. The entire current day is included when selected, even if an event has already started. Distances are filtered before rounding. Invalid requests return HTTP 400, and source failures return 502.

The live third-party [Pokedata](https://pokedata.ovh/) feed is queried for the selected country, so events across a country border are not included. It is not an official or guaranteed complete feed, and may only contain events for a limited future window. Listings and cancellation status can be stale or missing; check each official event link before traveling. Each search sends the selected country and game to Pokedata. The site depends on that service remaining available and allowing browser cross-origin requests. Searches are not scheduled and no notifications are sent.

## Tests

```sh
npm test
```
