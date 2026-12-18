import { parseTournamentSearch, searchTournaments } from './tournaments.js';

const form = document.querySelector('#search-form');
const list = document.querySelector('#results-list');
const message = document.querySelector('#search-message');
const count = document.querySelector('#results-count');
const searchButton = form.querySelector('button[type="submit"]');

function localDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const today = new Date();
const end = new Date(today);
end.setDate(end.getDate() + 90);
form.elements.from.value = localDate(today);
form.elements.to.value = localDate(end);

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function formatStart(event) {
  const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(event.localStart || '');
  if (!match) return event.date;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5])));
  return `${new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(date)} · ${new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(date)} local time`;
}

function renderEvent(event) {
  const card = makeElement('article', 'event-card', '');
  const details = makeElement('div', '', '');
  details.append(
    makeElement('p', 'event-type', event.type),
    makeElement('h3', '', event.name || 'Untitled event'),
    makeElement('p', 'event-date', formatStart(event)),
    makeElement('p', 'event-meta', [event.venue, event.address].filter(Boolean).join(' · '))
  );
  if (event.status) details.append(makeElement('p', 'event-meta', `Status: ${event.status}`));
  if (event.url) {
    try {
      const url = new URL(event.url);
      if (url.protocol === 'https:' || url.protocol === 'http:') {
        const link = makeElement('a', 'event-link', 'View official listing ↗');
        link.href = url.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        details.append(link);
      }
    } catch {
      console.error('Invalid event URL:', event.url);
    }
  }
  card.append(details, makeElement('span', 'event-distance', `${event.distanceMiles} mi away`));
  return card;
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!form.querySelector('input[name="type"]:checked')) {
    message.textContent = 'Select at least one event type.';
    message.classList.add('error');
    return;
  }
  if (form.elements.from.value > form.elements.to.value) {
    message.textContent = 'The start date must be on or before the end date.';
    message.classList.add('error');
    return;
  }
  const params = new URLSearchParams(new FormData(form));
  message.classList.remove('error');
  message.textContent = 'Searching for events…';
  count.hidden = true;
  list.replaceChildren();
  searchButton.disabled = true;
  try {
    const result = await searchTournaments(parseTournamentSearch(params));
    count.textContent = `${result.events.length} ${result.events.length === 1 ? 'EVENT' : 'EVENTS'}`;
    count.hidden = false;
    if (result.events.length) {
      list.replaceChildren(...result.events.map(renderEvent));
    } else {
      const empty = makeElement('div', 'empty-state', '');
      empty.append(makeElement('span', 'empty-icon', '⌖'), makeElement('h3', '', 'No events found.'), makeElement('p', '', 'Try a wider radius, a different date range, or another event type.'));
      list.replaceChildren(empty);
    }
    message.textContent = result.excludedWithoutCoordinates
      ? `${result.excludedWithoutCoordinates} matching ${result.excludedWithoutCoordinates === 1 ? 'event' : 'events'} could not be located and ${result.excludedWithoutCoordinates === 1 ? 'was' : 'were'} excluded.`
      : '';
  } catch (error) {
    console.error('Search failed:', error);
    message.textContent = `Could not search for events: ${error.message}`;
    message.classList.add('error');
  } finally {
    searchButton.disabled = false;
  }
});
document.querySelector('#use-location').addEventListener('click', () => {
  const locationMessage = document.querySelector('#location-message');
  if (!navigator.geolocation) {
    locationMessage.textContent = 'Your browser does not support location. Enter coordinates instead.';
    return;
  }
  locationMessage.textContent = 'Getting your location…';
  navigator.geolocation.getCurrentPosition(position => {
    form.elements.latitude.value = position.coords.latitude.toFixed(5);
    form.elements.longitude.value = position.coords.longitude.toFixed(5);
    locationMessage.textContent = 'Location set. Check the country code before searching.';
  }, error => {
    locationMessage.textContent = `Could not get your location: ${error.message}. Enter coordinates instead.`;
  }, { timeout: 10000 });
});
