import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { parseTournamentSearch, searchTournaments, SearchError } from './tournaments.js';

export async function handleRequest(req, res) {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname !== '/api/tournaments') {
    res.writeHead(404).end('Not found');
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
