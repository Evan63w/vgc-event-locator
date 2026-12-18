import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { parseTournamentSearch, searchTournaments } from './tournaments.js';

const script = (await readFile(new URL('./app.js', import.meta.url), 'utf8'))
  .replace("import { parseTournamentSearch, searchTournaments } from './tournaments.js';", '');

function setup(fetch) {
  function element() {
    const classes = new Set();
    return {
      textContent: '', hidden: false, disabled: false, children: [],
      classList: { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name) },
      append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.children = children; },
      addEventListener(name, handler) { this[name] = handler; }
    };
  }
  const form = element();
  form.elements = {
    from: { value: '' }, to: { value: '' }, latitude: { value: '47.6062' },
    longitude: { value: '-122.3321' }
  };
  let selected = true;
  const button = element();
  form.querySelector = selector => selector === 'button[type="submit"]' ? button : selected;
  const list = element(), message = element(), count = element(), locationButton = element(), locationMessage = element();
  const elements = {
    '#search-form': form, '#results-list': list, '#search-message': message,
    '#results-count': count, '#use-location': locationButton, '#location-message': locationMessage
  };
  const document = { querySelector: selector => elements[selector], createElement: element };
  class FormData {
    constructor() {}
    *[Symbol.iterator]() {
      yield ['latitude', form.elements.latitude.value];
      yield ['longitude', form.elements.longitude.value];
      yield ['radius', '25'];
      yield ['country', 'US'];
      yield ['game', 'vgc'];
      yield ['type', 'cup'];
      yield ['from', form.elements.from.value];
      yield ['to', form.elements.to.value];
    }
  }
  const search = params => searchTournaments(params, fetch);
  runInNewContext(script, { document, navigator: {}, FormData, URLSearchParams, URL, Date, Intl, console, parseTournamentSearch, searchTournaments: search });
  form.elements.from.value = '2026-12-18';
  form.elements.to.value = '2027-01-31';
  return { form, list, message, count, button, locationButton, locationMessage, deselect: () => { selected = false; } };
}

test('search displays returned events and safely constructs listing links', async () => {
  let url;
  const page = setup(async input => {
    url = input;
    const record = { guid: '1', name: '<img src=x>', type: 'League Cup', product: 'vg',
      date: '2026-12-19', when: '2026-12-19 12:00:00', shop: 'Shop',
      street_address: 'Seattle', latitude: '47.6062', longitude: '-122.3321',
      pokemon_url: 'https://example.com/event' };
    return new Response(JSON.stringify([record, { ...record, guid: '2', latitude: '' }]));
  });
  await page.form.submit({ preventDefault() {} });
  assert.equal(url, 'https://pokedata.ovh/events/api/_vg/cups/challenges/_country/US');
  assert.equal(page.count.textContent, '1 EVENT');
  assert.equal(page.list.children[0].children[0].children[1].textContent, '<img src=x>');
  assert.equal(page.list.children[0].children[0].children.at(-1).href, 'https://example.com/event');
  assert.match(page.message.textContent, /1 matching event could not be located and was excluded/);
  assert.equal(page.button.disabled, false);
});

test('search displays validation and source errors and handles missing geolocation', async () => {
  const page = setup(async () => new Response('', { status: 503 }));
  page.deselect();
  await page.form.submit({ preventDefault() {} });
  assert.match(page.message.textContent, /Select at least one/);
  page.locationButton.click();
  assert.match(page.locationMessage.textContent, /does not support location/);

  const failed = setup(async () => new Response('', { status: 503 }));
  await failed.form.submit({ preventDefault() {} });
  assert.match(failed.message.textContent, /Tournament source unavailable/);
  assert.equal(failed.message.classList.contains('error'), true);
  assert.equal(failed.button.disabled, false);
});
