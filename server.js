import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseTournamentSearch, searchTournaments, SearchError } from './tournaments.js';

const assets = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/tournaments.js': ['tournaments.js', 'text/javascript; charset=utf-8'],
  '/styles.css': ['styles.css', 'text/css; charset=utf-8']
};

export async function handleRequest(req, res) {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname !== '/api/tournaments') {
    const asset = assets[url.pathname];
    if (!asset) {
      res.writeHead(404).end('Not found');
      return;
    }
    if (req.method !== 'GET') {
      res.writeHead(405, { Allow: 'GET' }).end();
      return;
    }
    try {
      const body = await readFile(new URL(asset[0], import.meta.url));
      res.writeHead(200, { 'Content-Type': asset[1], 'Cache-Control': 'no-store' }).end(body);
    } catch (error) {
      console.error('Could not serve page:', error);
      res.writeHead(500).end('Could not load the page');
    }
    return;
  }
  if (req.method !== 'GET') {
    res.writeHead(405, { Allow: 'GET' }).end();
    return;
  }
  try {
    const result = await searchTournaments(parseTournamentSearch(url.searchParams));
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(result));
  } catch (error) {
    if (!(error instanceof SearchError)) console.error('Tournament search failed:', error);
    res.writeHead(error instanceof SearchError ? error.status : 500, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      .end(JSON.stringify({ error: error instanceof SearchError ? error.message : 'Internal server error' }));
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT || 4179);
  createServer(handleRequest).listen(port, '127.0.0.1', () => {
    console.log(`VGC Event Locator running at http://localhost:${port}`);
  });
}
