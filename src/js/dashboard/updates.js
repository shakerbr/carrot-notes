import { invoke, listen, state } from './state.js';

export function openExternalLink(url) {
  if (!url) return;
  if (invoke) {
    invoke('open_external_url', { url }).catch((err) => {
      console.error('Failed to open external URL:', err);
    });
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export async function copyAboutDataDir() {
  const codeEl = document.getElementById('about-data-dir');
  const btn = document.getElementById('about-copy-path-btn');
  if (!codeEl || !btn) return;
  const text = codeEl.textContent.trim();
  let copied = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      copied = true;
    }
  } catch (_) {
    // WebKitGTK on tauri:// may block navigator.clipboard; fall back below
  }
  if (!copied) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      copied = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) {
      console.error('Failed to copy data path:', e);
    }
  }
  if (copied) {
    const prev = btn.textContent;
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = prev; }, 1400);
  }
}

export function showUpdateUI(info) {
  state.latestUpdateInfo = info;
  const banner = document.getElementById('update-banner');
  const msg = document.getElementById('update-banner-msg');
  const dot = document.getElementById('about-update-dot');
  const statusEl = document.getElementById('about-update-status');
  const checkBtn = document.getElementById('about-check-update-btn');

  if (info && info.updateAvailable) {
    if (msg) msg.textContent = `Update v${info.latestVersion} available`;
    if (banner) banner.style.display = 'flex';
    if (dot) dot.classList.add('visible');
    if (statusEl) statusEl.textContent = `v${info.latestVersion} is ready to install`;
    if (checkBtn) checkBtn.textContent = `Install v${info.latestVersion}`;
  } else {
    if (banner) banner.style.display = 'none';
    if (dot) dot.classList.remove('visible');
  }
}

function formatUpdateBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

function setUpdateProgressBars(visible, percent, indeterminate = false) {
  const tracks = [
    document.getElementById('update-banner-progress'),
    document.getElementById('about-update-progress'),
  ];
  const fills = [
    document.getElementById('update-banner-progress-fill'),
    document.getElementById('about-update-progress-fill'),
  ];
  tracks.forEach((t) => { if (t) t.style.display = visible ? 'block' : 'none'; });
  fills.forEach((f) => {
    if (!f) return;
    f.classList.toggle('indeterminate', !!indeterminate);
    if (!indeterminate && typeof percent === 'number') {
      f.style.width = `${Math.max(0, Math.min(100, percent))}%`;
    }
  });
}

export function applyUpdateProgressPayload(payload) {
  if (!payload) return;
  const msgEl = document.getElementById('update-banner-msg');
  const statusEl = document.getElementById('about-update-status');
  const bannerBtn = document.getElementById('update-banner-install');
  const aboutBtn = document.getElementById('about-check-update-btn');
  const versionLabel = state.latestUpdateInfo?.latestVersion
    ? `v${state.latestUpdateInfo.latestVersion}`
    : 'update';

  if (payload.stage === 'downloading') {
    const hasTotal = typeof payload.total === 'number' && payload.total > 0;
    const pct = typeof payload.percent === 'number' ? payload.percent : null;
    let text = payload.message || `Downloading ${versionLabel}...`;
    if (hasTotal && pct !== null) {
      text = `Downloading ${versionLabel} — ${pct}% (${formatUpdateBytes(payload.downloaded)} / ${formatUpdateBytes(payload.total)})`;
    } else if (payload.downloaded > 0) {
      text = `Downloading ${versionLabel} — ${formatUpdateBytes(payload.downloaded)}`;
    }
    if (msgEl) msgEl.textContent = text;
    if (statusEl) statusEl.textContent = text;
    if (bannerBtn) bannerBtn.textContent = pct !== null ? `${pct}%` : 'Downloading...';
    if (aboutBtn) aboutBtn.textContent = pct !== null ? `Downloading ${pct}%` : 'Downloading...';
    setUpdateProgressBars(true, pct ?? 0, !hasTotal);
  } else if (payload.stage === 'installing') {
    const text = payload.message || 'Installing update...';
    if (msgEl) msgEl.textContent = text;
    if (statusEl) statusEl.textContent = text;
    if (bannerBtn) bannerBtn.textContent = 'Installing...';
    if (aboutBtn) aboutBtn.textContent = 'Installing...';
    setUpdateProgressBars(true, 100, true);
  } else if (payload.stage === 'restarting') {
    const text = payload.message || 'Restarting Carrot Notes...';
    if (msgEl) msgEl.textContent = text;
    if (statusEl) statusEl.textContent = text;
    if (bannerBtn) bannerBtn.textContent = 'Restarting...';
    if (aboutBtn) aboutBtn.textContent = 'Restarting...';
    setUpdateProgressBars(true, 100, false);
  } else if (payload.stage === 'error') {
    setUpdateProgressBars(false, 0, false);
    if (msgEl && state.latestUpdateInfo?.latestVersion) {
      msgEl.textContent = `Update v${state.latestUpdateInfo.latestVersion} available`;
    }
    if (statusEl && payload.message) statusEl.textContent = payload.message;
  }
}

export async function runUpdateInstall() {
  if (!invoke || !state.latestUpdateInfo || !state.latestUpdateInfo.updateAvailable) return;
  const bannerBtn = document.getElementById('update-banner-install');
  const dismissBtn = document.getElementById('update-banner-dismiss');
  const aboutBtn = document.getElementById('about-check-update-btn');
  const statusEl = document.getElementById('about-update-status');
  const msgEl = document.getElementById('update-banner-msg');

  const mode = state.latestUpdateInfo.installMode || 'browser';
  const isBrowserFallback = mode === 'browser' || mode === 'flatpak';

  if (bannerBtn) { bannerBtn.disabled = true; bannerBtn.textContent = isBrowserFallback ? 'Opening...' : 'Starting...'; }
  if (dismissBtn) dismissBtn.style.display = 'none';
  if (aboutBtn) { aboutBtn.disabled = true; aboutBtn.textContent = isBrowserFallback ? 'Opening...' : 'Starting...'; }
  if (statusEl) statusEl.textContent = isBrowserFallback ? 'Opening download page...' : 'Connecting to GitHub...';
  if (!isBrowserFallback) {
    if (msgEl) msgEl.textContent = `Downloading v${state.latestUpdateInfo.latestVersion}...`;
    setUpdateProgressBars(true, 0, true);
  }

  try {
    const result = await invoke('install_update', {
      downloadUrl: state.latestUpdateInfo.downloadUrl,
      assetName: state.latestUpdateInfo.assetName || '',
      installMode: state.latestUpdateInfo.installMode || 'browser',
    });
    if (statusEl) statusEl.textContent = result;
    setUpdateProgressBars(false, 0, false);
  } catch (e) {
    console.error('Update install failed:', e);
    setUpdateProgressBars(false, 0, false);
    if (statusEl) statusEl.textContent = String(e);
    if (msgEl && state.latestUpdateInfo?.latestVersion) {
      msgEl.textContent = `Update v${state.latestUpdateInfo.latestVersion} available`;
    }
  } finally {
    if (dismissBtn) dismissBtn.style.display = '';
    if (bannerBtn) { bannerBtn.disabled = false; bannerBtn.textContent = 'Update Now'; }
    if (aboutBtn) {
      aboutBtn.disabled = false;
      aboutBtn.textContent = state.latestUpdateInfo?.updateAvailable
        ? `Install v${state.latestUpdateInfo.latestVersion}`
        : 'Check for Updates';
    }
  }
}

export async function checkForUpdatesUI(manual = false) {
  if (!invoke) return;
  const aboutBtn = document.getElementById('about-check-update-btn');
  const statusEl = document.getElementById('about-update-status');

  if (manual && state.latestUpdateInfo && state.latestUpdateInfo.updateAvailable) {
    await runUpdateInstall();
    return;
  }

  if (manual) {
    if (aboutBtn) { aboutBtn.disabled = true; aboutBtn.textContent = 'Checking...'; }
    if (statusEl) statusEl.textContent = '';
  }

  try {
    const info = await invoke('check_for_updates', { notify: !manual });
    showUpdateUI(info);
    if (manual && !info.updateAvailable && statusEl) {
      statusEl.textContent = `You're up to date (v${info.currentVersion})`;
    }
  } catch (e) {
    if (manual && statusEl) {
      statusEl.textContent = 'Offline or unable to check updates';
    }
  } finally {
    if (aboutBtn) {
      aboutBtn.disabled = false;
      if (!state.latestUpdateInfo || !state.latestUpdateInfo.updateAvailable) {
        aboutBtn.textContent = 'Check for Updates';
      }
    }
  }
}

export async function initAboutTab() {
  if (navigator.platform && /mac/i.test(navigator.platform)) {
    document.querySelectorAll('#tab-about .mod-key').forEach((el) => {
      el.textContent = '⌘';
    });
  }

  document.querySelectorAll('#tab-about [data-url]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openExternalLink(el.getAttribute('data-url'));
    });
  });

  document.getElementById('about-copy-path-btn')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    copyAboutDataDir();
  });

  document.getElementById('about-check-update-btn')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    checkForUpdatesUI(true);
  });

  document.getElementById('update-banner-install')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    runUpdateInstall();
  });

  document.getElementById('update-banner-dismiss')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const banner = document.getElementById('update-banner');
    if (banner) banner.style.display = 'none';
  });

  if (listen) {
    listen('update-progress', (event) => {
      applyUpdateProgressPayload(event?.payload);
    }).catch(console.error);
  }

  if (!invoke) return;
  try {
    const info = await invoke('get_app_info');
    const versionEl = document.getElementById('about-version-badge');
    const dirEl = document.getElementById('about-data-dir');
    if (versionEl && info && info.version) {
      versionEl.textContent = `v${info.version}`;
    }
    if (dirEl && info && info.dataDir) {
      dirEl.textContent = info.dataDir;
      dirEl.title = info.dataDir;
      dirEl.dataset.hydrated = 'true';
    }
  } catch (e) {
    console.error('Failed to load app info:', e);
  }

  // Silent background update check 3s after launch (only notifies if newer release exists)
  setTimeout(() => { checkForUpdatesUI(false); }, 3000);
}
