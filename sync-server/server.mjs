#!/usr/bin/env node
/**
 * CarrotNotes Lightweight Self-Hosted Sync Server
 * Zero external dependencies — Node.js 20+ built-ins only.
 *
 * Environment variables:
 *   PORT        HTTP listen port (default: 8787)
 *   HOST        Bind address (default: 0.0.0.0)
 *   DATA_DIR    Directory for notes.json and deleted/ archive (default: ./data)
 *   SYNC_TOKEN  Optional Bearer token for Authorization header (recommended)
 *   MAX_BYTES   Max JSON payload size in bytes (default: 10485760 = 10 MiB)
 */

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const PORT = parseInt(process.env.PORT || '8787', 10);
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = path.resolve(process.env.DATA_DIR || './data');
const SYNC_TOKEN = (process.env.SYNC_TOKEN || '').trim();
const MAX_BYTES = parseInt(process.env.MAX_BYTES || String(10 * 1024 * 1024), 10);

const NOTES_FILE = path.join(DATA_DIR, 'notes.json');
const DELETED_DIR = path.join(DATA_DIR, 'deleted');

function sanitizeId(raw) {
  return String(raw || 'unknown').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || 'unknown';
}

function constantTimeEquals(a, b) {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isAuthorized(req) {
  if (!SYNC_TOKEN) return true;
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return false;
  const provided = header.slice('Bearer '.length).trim();
  return constantTimeEquals(provided, SYNC_TOKEN);
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function readBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BYTES) {
      const err = new Error('Payload too large');
      err.statusCode = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function ensureStorage() {
  await fs.mkdir(DELETED_DIR, { recursive: true });
}

async function loadStoredNotes() {
  try {
    const raw = await fs.readFile(NOTES_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

async function saveStoredNotes(incomingNotes) {
  await ensureStorage();
  const previous = await loadStoredNotes();
  const incomingIds = new Set(
    incomingNotes
      .filter((n) => n && typeof n === 'object' && typeof n.id === 'string')
      .map((n) => n.id)
  );

  let archived = 0;
  for (const oldNote of previous) {
    if (oldNote && typeof oldNote === 'object' && typeof oldNote.id === 'string' && !incomingIds.has(oldNote.id)) {
      const archivePath = path.join(DELETED_DIR, `${sanitizeId(oldNote.id)}.json`);
      await fs.writeFile(archivePath, JSON.stringify(oldNote, null, 2), 'utf8');
      archived++;
    }
  }

  const tmpFile = `${NOTES_FILE}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmpFile, JSON.stringify(incomingNotes, null, 2), 'utf8');
  await fs.rename(tmpFile, NOTES_FILE);
  return archived;
}

async function cleanDeletedArchive() {
  await ensureStorage();
  const entries = await fs.readdir(DELETED_DIR);
  let removed = 0;
  for (const name of entries) {
    if (!name.endsWith('.json')) continue;
    await fs.unlink(path.join(DELETED_DIR, name));
    removed++;
  }
  return removed;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';

    if (req.method === 'GET' && pathname === '/health') {
      const notes = await loadStoredNotes();
      return sendJson(res, 200, { status: 'ok', notes: notes.length });
    }

    if (!isAuthorized(req)) {
      return sendJson(res, 401, { error: 'Unauthorized' });
    }

    if (pathname === '/sync' && req.method === 'GET') {
      const notes = await loadStoredNotes();
      return sendJson(res, 200, notes);
    }

    if (pathname === '/sync' && req.method === 'POST') {
      const raw = await readBody(req);
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (_) {
        return sendJson(res, 400, { error: 'Request body must be valid JSON' });
      }
      if (!Array.isArray(parsed)) {
        return sendJson(res, 400, { error: 'Expected a JSON array of notes' });
      }
      const filtered = parsed.filter((n) => n && typeof n === 'object' && !n.isTemporary);
      const archived = await saveStoredNotes(filtered);
      return sendJson(res, 200, { status: 'ok', count: filtered.length, archived });
    }

    if (pathname === '/sync/deleted' && req.method === 'DELETE') {
      const removed = await cleanDeletedArchive();
      return sendJson(res, 200, { status: 'ok', removed });
    }

    return sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    const status = err.statusCode || 500;
    console.error('[carrot-sync] Error:', err.message);
    return sendJson(res, status, { error: err.message || 'Internal server error' });
  }
});

await ensureStorage();
server.listen(PORT, HOST, () => {
  console.log(`[carrot-sync] Listening on http://${HOST}:${PORT}`);
  console.log(`[carrot-sync] Data directory: ${DATA_DIR}`);
  if (!SYNC_TOKEN) {
    console.warn('[carrot-sync] WARNING: SYNC_TOKEN is unset — server is running without authentication.');
  }
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
