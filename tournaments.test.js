import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { handleRequest } from './server.js';
import { parseTournamentSearch, searchTournaments } from './tournaments.js';

const query = 'latitude=47.6062&longitude=-122.3321&radius=25&country=US&game=vgc&type=challenge&type=cup&from=2026-12-18&to=2027-01-31';
const record = {
  guid: '1', name: 'Seattle Challenge', type: 'League Challenge', product: 'vg',
  date: '2026-12-19', when: '2026-12-19 10:00:00', shop: 'Store',
  street_address: '123 Main St', city: 'Seattle', state: 'Washington',
  country_code: 'US', latitude: '47.6062', longitude: '-122.3321',
  pokemon_url: 'https://example.com/event', status: ''
};

test('filters by game, type, local date, and precise radius, and sorts by start', async () => {
  const search = parseTournamentSearch(new URLSearchParams(query));
  const data = [
    { ...record, guid: 'later', date: '2026-12-20', when: '2026-12-20 09:00:00', type: 'League Cup' },
    record,
    { ...record, guid: 'far', latitude: '48.1' },
    { ...record, guid: 'old', date: '2026-12-17' },
    { ...record, guid: 'other-game', product: 'tcg' },
    { ...record, guid: 'missing', latitude: '' }
  ];
  let calledUrl;
  const result = await searchTournaments(search, async url => {
    calledUrl = url;
    return new Response(JSON.stringify(data));
  });
  assert.equal(calledUrl, 'https://pokedata.ovh/events/api/_vg/cups/challenges/_country/US');
  assert.deepEqual(result.events.map(event => event.id), ['1', 'later']);
  assert.equal(result.events[0].distanceMiles, 0);
  assert.equal(result.events[0].localStart, '2026-12-19 10:00:00');
  assert.equal(result.excludedWithoutCoordinates, 1);
});

test('applies the radius before rounding, including boundary zero', async () => {
  const params = new URLSearchParams(query);
  params.set('radius', '0');
  const result = await searchTournaments(parseTournamentSearch(params), async () =>
    new Response(JSON.stringify([record, { ...record, guid: 'near', latitude: '47.6062001' }])));
  assert.deepEqual(result.events.map(event => event.id), ['1']);
});

test('rejects invalid input and malformed or failed upstream responses', async () => {
  for (const suffix of ['&radius=20', '&unknown=x']) {
    assert.throws(() => parseTournamentSearch(new URLSearchParams(query + suffix)));
  }
  for (const [key, value] of [['latitude', '91'], ['radius', '-1'], ['from', '2026-02-30'], ['game', 'bad'], ['type', 'bad']]) {
    const params = new URLSearchParams(query);
    params.set(key, value);
    assert.throws(() => parseTournamentSearch(params), { status: 400 });
  }
  const search = parseTournamentSearch(new URLSearchParams(query));
  await assert.rejects(searchTournaments(search, async () => new Response('{}')), { status: 502 });
  await assert.rejects(searchTournaments(search, async () => new Response(JSON.stringify([{ ...record, date: null }]))), { status: 502 });
});

test('HTTP server serves the frontend and rejects invalid requests', async t => {
  const server = createServer(handleRequest);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const bad = await fetch(`${base}/api/tournaments?game=vgc`);
  assert.equal(bad.status, 400);
  assert.match((await bad.json()).error, /latitude/);
  assert.equal((await fetch(`${base}/api/tournaments`, { method: 'POST' })).status, 405);
  const page = await fetch(base);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /text\/html/);
  const html = await page.text();
  assert.match(html, /id="search-form"/);
  assert.match(html, /src="\.\/app\.js" type="module"/);
  assert.match(html, /href="\.\/styles\.css"/);
  for (const [path, contentType] of [['app.js', 'text/javascript'], ['tournaments.js', 'text/javascript'], ['styles.css', 'text/css']]) {
    const asset = await fetch(`${base}/${path}`);
    assert.equal(asset.status, 200);
    assert.match(asset.headers.get('content-type'), new RegExp(contentType));
  }
  assert.equal((await fetch(`${base}/package.json`)).status, 404);
});

test('HTTP API returns matching events and reports source failures', async t => {
  const nativeFetch = globalThis.fetch;
  const server = createServer(handleRequest);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/api/tournaments?${query}`;
  const source = t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify([record])));
  const response = await nativeFetch(url);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).events[0].name, 'Seattle Challenge');
  source.mock.mockImplementation(async () => new Response('bad', { status: 503 }));
  const error = await nativeFetch(url);
  assert.equal(error.status, 502);
  assert.deepEqual(await error.json(), { error: 'Tournament source unavailable' });
});
