#!/usr/bin/env node
/**
 * Automated HiDPI screenshot & demo GIF generator for Carrot Notes.
 * Uses local /usr/bin/google-chrome via Chrome DevTools Protocol (zero npm deps)
 * and /usr/bin/ffmpeg for palette-optimized GIF encoding.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT, 'src');
const OUT_DIRS = [
  path.join(ROOT, 'docs', 'screenshots'),
  path.join(ROOT, 'website', 'public', 'assets', 'screenshots'),
];
const CHROME_BIN = process.env.CHROME_BIN || '/usr/bin/google-chrome';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.json': 'application/json',
};

const NEXT_REMINDER_AT = Date.now() + 1000 * 60 * 95;

const SAMPLE_NOTES = [
  {
    id: 'note-sprint',
    title: 'Weekly Sprint',
    content: [
      '- [x] Tags & multi-reminders',
      '- [x] Nextcloud / WebDAV sync',
      '- [ ] ==Ship v0.4.0== release',
      '- [ ] Post on **r/linux** & r/selfhosted',
    ].join('\n'),
    theme: 'theme-orange',
    fontFamily: 'Caveat',
    fontSize: '20px',
    tags: ['work', 'release'],
    reminders: [
      { id: 'rem-sprint-1', at: NEXT_REMINDER_AT, fired: false },
    ],
    pinned: true,
    alwaysOnTop: true,
    isOpen: true,
    isTemporary: false,
    readOnly: false,
    updatedAt: Date.now() - 1000 * 60 * 5,
  },
  {
    id: 'note-shortcuts',
    title: 'Quick Shortcuts',
    content: [
      '**Bold**, *italic*, ==highlight==',
      '',
      '- `Ctrl+F` — Find in note or dashboard',
      '- `Ctrl+Shift+H` — Highlight text',
      '- `Super+N` — Global quick note',
    ].join('\n'),
    theme: 'theme-dark',
    fontFamily: 'Inter',
    fontSize: '15px',
    tags: ['tips'],
    reminders: [],
    pinned: true,
    alwaysOnTop: false,
    isOpen: true,
    isTemporary: false,
    readOnly: false,
    updatedAt: Date.now() - 1000 * 60 * 35,
  },
  {
    id: 'note-reading',
    title: 'Weekend Reading',
    content: [
      '- [ ] Designing Data-Intensive Apps',
      '- [x] Rust Async deep dive',
      '- [ ] ==Local-first== software essay',
    ].join('\n'),
    theme: 'theme-lavender',
    fontFamily: 'Caveat',
    fontSize: '20px',
    tags: ['reading'],
    reminders: [],
    pinned: false,
    alwaysOnTop: false,
    isOpen: true,
    isTemporary: false,
    readOnly: false,
    updatedAt: Date.now() - 1000 * 60 * 90,
  },
  {
    id: 'note-ideas',
    title: 'Product Ideas',
    content: [
      'Keep everything **fast** and ==local-first==:',
      '- Markdown files & .zip backups',
      '- Nextcloud / WebDAV & self-hosted sync',
      '- Zero accounts, zero telemetry',
    ].join('\n'),
    theme: 'theme-green',
    fontFamily: 'Inter',
    fontSize: '15px',
    tags: ['ideas', 'work'],
    reminders: [],
    pinned: false,
    alwaysOnTop: false,
    isOpen: false,
    isTemporary: false,
    readOnly: false,
    updatedAt: Date.now() - 1000 * 60 * 180,
  },
  {
    id: 'note-linux',
    title: 'Platform QA',
    content: [
      '- [x] Linux (.deb, .rpm, AppImage, Flatpak)',
      '- [x] Windows (.msi, .exe)',
      '- [x] macOS (Universal .dmg)',
    ].join('\n'),
    theme: 'theme-blue',
    fontFamily: 'Inter',
    fontSize: '15px',
    tags: ['release'],
    reminders: [],
    pinned: false,
    alwaysOnTop: false,
    isOpen: false,
    isTemporary: false,
    readOnly: false,
    updatedAt: Date.now() - 1000 * 60 * 300,
  },
];

function makeSettings(themeMode) {
  return {
    theme: themeMode,
    autosave: true,
    autosaveInterval: 5,
    startOnBoot: true,
    enableSelectionToolbar: true,
    localSnapshots: { enabled: true, intervalMinutes: 5, maxCount: 25, onDelete: true },
    globalReadOnly: false,
    defaultReadOnly: false,
    defaultColor: 'theme-orange',
    defaultFont: { family: 'Caveat', size: '20px' },
    customFonts: [],
    customFontSizes: [],
    globalShortcut: { enabled: true, shortcut: 'Super+N', action: 'create_note' },
    localSync: { enabled: true, dir: '~/Documents/CarrotNotes', mode: 'on_save', interval: 15 },
    webdavSync: { enabled: true, url: 'https://cloud.example.com/remote.php/dav/files/alex/CarrotNotes', username: 'alex', password: 'app-password', mode: 'on_save', interval: 60 },
    cloudSync: { enabled: false, endpoint: 'https://notes.example.com/sync', token: '', mode: 'manual', interval: 60 },
    colors: [
      { id: 'theme-orange', name: 'Carrot Orange', bg: '#FFF2E6', text: '#5C2D00', dot: '#FF9E42', isBuiltIn: true, enabled: true },
      { id: 'theme-yellow', name: 'Warm Yellow', bg: '#FFFDE6', text: '#4A4000', dot: '#E6D33C', isBuiltIn: true, enabled: true },
      { id: 'theme-green', name: 'Mint Green', bg: '#EAFDF5', text: '#034A2E', dot: '#3CD69E', isBuiltIn: true, enabled: true },
      { id: 'theme-blue', name: 'Sky Blue', bg: '#EAF9FF', text: '#003F5C', dot: '#3CB8E6', isBuiltIn: true, enabled: true },
      { id: 'theme-lavender', name: 'Lavender Purple', bg: '#F9EFFF', text: '#38006E', dot: '#B069F5', isBuiltIn: true, enabled: true },
      { id: 'theme-dark', name: 'Clean Dark Gray', bg: '#2D2D35', text: '#E2E2EA', dot: '#5C5C6B', isBuiltIn: true, enabled: true },
    ],
  };
}

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const fullPath = path.join(SRC_DIR, rel);
      if (!fullPath.startsWith(SRC_DIR) || !fs.existsSync(fullPath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(fullPath);
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(fullPath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

function launchChrome(userDataDir) {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      CHROME_BIN,
      [
        '--headless=new',
        '--no-sandbox',
        '--disable-gpu',
        '--disable-dev-shm-usage',
        '--hide-scrollbars',
        '--remote-debugging-port=0',
        `--user-data-dir=${userDataDir}`,
        'about:blank',
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    );
    let stderr = '';
    const onData = (chunk) => {
      stderr += chunk.toString();
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        proc.stderr.off('data', onData);
        resolve({ proc, browserWsUrl: match[1] });
      }
    };
    proc.stderr.on('data', onData);
    proc.on('error', reject);
    proc.on('exit', (code) => {
      if (!stderr.includes('DevTools listening on')) {
        reject(new Error(`Chrome exited early (${code}): ${stderr}`));
      }
    });
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 0;
    this.pending = new Map();
    this.events = new Map();
  }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((res, rej) => {
      this.ws.addEventListener('open', res, { once: true });
      this.ws.addEventListener('error', rej, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method && this.events.has(msg.method)) {
        for (const fn of this.events.get(msg.method)) fn(msg.params);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  once(method) {
    return new Promise((resolve) => {
      if (!this.events.has(method)) this.events.set(method, new Set());
      const handler = (params) => {
        this.events.get(method).delete(handler);
        resolve(params);
      };
      this.events.get(method).add(handler);
    });
  }
  close() {
    try { this.ws.close(); } catch {}
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function buildInitScript(themeMode, pinnedTools = { save: true, lock: true, aot: true, find: false, dashboard: false }) {
  const settings = makeSettings(themeMode);
  return `
    localStorage.setItem('carrotnotes_notes', ${JSON.stringify(JSON.stringify(SAMPLE_NOTES))});
    localStorage.setItem('carrotnotes_settings', ${JSON.stringify(JSON.stringify(settings))});
    localStorage.setItem('carrotnotes_pinned_tools', ${JSON.stringify(JSON.stringify(pinnedTools))});
    window.__TAURI__ = {
      core: {
        invoke: async (cmd) => {
          if (cmd === 'load_notes') return localStorage.getItem('carrotnotes_notes');
          if (cmd === 'load_settings') return localStorage.getItem('carrotnotes_settings');
          if (cmd === 'get_app_info') return { version: '0.4.0', dataDir: '~/.config/com.shakerbr.carrotnotes' };
          if (cmd === 'check_for_updates') return { updateAvailable: false, currentVersion: '0.4.0', latestVersion: '0.4.0' };
          if (cmd === 'list_local_snapshots') {
            const now = Date.now();
            return JSON.stringify([
              { filename: 'snapshot-latest.json', createdAt: now - 1000 * 60 * 4, noteCount: 5, sizeBytes: 18420, previewTitles: ['Weekly Sprint', 'Quick Shortcuts', 'Weekend Reading'] },
              { filename: 'snapshot-prev.json', createdAt: now - 1000 * 60 * 42, noteCount: 5, sizeBytes: 17910, previewTitles: ['Weekly Sprint', 'Product Ideas', 'Platform QA'] },
              { filename: 'snapshot-earlier.json', createdAt: now - 1000 * 60 * 185, noteCount: 4, sizeBytes: 14280, previewTitles: ['Weekly Sprint', 'Quick Shortcuts'] },
            ]);
          }
          if (cmd === 'get_autostart_enabled') return true;
          if (cmd === 'test_local_sync_dir') return 'Local folder is accessible';
          if (cmd === 'webdav_test_connection') return 'Connected to WebDAV folder';
          if (cmd === 'test_cloud_sync_connection') return 'Connected (5 notes on server)';
          return null;
        }
      },
      event: {
        listen: async () => () => {},
        emit: async () => {}
      },
      window: {
        getCurrentWindow: () => ({
          label: 'main',
          startDragging: async () => {},
          startResizeDragging: async () => {},
          close: async () => {},
          minimize: async () => {},
          setAlwaysOnTop: async () => {},
          onMoved: async () => () => {},
          onResized: async () => () => {},
        })
      }
    };
  `;
}

async function openFreshPage(browserPort, url, width, height, deviceScaleFactor, initScript) {
  const res = await fetch(`http://127.0.0.1:${browserPort}/json/new?about:blank`, { method: 'PUT' });
  const target = await res.json();
  const cdp = new CDPClient(target.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor,
    mobile: false,
  });
  await cdp.send('Emulation.setDefaultBackgroundColorOverride', {
    color: { r: 0, g: 0, b: 0, a: 0 },
  });
  if (initScript) {
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: initScript });
  }
  const loadDone = cdp.once('Page.loadEventFired');
  await cdp.send('Page.navigate', { url });
  await loadDone;
  await cdp.send('Runtime.evaluate', { expression: 'document.fonts.ready', awaitPromise: true });
  await sleep(450);
  return { cdp, targetId: target.id };
}

async function closePage(browserPort, { cdp, targetId }) {
  cdp.close();
  await fetch(`http://127.0.0.1:${browserPort}/json/close/${targetId}`).catch(() => {});
}

async function evalJs(cdp, expression) {
  const res = await cdp.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (res.exceptionDetails) {
    throw new Error(`Eval error: ${JSON.stringify(res.exceptionDetails)}`);
  }
  return res.result?.value;
}

async function capturePng(cdp, filename) {
  const { data } = await cdp.send('Page.captureScreenshot', {
    format: 'png',
    fromSurface: true,
  });
  const buf = Buffer.from(data, 'base64');
  for (const dir of OUT_DIRS) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, filename), buf);
  }
  console.log(`Captured ${filename} (${(buf.length / 1024).toFixed(1)} KB)`);
}

async function captureDemoGif(browserPort, baseUrl, mode = 'light') {
  const isDark = mode === 'dark';
  const outName = isDark ? 'demo-dark.gif' : 'demo.gif';
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `carrot-demo-${mode}-`));
  const framesDir = path.join(tmpDir, 'frames');
  fs.mkdirSync(framesDir);

  let frameNum = 0;
  const snap = async (cdp, count = 1) => {
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    const buf = Buffer.from(data, 'base64');
    for (let i = 0; i < count; i++) {
      frameNum++;
      fs.writeFileSync(path.join(framesDir, `frame_${String(frameNum).padStart(4, '0')}.png`), buf);
    }
  };

  const stageBg = isDark
    ? 'linear-gradient(135deg, #111116 0%, #17141f 55%, #11161d 100%)'
    : 'linear-gradient(135deg, #fff5eb 0%, #f5f0ff 55%, #eef7ff 100%)';
  const shellShadow = isDark
    ? '0 24px 54px rgba(0, 0, 0, 0.55), 0 4px 14px rgba(0, 0, 0, 0.35)'
    : '0 22px 50px rgba(30, 20, 10, 0.16), 0 4px 12px rgba(30, 20, 10, 0.08)';

  // Build a clean self-contained stage page hosting Dashboard + Floating Note side-by-side
  const stageHtml = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html {
    width: 960px; height: 600px; overflow: hidden;
  }
  body {
    width: 960px; height: 600px; overflow: hidden;
    background: ${stageBg};
    font-family: Inter, system-ui, sans-serif;
    display: flex; align-items: center; justify-content: center; gap: 28px;
    padding: 32px;
  }
  .window-shell {
    flex: 0 0 auto;
    box-shadow: ${shellShadow};
    overflow: hidden;
    background: transparent;
  }
  .dash-shell { border-radius: 12px; width: 480px; height: 536px; }
  .note-shell { border-radius: 10px; width: 380px; height: 420px; }
  iframe { width: 100%; height: 100%; border: none; display: block; background: transparent; }
</style>
</head>
<body>
  <div class="window-shell dash-shell">
    <iframe id="dash" src="${baseUrl}/index.html" width="480" height="536"></iframe>
  </div>
  <div class="window-shell note-shell">
    <iframe id="note" src="${baseUrl}/note.html?id=note-sprint" width="380" height="420"></iframe>
  </div>
</body>
</html>`;

  const stagePath = path.join(SRC_DIR, '__demo_stage.html');
  fs.writeFileSync(stagePath, stageHtml);

  try {
    const page = await openFreshPage(
      browserPort,
      `${baseUrl}/__demo_stage.html`,
      960,
      600,
      1,
      buildInitScript(mode)
    );
    await sleep(600);
    if (isDark) {
      await evalJs(page.cdp, `(() => {
        const noteWin = document.getElementById('note').contentWindow;
        if (typeof noteWin.applyColor === 'function') noteWin.applyColor('theme-dark');
        noteWin.document.getElementById('save-btn')?.classList.remove('unsaved');
        const dashWin = document.getElementById('dash').contentWindow;
        if (typeof dashWin.loadNotes === 'function') dashWin.loadNotes();
      })()`);
      await sleep(220);
    } else {
      await evalJs(page.cdp, `document.getElementById('note').contentWindow.document.getElementById('save-btn')?.classList.remove('unsaved')`);
    }

    // 1. Resting hero state (1.4s @ 10fps = 14 frames)
    await snap(page.cdp, 14);

    // 2. Type "sprint" into dashboard search bar letter by letter
    const query = 'sprint';
    for (let i = 1; i <= query.length; i++) {
      const sub = query.slice(0, i);
      await evalJs(page.cdp, `(() => {
        const d = document.getElementById('dash').contentWindow.document;
        const inp = d.getElementById('notes-search-input');
        inp.focus();
        inp.value = ${JSON.stringify(sub)};
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      })()`);
      await sleep(80);
      await snap(page.cdp, 2);
    }
    await snap(page.cdp, 12);

    // Clear dashboard search
    await evalJs(page.cdp, `(() => {
      const d = document.getElementById('dash').contentWindow.document;
      const inp = d.getElementById('notes-search-input');
      inp.value = '';
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.blur();
    })()`);
    await sleep(120);
    await snap(page.cdp, 8);

    // 2b. Filter by #work tag pill on dashboard
    await evalJs(page.cdp, `(() => {
      const d = document.getElementById('dash').contentWindow.document;
      d.querySelector('#notes-tag-filter-bar .tag-filter-pill[data-tag="work"]')?.click();
    })()`);
    await sleep(160);
    await snap(page.cdp, 12);

    // Reset tag filter back to All
    await evalJs(page.cdp, `(() => {
      const d = document.getElementById('dash').contentWindow.document;
      d.querySelector('#notes-tag-filter-bar .tag-filter-pill[data-tag=""]')?.click();
    })()`);
    await sleep(140);
    await snap(page.cdp, 6);

    // 3. Open Carrot Logo Menu in floating note
    await evalJs(page.cdp, `(() => {
      const d = document.getElementById('note').contentWindow.document;
      d.getElementById('carrot-menu-btn').click();
    })()`);
    await sleep(180);
    await snap(page.cdp, 14);

    // Pin "Find in Note" from Carrot menu
    await evalJs(page.cdp, `(() => {
      const d = document.getElementById('note').contentWindow.document;
      d.querySelector('#carrot-menu [data-pin-tool="find"]').click();
    })()`);
    await sleep(150);
    await snap(page.cdp, 10);

    // Click "Find in Note" row in Carrot menu
    await evalJs(page.cdp, `(() => {
      const d = document.getElementById('note').contentWindow.document;
      d.querySelector('#carrot-menu [data-carrot-action="find"]').click();
    })()`);
    await sleep(150);
    await snap(page.cdp, 5);

    // Type "v0.4.0" in note find bar (active unchecked line)
    const noteQ = 'v0.4.0';
    for (let i = 1; i <= noteQ.length; i++) {
      const sub = noteQ.slice(0, i);
      await evalJs(page.cdp, `(() => {
        const d = document.getElementById('note').contentWindow.document;
        const inp = d.getElementById('note-find-input');
        inp.focus();
        inp.value = ${JSON.stringify(sub)};
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      })()`);
      await sleep(80);
      await snap(page.cdp, 2);
    }
    await snap(page.cdp, 12);

    // Close find bar
    await evalJs(page.cdp, `(() => {
      const d = document.getElementById('note').contentWindow.document;
      d.getElementById('note-find-close').click();
    })()`);
    await sleep(120);
    await snap(page.cdp, 6);

    // 4. Switch note theme (syncing dashboard card live)
    const themeCycle = isDark
      ? ['theme-lavender', 'theme-orange', 'theme-dark']
      : ['theme-lavender', 'theme-dark', 'theme-orange'];
    for (const theme of themeCycle) {
      await evalJs(page.cdp, `(() => {
        const noteWin = document.getElementById('note').contentWindow;
        noteWin.applyColor(${JSON.stringify(theme)});
        noteWin.document.getElementById('save-btn')?.classList.remove('unsaved');
        const dashWin = document.getElementById('dash').contentWindow;
        if (typeof dashWin.loadNotes === 'function') dashWin.loadNotes();
      })()`);
      await sleep(240);
      await snap(page.cdp, 12);
    }

    await closePage(browserPort, page);

    // Encode high-quality 256-color palette-optimized GIF with smooth dithering
    const palette = path.join(tmpDir, 'palette.png');
    const gifOut = path.join(tmpDir, 'demo.gif');
    execFileSync('ffmpeg', [
      '-y', '-framerate', '10',
      '-i', path.join(framesDir, 'frame_%04d.png'),
      '-vf', 'scale=860:-1:flags=lanczos,palettegen=max_colors=256:stats_mode=full',
      palette,
    ], { stdio: 'ignore' });
    execFileSync('ffmpeg', [
      '-y', '-framerate', '10',
      '-i', path.join(framesDir, 'frame_%04d.png'),
      '-i', palette,
      '-lavfi', 'scale=860:-1:flags=lanczos [x]; [x][1:v] paletteuse=dither=floyd_steinberg',
      gifOut,
    ], { stdio: 'ignore' });

    const gifBuf = fs.readFileSync(gifOut);
    for (const dir of OUT_DIRS) {
      fs.writeFileSync(path.join(dir, outName), gifBuf);
    }
    console.log(`Captured ${outName} (${(gifBuf.length / 1024).toFixed(1)} KB, ${frameNum} frames)`);
  } finally {
    fs.rmSync(stagePath, { force: true });
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function main() {
  const { server, baseUrl } = await startStaticServer();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'carrot-chrome-'));
  const { proc, browserWsUrl } = await launchChrome(userDataDir);
  const browserPort = new URL(browserWsUrl).port;

  try {
    // 1. Dashboard screenshots (Light & Dark across My Notes, Sync & Cloud, Preferences)
    for (const mode of ['light', 'dark']) {
      const page = await openFreshPage(browserPort, `${baseUrl}/index.html`, 480, 640, 2, buildInitScript(mode));
      await capturePng(page.cdp, `dashboard-my-notes-${mode}.png`);

      await evalJs(page.cdp, `document.querySelector('button[data-tab="tab-sync"]').click()`);
      await sleep(750);
      await evalJs(page.cdp, `document.querySelector('.sync-provider-tab[data-sync-provider="webdav"]')?.click()`);
      await sleep(250);
      await capturePng(page.cdp, `dashboard-sync-cloud-${mode}.png`);

      // Scroll to Local Snapshots section for dedicated Backups & Snapshots screenshot
      await evalJs(page.cdp, `(() => {
        const el = document.getElementById('snapshots-count-badge')?.closest('.settings-card, .sync-section, .card') || document.getElementById('snapshots-count-badge');
        if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
      })()`);
      await sleep(250);
      await capturePng(page.cdp, `dashboard-backups-${mode}.png`);

      await evalJs(page.cdp, `document.querySelector('button[data-tab="tab-preferences"]').click()`);
      await sleep(250);
      await capturePng(page.cdp, `dashboard-preferences-${mode}.png`);

      // Open Global Command Palette (Ctrl+K) on My Notes tab
      await evalJs(page.cdp, `(() => {
        document.querySelector('button[data-tab="tab-notes"]').click();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', ctrlKey: true, bubbles: true, cancelable: true }));
      })()`);
      await sleep(250);
      await capturePng(page.cdp, `command-palette-${mode}.png`);

      await closePage(browserPort, page);
    }

    // 2. Floating note theme screenshots (2x HiDPI)
    const noteShots = [
      { id: 'note-sprint', file: 'note-theme-carrot-orange.png' },
      { id: 'note-shortcuts', file: 'note-theme-clean-dark-gray.png' },
      { id: 'note-reading', file: 'note-theme-lavender-purple.png' },
    ];
    for (const shot of noteShots) {
      const page = await openFreshPage(
        browserPort,
        `${baseUrl}/note.html?id=${shot.id}`,
        340,
        380,
        2,
        buildInitScript('light')
      );
      await evalJs(page.cdp, `document.getElementById('save-btn')?.classList.remove('unsaved')`);
      await capturePng(page.cdp, shot.file);
      await closePage(browserPort, page);
    }

    // 2b. Dedicated Tags & Reminders Date/Time Picker screenshots (Light & Dark, 2x HiDPI)
    for (const variant of [
      { mode: 'light', theme: 'theme-orange', file: 'note-reminders-tags.png' },
      { mode: 'dark', theme: 'theme-dark', file: 'note-reminders-tags-dark.png' },
    ]) {
      const page = await openFreshPage(
        browserPort,
        `${baseUrl}/note.html?id=note-sprint`,
        360,
        460,
        2,
        buildInitScript(variant.mode)
      );
      await evalJs(page.cdp, `(() => {
        if (typeof applyColor === 'function') applyColor(${JSON.stringify(variant.theme)});
        document.getElementById('save-btn')?.classList.remove('unsaved');
        document.getElementById('carrot-menu-btn')?.click();
        document.querySelector('#carrot-menu [data-carrot-action="tags"]')?.click();
        document.getElementById('carrot-menu-btn')?.click();
        document.querySelector('#carrot-menu [data-carrot-action="reminder"]')?.click();
        document.getElementById('note-reminder-add-btn')?.click();
      })()`);
      await sleep(250);
      await capturePng(page.cdp, variant.file);
      await closePage(browserPort, page);
    }

    // 2c. Floating Selection Formatting Toolbar screenshots (Light & Dark, 2x HiDPI)
    for (const variant of [
      { mode: 'light', theme: 'theme-orange', files: ['note-selection-toolbar-light.png'] },
      { mode: 'dark', theme: 'theme-dark', files: ['note-selection-toolbar.png', 'note-selection-toolbar-dark.png'] },
    ]) {
      const page = await openFreshPage(
        browserPort,
        `${baseUrl}/note.html?id=note-shortcuts`,
        360,
        360,
        2,
        buildInitScript(variant.mode)
      );
      await evalJs(page.cdp, `(() => {
        if (typeof applyColor === 'function') applyColor(${JSON.stringify(variant.theme)});
        document.getElementById('save-btn')?.classList.remove('unsaved');
      })()`);
      await sleep(120);
      // Double-click "highlight" natively via CDP so ProseMirror focuses, selects the word, and shows the floating toolbar
      const pt = await evalJs(page.cdp, `(() => {
        const el = document.querySelector('.ProseMirror mark') || document.querySelector('.ProseMirror em');
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
      })()`);
      if (pt) {
        await page.cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
        await page.cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
        await page.cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 2 });
        await page.cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 2 });
      }
      await sleep(350);
      for (const file of variant.files) {
        await capturePng(page.cdp, file);
      }
      await closePage(browserPort, page);
    }

    // 3. Animated Demo GIFs (Light & Dark)
    await captureDemoGif(browserPort, baseUrl, 'light');
    await captureDemoGif(browserPort, baseUrl, 'dark');
  } finally {
    proc.kill('SIGTERM');
    server.close();
    await sleep(250);
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
