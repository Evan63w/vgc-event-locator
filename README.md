# VGC Event Locator

A local HTTP API for finding Pokémon League Challenges and Cups. No AI, account, API key, or packages are required. Requires Node.js 20 or newer and internet access.

## Run

```sh
git clone https://github.com/Evan63w/vgc-event-locator.git
cd vgc-event-locator
npm start
```

In another terminal, for example, search for VGC Challenges and Cups within 25 miles of downtown Seattle:

```sh
curl 'http://127.0.0.1:4179/api/tournaments?latitude=47.6062&longitude=-122.3321&radius=25&country=US&game=vgc&type=challenge&type=cup&from=2026-12-18&to=2027-02-28'
```

Adjust the dates before running the search. Stop the server with Ctrl+C. To use a different port, run `PORT=4180 npm start`.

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

The live third-party [Pokedata](https://pokedata.ovh/) feed is queried for the selected country, so events across a country border are not included. It is not an official or guaranteed complete feed, and may only contain events for a limited future window. Listings and cancellation status can be stale or missing; check each official event link before traveling. Each search sends the selected country and game to Pokedata; the coordinates are used only by this server. The API listens only on localhost and does not schedule searches or send notifications.

## Tests

```sh
npm test
```
