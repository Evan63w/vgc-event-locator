const products = new Map([['vgc', 'vg'], ['tcg', 'tcg'], ['go', 'go']]);
const types = new Map([['challenge', 'League Challenge'], ['cup', 'League Cup']]);
const parameters = new Set(['latitude', 'longitude', 'radius', 'country', 'game', 'type', 'from', 'to']);

export class SearchError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function numberParam(params, name, min, max) {
  const value = params.get(name);
  if (value === null || !/^-?\d+(?:\.\d+)?$/.test(value)) {
    throw new SearchError(`${name} must be a number`);
  }
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) {
    throw new SearchError(`${name} must be between ${min} and ${max}`);
  }
  return number;
}

function dateParam(params, name) {
  const value = params.get(name);
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new SearchError(`${name} must be a date in YYYY-MM-DD format`);
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new SearchError(`${name} must be a valid calendar date`);
  }
  return value;
}

export function parseTournamentSearch(params) {
  for (const key of params.keys()) {
    if (!parameters.has(key)) throw new SearchError(`Unknown parameter: ${key}`);
    if (key !== 'type' && params.getAll(key).length > 1) {
      throw new SearchError(`${key} must not be repeated`);
    }
  }
  const latitude = numberParam(params, 'latitude', -90, 90);
  const longitude = numberParam(params, 'longitude', -180, 180);
  const radius = numberParam(params, 'radius', 0, 1000);
  const country = params.get('country')?.toUpperCase();
  if (!country || !/^[A-Z]{2}$/.test(country)) throw new SearchError('country must be a two-letter country code');
  const game = params.get('game');
  if (!products.has(game)) throw new SearchError('game must be vgc, tcg, or go');
  const selectedTypes = params.getAll('type');
  if (!selectedTypes.length || selectedTypes.some(type => !types.has(type))) {
    throw new SearchError('type must be challenge or cup; repeat type to select both');
  }
  const from = dateParam(params, 'from');
  const to = dateParam(params, 'to');
  if (from > to) throw new SearchError('from must not be after to');
  return { latitude, longitude, radius, country, game, types: [...new Set(selectedTypes)], from, to };
}

function distanceMiles(lat1, lon1, lat2, lon2) {
  const radians = degrees => degrees * Math.PI / 180;
  const a = Math.sin(radians(lat2 - lat1) / 2) ** 2 +
    Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(radians(lon2 - lon1) / 2) ** 2;
  return 3958.7613 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

function coordinate(value, min, max) {
  if ((typeof value !== 'string' && typeof value !== 'number') || String(value).trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= min && number <= max ? number : null;
}

export async function searchTournaments(search, fetchImpl = fetch) {
  const url = `https://pokedata.ovh/events/api/_${products.get(search.game)}/cups/challenges/_country/${search.country}`;
  let response;
  let data;
  try {
    response = await fetchImpl(url, { signal: AbortSignal.timeout(15000), headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    data = await response.json();
  } catch (error) {
    console.error('Tournament source request failed:', error);
    throw new SearchError('Tournament source unavailable', 502);
  }
  if (!Array.isArray(data)) throw new SearchError('Tournament source returned an invalid response', 502);
  let excludedWithoutCoordinates = 0;
  const events = [];
  for (const event of data) {
    if (!event || event.product !== products.get(search.game) ||
        !search.types.some(type => types.get(type) === event.type)) continue;
    if (typeof event.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(event.date)) {
      throw new SearchError('Tournament source returned an invalid event date', 502);
    }
    if (event.date < search.from || event.date > search.to) continue;
    const latitude = coordinate(event.latitude, -90, 90);
    const longitude = coordinate(event.longitude, -180, 180);
    if (latitude === null || longitude === null) {
      excludedWithoutCoordinates++;
      continue;
    }
    const distance = distanceMiles(search.latitude, search.longitude, latitude, longitude);
    if (distance > search.radius) continue;
    events.push({
      id: event.guid, name: event.name, type: event.type, game: search.game,
      date: event.date, localStart: event.when, venue: event.shop,
      address: event.street_address, city: event.city, state: event.state,
      country: event.country_code, latitude, longitude,
      distanceMiles: Math.round(distance * 100) / 100,
      status: event.status || null, url: event.pokemon_url,
      registrationUrl: event.Third_party_registration_website || null
    });
  }
  events.sort((a, b) => String(a.localStart).localeCompare(String(b.localStart)) || String(a.name).localeCompare(String(b.name)));
  return {
    search, source: 'https://pokedata.ovh/', excludedWithoutCoordinates, events
  };
}
