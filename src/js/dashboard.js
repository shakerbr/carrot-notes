    const invoke = window.__TAURI__ ? window.__TAURI__.core.invoke : null;
    const listen = window.__TAURI__ ? window.__TAURI__.event.listen : null;
    const { getCurrentWindow } = window.__TAURI__ ? window.__TAURI__.window : { getCurrentWindow: null };

    let notes = [];
    let currentSearchQuery = '';
    let appWindow = null;
    let localSyncTimer = null;
    let cloudSyncTimer = null;

    let settings = {
      theme: "system",
      startOnBoot: false,
      globalShortcut: {
        enabled: false,
        shortcut: "Alt+Shift+N",
        action: "create_note"
      },
      defaultSize: { width: 280, height: 300 },
      defaultFont: { family: "Caveat", size: "20px" },
      defaultColor: "theme-orange",
      autosave: true,
      autosaveInterval: 5,
      readOnlyMode: false,
      defaultReadOnly: false,
      customFonts: [],
      customFontSizes: [],
      colors: [
        { id: "theme-orange", name: "Carrot Orange", bg: "#FFF2E6", text: "#5C2D00", dot: "#FF9E42", isBuiltIn: true, enabled: true },
        { id: "theme-yellow", name: "Soft Yellow", bg: "#FFFDE6", text: "#4A4000", dot: "#E6D33C", isBuiltIn: true, enabled: true },
        { id: "theme-green", name: "Mint Green", bg: "#EAFDF5", text: "#034A2E", dot: "#3CD69E", isBuiltIn: true, enabled: true },
        { id: "theme-blue", name: "Ice Blue", bg: "#EAF9FF", text: "#003F5C", dot: "#3CB8E6", isBuiltIn: true, enabled: true },
        { id: "theme-lavender", name: "Lavender Purple", bg: "#F9EFFF", text: "#38006E", dot: "#B069F5", isBuiltIn: true, enabled: true },
        { id: "theme-dark", name: "Clean Dark Gray", bg: "#2D2D35", text: "#E2E2EA", dot: "#5C5C6B", isBuiltIn: true, enabled: true }
      ],
      localSync: {
        enabled: false,
        dir: "",
        mode: "manual",
        interval: 60
      },
      cloudSync: {
        enabled: false,
        endpoint: "",
        token: "",
        mode: "manual",
        interval: 60
      }
    };

    const themeMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    function normalizeThemeSetting(theme) {
      if (theme === 'dark' || theme === 'light' || theme === 'system') return theme;
      return 'system';
    }

    function resolveEffectiveTheme(theme) {
      const mode = normalizeThemeSetting(theme ?? settings.theme);
      if (mode === 'system') {
        return themeMediaQuery.matches ? 'dark' : 'light';
      }
      return mode;
    }

    function applyDashboardTheme(themeSetting) {
      document.body.classList.toggle('dark-mode', resolveEffectiveTheme(themeSetting) === 'dark');
    }

    function updateThemeSegmentedUI() {
      const mode = normalizeThemeSetting(settings.theme);
      const container = document.getElementById('theme-mode-segmented');
      if (!container) return;
      container.dataset.theme = mode;
      container.querySelectorAll('.theme-segment').forEach(btn => {
        const active = btn.dataset.theme === mode;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-checked', active ? 'true' : 'false');
      });
    }

    window.setThemeMode = function(mode) {
      settings.theme = normalizeThemeSetting(mode);
      updateThemeSegmentedUI();
      applyDashboardTheme(settings.theme);
      saveSettings();
    };

    function setupThemeSystemListener() {
      const onSystemThemeChange = () => {
        if (normalizeThemeSetting(settings.theme) === 'system') {
          applyDashboardTheme('system');
        }
      };
      if (themeMediaQuery.addEventListener) {
        themeMediaQuery.addEventListener('change', onSystemThemeChange);
      } else {
        themeMediaQuery.addListener(onSystemThemeChange);
      }
    }

    if (getCurrentWindow) {
      appWindow = getCurrentWindow();
    }

    function setupWindowResizeHandles() {
      if (!appWindow) return;
      document.querySelectorAll('.window-resize-handle').forEach(handle => {
        handle.addEventListener('mousedown', (e) => {
          if (e.buttons !== 1) return;
          e.preventDefault();
          e.stopPropagation();
          const direction = handle.getAttribute('data-direction');
          appWindow.startResizeDragging(direction).catch(console.error);
        });
      });
    }

    // Initialize Dashboard UI
    document.addEventListener('DOMContentLoaded', () => {
      setupThemeSystemListener();

      // 1. Setup programmatic dragging listener to fix Wayland borderless dragging
      if (appWindow) {
        document.getElementById('drag-header').addEventListener('mousedown', (e) => {
          if (!e.target.closest('.no-drag')) {
            appWindow.startDragging();
          }
        });
        setupWindowResizeHandles();
      }

      // 3. Load Settings from Rust & populate UI
      loadSettings().then(() => {
        // 4. Load all notes and spawn previously open notes
        loadAllNotes(true); // openPrevious = true
      });

      // 5. Watch for changes from other windows
      if (listen) {
        listen('notes-changed', () => {
          loadAllNotes(false); // reload but don't reopen (already open)
        });
        
        listen('create-note', () => {
          createNewNote();
        });

        listen('settings-changed', () => {
          loadSettings();
        });
      }
    });

    // Window controls
    document.getElementById('min-btn').addEventListener('click', () => {
      if (appWindow) appWindow.minimize();
    });

    document.getElementById('close-btn').addEventListener('click', () => {
      if (appWindow) appWindow.close(); // hides to system tray in Rust
    });

    // Tab switcher
    window.switchTab = function(tabId) {
      document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
      document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));

      document.getElementById(tabId).classList.add('active');
      event.target.classList.add('active');
    };

    // Load Settings
    async function loadSettings() {
      if (invoke) {
        try {
          const sJson = await invoke('load_settings');
          const loaded = JSON.parse(sJson);
          
          // Merge objects
          if (loaded.colors) {
            settings = { ...settings, ...loaded };
          } else {
            // Keep default colors if empty/null
            settings = { ...settings, ...loaded, colors: settings.colors };
          }
        } catch(e) {
          console.error("Failed to load settings:", e);
        }
      } else {
        const sJson = localStorage.getItem('carrotnotes_settings');
        if (sJson) {
          try { settings = JSON.parse(sJson); } catch(e){}
        }
      }

      settings.theme = normalizeThemeSetting(settings.theme);
      applyDashboardTheme(settings.theme);

      if (invoke) {
        try {
          settings.startOnBoot = await invoke('get_autostart_enabled');
        } catch (e) {
          console.error("Failed to check autostart state:", e);
        }
      }

      populateSettingsUI();
      startSyncSchedulers();
    }

    function populateSettingsUI() {
      // Appearance & startup
      updateThemeSegmentedUI();
      const startOnBootEl = document.getElementById('start-on-boot-toggle');
      if (startOnBootEl) {
        startOnBootEl.checked = !!settings.startOnBoot;
      }
      const gs = settings.globalShortcut || { enabled: false, shortcut: 'Alt+Shift+N', action: 'create_note' };
      settings.globalShortcut = gs;
      const gsToggle = document.getElementById('global-shortcut-toggle');
      const gsRecorder = document.getElementById('global-shortcut-recorder');
      const gsAction = document.getElementById('global-shortcut-action');
      const gsConfig = document.getElementById('global-shortcut-config');
      if (gsToggle) gsToggle.checked = !!gs.enabled;
      if (gsRecorder) {
        const sc = gs.shortcut || 'Alt+Shift+N';
        gsRecorder.dataset.shortcut = sc;
        gsRecorder.textContent = sc;
        syncShortcutModPills(sc);
      }
      if (gsAction) gsAction.value = gs.action || 'create_note';
      if (gsConfig) gsConfig.style.display = gs.enabled ? 'block' : 'none';
      
      // Default note formatting
      document.getElementById('strict-readonly-toggle').checked = settings.readOnlyMode;
      document.getElementById('default-readonly-toggle').checked = settings.defaultReadOnly || false;
      document.getElementById('autosave-toggle').checked = settings.autosave;
      document.getElementById('autosave-interval').value = settings.autosaveInterval;
      document.getElementById('default-width').value = settings.defaultSize.width;
      document.getElementById('default-height').value = settings.defaultSize.height;
      
      // Rebuild and sync custom fonts select elements
      rebuildUIFontSelects();
      
      // Local Sync Settings
      document.getElementById('local-sync-toggle').checked = settings.localSync.enabled;
      document.getElementById('local-sync-dir').value = settings.localSync.dir || '';
      document.getElementById('local-sync-mode').value = settings.localSync.mode;
      document.getElementById('local-sync-interval').value = settings.localSync.interval;
      
      // Cloud Sync Settings
      document.getElementById('cloud-sync-toggle').checked = settings.cloudSync.enabled;
      document.getElementById('cloud-sync-endpoint').value = settings.cloudSync.endpoint || '';
      document.getElementById('cloud-sync-token').value = settings.cloudSync.token || '';
      document.getElementById('cloud-sync-mode').value = settings.cloudSync.mode;
      document.getElementById('cloud-sync-interval').value = settings.cloudSync.interval;
      
      updateIntervalVisibility();
      updateSyncDisabledStates();
      renderColorManager();
      renderCustomFontsAndSizes();
    }

    function updateSyncDisabledStates() {
      const localEnabled = document.getElementById('local-sync-toggle').checked;
      document.getElementById('local-sync-dir').disabled = !localEnabled;
      document.getElementById('local-sync-mode').disabled = !localEnabled;
      document.getElementById('local-sync-interval').disabled = !localEnabled;
      const localBtn = document.querySelector('button[onclick="syncLocalNow()"]');
      if (localBtn) {
        localBtn.disabled = !localEnabled;
        localBtn.classList.toggle('disabled-btn', !localEnabled);
      }

      const cloudEnabled = document.getElementById('cloud-sync-toggle').checked;
      document.getElementById('cloud-sync-endpoint').disabled = !cloudEnabled;
      document.getElementById('cloud-sync-token').disabled = !cloudEnabled;
      document.getElementById('cloud-sync-mode').disabled = !cloudEnabled;
      document.getElementById('cloud-sync-interval').disabled = !cloudEnabled;
      const cloudBtn = document.querySelector('button[onclick="syncCloudNow()"]');
      if (cloudBtn) {
        cloudBtn.disabled = !cloudEnabled;
        cloudBtn.classList.toggle('disabled-btn', !cloudEnabled);
      }
      if (window.initCustomSelects) {
        window.initCustomSelects();
      }
    }

    function updateIntervalVisibility() {
      const localMode = document.getElementById('local-sync-mode').value;
      document.getElementById('local-interval-group').style.display = localMode === 'scheduled' ? 'block' : 'none';
      
      const cloudMode = document.getElementById('cloud-sync-mode').value;
      document.getElementById('cloud-interval-group').style.display = cloudMode === 'scheduled' ? 'block' : 'none';
      
      const autosave = document.getElementById('autosave-toggle').checked;
      document.getElementById('autosave-interval-group').style.display = autosave ? 'block' : 'none';
    }

    function readSettingsFromUI() {
      const activeThemeBtn = document.querySelector('#theme-mode-segmented .theme-segment.active');
      if (activeThemeBtn) {
        settings.theme = normalizeThemeSetting(activeThemeBtn.dataset.theme);
      }
      const startOnBootEl = document.getElementById('start-on-boot-toggle');
      if (startOnBootEl) {
        settings.startOnBoot = startOnBootEl.checked;
      }
      const gsToggle = document.getElementById('global-shortcut-toggle');
      const gsRecorder = document.getElementById('global-shortcut-recorder');
      const gsAction = document.getElementById('global-shortcut-action');
      settings.globalShortcut = {
        enabled: gsToggle ? gsToggle.checked : false,
        shortcut: (gsRecorder && gsRecorder.dataset.shortcut) ? gsRecorder.dataset.shortcut : 'Alt+Shift+N',
        action: gsAction ? gsAction.value : 'create_note',
      };
      settings.readOnlyMode = document.getElementById('strict-readonly-toggle').checked;
      settings.defaultReadOnly = document.getElementById('default-readonly-toggle').checked;
      settings.autosave = document.getElementById('autosave-toggle').checked;
      settings.autosaveInterval = parseInt(document.getElementById('autosave-interval').value, 10) || 5;
      settings.defaultSize.width = parseInt(document.getElementById('default-width').value, 10) || 280;
      settings.defaultSize.height = parseInt(document.getElementById('default-height').value, 10) || 300;
      settings.defaultFont.family = document.getElementById('default-font-family').value;
      settings.defaultFont.size = document.getElementById('default-font-size').value;
      
      // Determine default color based on ordering (first enabled color in list)
      const firstActiveColor = settings.colors.find(c => c.enabled) || settings.colors[0];
      settings.defaultColor = firstActiveColor ? firstActiveColor.id : 'theme-orange';
      
      settings.localSync.enabled = document.getElementById('local-sync-toggle').checked;
      settings.localSync.dir = document.getElementById('local-sync-dir').value.trim();
      settings.localSync.mode = document.getElementById('local-sync-mode').value;
      settings.localSync.interval = parseInt(document.getElementById('local-sync-interval').value, 10) || 60;
      
      settings.cloudSync.enabled = document.getElementById('cloud-sync-toggle').checked;
      settings.cloudSync.endpoint = document.getElementById('cloud-sync-endpoint').value.trim();
      settings.cloudSync.token = document.getElementById('cloud-sync-token').value.trim();
      settings.cloudSync.mode = document.getElementById('cloud-sync-mode').value;
      settings.cloudSync.interval = parseInt(document.getElementById('cloud-sync-interval').value, 10) || 60;
    }

    window.toggleStartOnBoot = async function() {
      const el = document.getElementById('start-on-boot-toggle');
      if (!el) return;
      const desired = el.checked;
      if (invoke) {
        try {
          const actual = await invoke('set_autostart_enabled', { enabled: desired });
          el.checked = !!actual;
          settings.startOnBoot = !!actual;
        } catch (e) {
          console.error("Failed to update start on boot:", e);
          el.checked = !desired;
          settings.startOnBoot = !desired;
          return;
        }
      } else {
        settings.startOnBoot = desired;
      }
      saveSettings();
    };

    window.updateGlobalShortcutSetting = async function() {
      const gsToggle = document.getElementById('global-shortcut-toggle');
      const gsRecorder = document.getElementById('global-shortcut-recorder');
      const gsAction = document.getElementById('global-shortcut-action');
      const gsConfig = document.getElementById('global-shortcut-config');
      const gsStatus = document.getElementById('global-shortcut-status');
      if (!gsToggle || !gsRecorder || !gsAction) return;

      const enabled = gsToggle.checked;
      const shortcut = gsRecorder.dataset.shortcut || 'Alt+Shift+N';
      const action = gsAction.value;
      if (gsConfig) gsConfig.style.display = enabled ? 'block' : 'none';

      if (invoke) {
        try {
          const msg = await invoke('apply_global_shortcut', { enabled, shortcut, action });
          if (gsStatus) {
            gsStatus.textContent = msg;
            gsStatus.className = enabled ? 'global-shortcut-status ok' : 'global-shortcut-status';
          }
        } catch (e) {
          console.error('Failed to apply global shortcut:', e);
          if (gsStatus) {
            gsStatus.textContent = String(e);
            gsStatus.className = 'global-shortcut-status error';
          }
        }
      }
      saveSettings();
    };

    window.saveSettings = function() {
      readSettingsFromUI();
      updateIntervalVisibility();
      updateSyncDisabledStates();
      
      const settingsJson = JSON.stringify(settings);
      localStorage.setItem('carrotnotes_settings', settingsJson);
      
      if (invoke) {
        invoke('save_settings', { settingsJson })
          .then(() => {
            if (window.__TAURI__) {
              window.__TAURI__.event.emit('settings-changed');
            }
          })
          .catch(console.error);
      }
      
      applyDashboardTheme(settings.theme);
      
      startSyncSchedulers();
    };

    // Color manager rendering
    function renderColorManager() {
      const container = document.getElementById('color-manager-list');
      if (!container) return;
      container.innerHTML = '';
      
      settings.colors.forEach((color, index) => {
        const item = document.createElement('div');
        item.className = 'color-item';
        
        const left = document.createElement('div');
        left.className = 'color-item-left';
        
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = color.enabled;
        checkbox.title = "Enable color";
        checkbox.addEventListener('change', () => {
          color.enabled = checkbox.checked;
          saveSettings();
        });
        
        const dot = document.createElement('span');
        dot.className = 'color-preview-dot';
        if (color.isBuiltIn) {
          dot.style.backgroundColor = color.dot;
        } else {
          dot.style.backgroundColor = color.bg;
        }
        
        const label = document.createElement('span');
        label.className = 'color-label';
        label.innerText = color.name;
        
        const badge = document.createElement('span');
        badge.className = 'color-badge';
        badge.innerText = color.isBuiltIn ? "Built-in" : "Custom";
        
        left.appendChild(checkbox);
        left.appendChild(dot);
        left.appendChild(label);
        left.appendChild(badge);
        
        // Show "Default" indicator if it's the first active color
        const firstActiveColor = settings.colors.find(c => c.enabled) || settings.colors[0];
        if (firstActiveColor && firstActiveColor.id === color.id) {
          const defBadge = document.createElement('span');
          defBadge.className = 'color-badge';
          defBadge.style.backgroundColor = 'var(--primary-color)';
          defBadge.style.color = 'white';
          defBadge.style.fontSize = '9px';
          defBadge.innerText = "Default";
          left.appendChild(defBadge);
        }
        
        const actions = document.createElement('div');
        actions.className = 'color-item-actions';
        
        // Up Arrow
        const upBtn = document.createElement('button');
        upBtn.className = 'btn-arrow';
        upBtn.title = "Move Up";
        upBtn.disabled = index === 0;
        upBtn.innerHTML = `
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <line x1="12" y1="19" x2="12" y2="5"></line>
            <polyline points="5 12 12 5 19 12"></polyline>
          </svg>
        `;
        upBtn.addEventListener('click', () => {
          if (index > 0) {
            const temp = settings.colors[index - 1];
            settings.colors[index - 1] = settings.colors[index];
            settings.colors[index] = temp;
            saveSettings();
            renderColorManager();
          }
        });
        
        // Down Arrow
        const downBtn = document.createElement('button');
        downBtn.className = 'btn-arrow';
        downBtn.title = "Move Down";
        downBtn.disabled = index === settings.colors.length - 1;
        downBtn.innerHTML = `
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <line x1="12" y1="5" x2="12" y2="19"></line>
            <polyline points="19 12 12 19 5 12"></polyline>
          </svg>
        `;
        downBtn.addEventListener('click', () => {
          if (index < settings.colors.length - 1) {
            const temp = settings.colors[index + 1];
            settings.colors[index + 1] = settings.colors[index];
            settings.colors[index] = temp;
            saveSettings();
            renderColorManager();
          }
        });
        
        actions.appendChild(upBtn);
        actions.appendChild(downBtn);
        
        if (!color.isBuiltIn) {
          const delBtn = document.createElement('button');
          delBtn.className = 'btn-color-delete';
          delBtn.title = "Delete Custom Color";
          delBtn.innerHTML = `
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
            </svg>
          `;
          delBtn.addEventListener('click', async () => {
            if (await showCustomConfirm(`Remove custom color "${color.name}"?`, "Delete Color")) {
              if (settings.defaultColor === color.id) {
                settings.defaultColor = "theme-orange";
              }
              settings.colors = settings.colors.filter(c => c.id !== color.id);
              saveSettings();
              renderColorManager();
            }
          });
          actions.appendChild(delBtn);
        }
        
        item.appendChild(left);
        item.appendChild(actions);
        container.appendChild(item);
      });
    }

    window.addCustomColor = async function() {
      const nameEl = document.getElementById('new-color-name');
      const bgEl = document.getElementById('new-color-bg');
      const textEl = document.getElementById('new-color-text');
      
      const name = nameEl.value.trim();
      if (!name) {
        await showCustomAlert("Please enter a color name", "Missing Input");
        return;
      }
      
      const bg = bgEl.value;
      const text = textEl.value;
      const id = 'custom_' + Date.now();
      
      const newColor = {
        id,
        name,
        bg,
        text,
        isBuiltIn: false,
        enabled: true
      };
      
      settings.colors.push(newColor);
      nameEl.value = '';
      
      saveSettings();
      renderColorManager();
    };

    function rebuildUIFontSelects() {
      const familySelect = document.getElementById('default-font-family');
      const sizeSelect = document.getElementById('default-font-size');
      if (!familySelect || !sizeSelect) return;
      
      const currentFamily = settings.defaultFont.family;
      const currentSize = settings.defaultFont.size;
      
      // Populate family select
      familySelect.innerHTML = `
        <option value="Caveat">Handwriting</option>
        <option value="Inter">Inter (UI)</option>
        <option value="Roboto">Roboto</option>
        <option value="Courier Prime">Monospace</option>
      `;
      if (settings.customFonts) {
        settings.customFonts.forEach(font => {
          const opt = document.createElement('option');
          opt.value = font;
          opt.innerText = font;
          familySelect.appendChild(opt);
        });
      }
      familySelect.value = currentFamily;
      if (!familySelect.value && familySelect.options.length > 0) {
        familySelect.value = familySelect.options[0].value;
      }
      
      // Populate size select
      sizeSelect.innerHTML = `
        <option value="14px">14px</option>
        <option value="16px">16px</option>
        <option value="18px">18px</option>
        <option value="20px">20px</option>
        <option value="22px">22px</option>
        <option value="24px">24px</option>
        <option value="28px">28px</option>
      `;
      if (settings.customFontSizes) {
        settings.customFontSizes.forEach(size => {
          let normalized = size;
          if (!normalized.endsWith('px')) normalized += 'px';
          const opt = document.createElement('option');
          opt.value = normalized;
          opt.innerText = normalized;
          let exists = Array.from(sizeSelect.options).some(o => o.value === normalized);
          if (!exists) {
            sizeSelect.appendChild(opt);
          }
        });
      }
      sizeSelect.value = currentSize;
      if (!sizeSelect.value && sizeSelect.options.length > 0) {
        sizeSelect.value = sizeSelect.options[0].value;
      }
      if (window.initCustomSelects) {
        window.initCustomSelects();
      }
    }

    function renderCustomFontsAndSizes() {
      const fontsContainer = document.getElementById('custom-fonts-manager-list');
      const sizesContainer = document.getElementById('custom-sizes-manager-list');
      if (!fontsContainer || !sizesContainer) return;
      
      fontsContainer.innerHTML = '';
      sizesContainer.innerHTML = '';
      
      // Render custom fonts
      if (!settings.customFonts || settings.customFonts.length === 0) {
        fontsContainer.innerHTML = '<div style="font-size: 11px; opacity: 0.5; padding: 4px;">No custom fonts</div>';
      } else {
        settings.customFonts.forEach(font => {
          const item = document.createElement('div');
          item.className = 'color-item';
          item.style.padding = '6px 10px';
          
          const name = document.createElement('span');
          name.className = 'color-label';
          name.style.fontSize = '12px';
          name.innerText = font;
          
          const delBtn = document.createElement('button');
          delBtn.className = 'btn-color-delete';
          delBtn.innerHTML = `
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width:12px; height:12px;">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
            </svg>
          `;
          delBtn.addEventListener('click', () => {
            settings.customFonts = settings.customFonts.filter(f => f !== font);
            saveSettings();
            renderCustomFontsAndSizes();
            rebuildUIFontSelects();
          });
          
          item.appendChild(name);
          item.appendChild(delBtn);
          fontsContainer.appendChild(item);
        });
      }
      
      // Render custom sizes
      if (!settings.customFontSizes || settings.customFontSizes.length === 0) {
        sizesContainer.innerHTML = '<div style="font-size: 11px; opacity: 0.5; padding: 4px;">No custom sizes</div>';
      } else {
        settings.customFontSizes.forEach(size => {
          const item = document.createElement('div');
          item.className = 'color-item';
          item.style.padding = '6px 10px';
          
          const name = document.createElement('span');
          name.className = 'color-label';
          name.style.fontSize = '12px';
          name.innerText = size.endsWith('px') ? size : size + 'px';
          
          const delBtn = document.createElement('button');
          delBtn.className = 'btn-color-delete';
          delBtn.innerHTML = `
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width:12px; height:12px;">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
            </svg>
          `;
          delBtn.addEventListener('click', () => {
            settings.customFontSizes = settings.customFontSizes.filter(s => s !== size);
            saveSettings();
            renderCustomFontsAndSizes();
            rebuildUIFontSelects();
          });
          
          item.appendChild(name);
          item.appendChild(delBtn);
          sizesContainer.appendChild(item);
        });
      }
    }

    window.addCustomFont = async function() {
      const input = document.getElementById('new-font-name');
      const font = input.value.trim();
      if (!font) {
        await showCustomAlert("Please enter a font name", "Missing Input");
        return;
      }
      if (!settings.customFonts) settings.customFonts = [];
      if (!settings.customFonts.includes(font)) {
        settings.customFonts.push(font);
      }
      input.value = '';
      saveSettings();
      renderCustomFontsAndSizes();
      rebuildUIFontSelects();
    };

    window.addCustomFontSize = async function() {
      const input = document.getElementById('new-font-size');
      let size = input.value.trim();
      if (!size) {
        await showCustomAlert("Please enter a font size", "Missing Input");
        return;
      }
      if (!size.endsWith('px')) {
        size += 'px';
      }
      if (!settings.customFontSizes) settings.customFontSizes = [];
      if (!settings.customFontSizes.includes(size)) {
        settings.customFontSizes.push(size);
      }
      input.value = '';
      saveSettings();
      renderCustomFontsAndSizes();
      rebuildUIFontSelects();
    };

    function highlightSearchTerms(escapedText, terms) {
      if (!terms || terms.length === 0) return escapedText;
      const escapedPatterns = terms.map(t => escapeHtml(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      const regex = new RegExp(`(${escapedPatterns.join('|')})`, 'gi');
      return escapedText.replace(regex, '<mark class="search-highlight">$1</mark>');
    }

    function renderNotesList() {
      const pinnedListEl = document.getElementById('pinned-notes-list');
      const recentListEl = document.getElementById('notes-list');
      const pinnedSection = document.getElementById('pinned-section');
      const recentSection = document.getElementById('recent-section');
      const emptyState = document.getElementById('empty-state');
      const searchEmptyState = document.getElementById('search-empty-state');
      const searchEmptySubtitle = document.getElementById('search-empty-subtitle');
      const statsBar = document.getElementById('notes-stats-bar');
      const toolbar = document.getElementById('notes-toolbar');
      const pinnedCountBadge = document.getElementById('pinned-count-badge');
      const recentCountBadge = document.getElementById('recent-count-badge');

      pinnedListEl.innerHTML = '';
      recentListEl.innerHTML = '';

      if (notes.length === 0) {
        pinnedSection.style.display = 'none';
        if (recentSection) recentSection.style.display = 'none';
        if (searchEmptyState) searchEmptyState.style.display = 'none';
        if (toolbar) toolbar.style.display = 'none';
        emptyState.style.display = 'flex';
        return;
      }

      emptyState.style.display = 'none';
      if (toolbar) toolbar.style.display = 'flex';

      const query = currentSearchQuery.trim();
      const terms = query ? query.toLowerCase().split(/\s+/).filter(Boolean) : [];
      const filteredNotes = terms.length > 0
        ? notes.filter(n => {
            const haystack = `${n.title || 'Untitled Note'}\n${n.content || ''}`.toLowerCase();
            return terms.every(term => haystack.includes(term));
          })
        : notes;

      if (statsBar) {
        const floatingCount = notes.filter(n => n.isOpen).length;
        const pinnedTotal = notes.filter(n => n.pinned).length;
        const pills = [];
        if (terms.length > 0) {
          pills.push(`<span class="notes-stat-pill accent">${filteredNotes.length} of ${notes.length} match${filteredNotes.length === 1 ? '' : 'es'}</span>`);
        } else {
          pills.push(`<span class="notes-stat-pill">${notes.length} ${notes.length === 1 ? 'note' : 'notes'}</span>`);
          if (floatingCount > 0) {
            pills.push(`<span class="notes-stat-pill accent">${floatingCount} floating</span>`);
          }
          if (pinnedTotal > 0) {
            pills.push(`<span class="notes-stat-pill">${pinnedTotal} pinned</span>`);
          }
        }
        statsBar.innerHTML = pills.join('');
        statsBar.style.display = 'flex';
      }

      if (filteredNotes.length === 0) {
        pinnedSection.style.display = 'none';
        if (recentSection) recentSection.style.display = 'none';
        if (searchEmptySubtitle) {
          searchEmptySubtitle.textContent = `No notes matching "${query}".`;
        }
        if (searchEmptyState) searchEmptyState.style.display = 'flex';
        return;
      }

      if (searchEmptyState) searchEmptyState.style.display = 'none';

      const pinnedNotes = filteredNotes.filter(n => n.pinned);
      const recentNotes = filteredNotes.filter(n => !n.pinned);
      const sortedPinned = [...pinnedNotes].reverse();
      const sortedRecent = [...recentNotes].reverse();

      if (pinnedCountBadge) pinnedCountBadge.textContent = String(sortedPinned.length);
      if (recentCountBadge) recentCountBadge.textContent = String(sortedRecent.length);

      pinnedSection.style.display = sortedPinned.length > 0 ? 'block' : 'none';
      if (recentSection) {
        recentSection.style.display = sortedRecent.length > 0 ? 'block' : 'none';
      }

      const renderNoteCard = (note, container) => {
        const previewCard = document.createElement('div');
        previewCard.className = 'note-card-preview';

        const colorObj = settings.colors.find(c => c.id === note.theme) || { id: note.theme, isBuiltIn: true };
        let noteAreaClass = 'preview-note-area';
        let noteAreaStyle = '';
        if (colorObj.isBuiltIn) {
          const themeId = colorObj.id || 'theme-orange';
          previewCard.classList.add(themeId);
          noteAreaClass += ` ${themeId}`;
        } else {
          noteAreaStyle = `background-color:${colorObj.bg};color:${colorObj.text};`;
          previewCard.style.borderLeftColor = colorObj.dot || colorObj.bg;
        }

        const isOpen = note.isOpen || false;
        const rawPreview = note.content
          ? escapeHtml(formatNotePreview(note.content))
          : 'Empty note...';
        const textContent = note.content ? highlightSearchTerms(rawPreview, terms) : rawPreview;

        const statusHtml = `<span class="status-badge ${isOpen ? 'active' : 'archived'}">${isOpen ? 'Floating' : 'Archived'}</span>`;
        const tempHtml = note.isTemporary ? `<span class="status-badge" style="background:#ff7a00; color:white; margin-left:4px;">Temporary</span>` : '';
        const noteTitle = highlightSearchTerms(escapeHtml(note.title || "Untitled Note"), terms);

        const isNotePinned = note.pinned || false;
        const pinIconHtml = `
          <button class="preview-action-btn no-drag pin-card-btn ${isNotePinned ? 'pinned' : ''}" data-action="pin" title="${isNotePinned ? 'Unpin Note' : 'Pin Note'}">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="${isNotePinned ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2.5">
              <line x1="12" y1="17" x2="12" y2="22"></line>
              <path d="M5 17h14v-1.76a2 2 0 0 0-.44-1.24l-2.78-3.55A2 2 0 0 1 15 9.21V5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v4.21a2 2 0 0 1-.78 1.24L5.44 14a2 2 0 0 0-.44 1.24V17z"></path>
            </svg>
          </button>
        `;

        previewCard.innerHTML = `
          <div class="preview-header">
            <div>
              ${statusHtml}
              ${tempHtml}
            </div>
            <div style="display: flex; align-items: center; gap: 6px;">
              ${pinIconHtml}
              <button class="preview-action-btn no-drag" data-action="rename" title="Rename Note">
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                </svg>
              </button>
            </div>
          </div>
          <div class="${noteAreaClass}"${noteAreaStyle ? ` style="${noteAreaStyle}"` : ''}>
            <div class="preview-title" style="font-size: 11px; font-weight:700; opacity:0.8;">${noteTitle}</div>
            <div class="preview-body">${textContent}</div>
          </div>
          <div class="preview-footer">
            <button class="preview-action-btn no-drag" data-action="toggle-window" title="${isOpen ? 'Close Note Window' : 'Float Note'}">
              ${isOpen ? `
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                  <line x1="9" y1="9" x2="15" y2="15"></line>
                  <line x1="15" y1="9" x2="9" y2="15"></line>
                </svg>
              ` : `
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                  <polyline points="9 11 12 14 22 4"></polyline>
                  <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
                </svg>
              `}
            </button>
            <button class="preview-action-btn no-drag" data-action="duplicate" title="Duplicate Note">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
              </svg>
            </button>
            <button class="preview-action-btn delete-btn no-drag" data-action="delete" title="Delete Note">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="3 6 5 6 21 6"></polyline>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                <line x1="10" y1="11" x2="10" y2="17"></line>
                <line x1="14" y1="11" x2="14" y2="17"></line>
              </svg>
            </button>
          </div>
        `;

        previewCard.querySelector('[data-action="pin"]')?.addEventListener('click', (e) => togglePinStickyNote(e, note.id));
        previewCard.querySelector('[data-action="rename"]')?.addEventListener('click', (e) => renameStickyNoteInline(e, note.id));
        previewCard.querySelector('[data-action="toggle-window"]')?.addEventListener('click', (e) => toggleStickyWindowState(e, note.id));
        previewCard.querySelector('[data-action="duplicate"]')?.addEventListener('click', (e) => duplicateStickyNote(e, note.id));
        previewCard.querySelector('[data-action="delete"]')?.addEventListener('click', (e) => deleteStickyNote(e, note.id));

        previewCard.addEventListener('click', (e) => {
          if (e.target.closest('.no-drag') || e.target.closest('input') || e.target.closest('button')) {
            return;
          }
          openStickyWindow(note.id);
        });

        container.appendChild(previewCard);
      };

      sortedPinned.forEach(note => renderNoteCard(note, pinnedListEl));
      sortedRecent.forEach(note => renderNoteCard(note, recentListEl));
    }

    // Load and render note listings
    function loadAllNotes(openPrevious = false) {
      const render = (jsonString) => {
        try {
          notes = JSON.parse(jsonString || '[]');
          renderNotesList();

          if (openPrevious) {
            notes.forEach(note => {
              if (note.isOpen) {
                openStickyWindow(note.id, false);
              }
            });
          }

        } catch (e) {
          console.error(e);
        }
      };

      if (invoke) {
        invoke('load_notes')
          .then(render)
          .catch(err => {
            console.error(err);
            render(localStorage.getItem('carrotnotes_notes'));
          });
      } else {
        render(localStorage.getItem('carrotnotes_notes'));
      }
    }

    // Toggle Pin/Unpin of a Sticky Note
    window.togglePinStickyNote = function(e, id) {
      if (e) e.stopPropagation();
      const note = notes.find(n => n.id === id);
      if (note) {
        note.pinned = !note.pinned;
        persistNotes();
        loadAllNotes(false);
      }
    };

    function escapeHtml(text) {
      return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function formatNotePreview(content) {
      if (window.CarrotMarkdown) {
        const preview = CarrotMarkdown.plainTextPreview(content);
        if (preview) return preview.length > 280 ? preview.slice(0, 280) + '…' : preview;
      }
      return content.length > 280 ? content.slice(0, 280) + '…' : content;
    }

    // Create New Sticky Note
    window.createNewNote = function() {
      const defaultColor = settings.defaultColor || 'theme-orange';
      const noteId = 'note_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
      
      // Smart note numbering logic
      let n = 1;
      while (notes.some(note => note.title.trim().toLowerCase() === `note ${n}`)) {
        n++;
      }
      const defaultTitle = `Note ${n}`;

      const newNote = {
        id: noteId,
        title: defaultTitle,
        content: '',
        theme: defaultColor,
        rotation: (Math.random() * 3 - 1.5).toFixed(2),
        pinned: false,
        alwaysOnTop: false,
        isOpen: true,
        isTemporary: true,
        fontFamily: settings.defaultFont.family,
        fontSize: settings.defaultFont.size,
        width: settings.defaultSize.width,
        height: settings.defaultSize.height
      };

      notes.push(newNote);
      persistNotes();
      
      openStickyWindow(noteId);
    };

    window.toggleStickyWindowState = function(e, id) {
      if (e) e.stopPropagation();
      const note = notes.find(n => n.id === id);
      if (note) {
        note.isOpen = !note.isOpen;
        persistNotes();
        if (note.isOpen) {
          openStickyWindow(id);
        } else {
          // Close using bulletproof Rust command
          if (invoke) {
            invoke('close_note_window', { id }).catch(console.error);
          } else if (window.__TAURI__) {
            const win = window.__TAURI__.window.WebviewWindow.getByLabel(`note_${id}`);
            if (win) win.close();
          }
        }
        loadAllNotes(false);
      }
    };

    function generateDuplicateTitle(sourceTitle) {
      const base = (sourceTitle || 'Untitled Note').replace(/\s*\(Copy(?:\s+\d+)?\)\s*$/i, '').trim() || 'Untitled Note';
      let candidate = `${base} (Copy)`;
      let n = 2;
      while (notes.some(note => note.title.trim().toLowerCase() === candidate.toLowerCase())) {
        candidate = `${base} (Copy ${n})`;
        n++;
      }
      return candidate;
    }

    window.duplicateStickyNote = function(e, id) {
      if (e) e.stopPropagation();
      const source = notes.find(n => n.id === id);
      if (!source) return;

      const noteId = 'note_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
      const duplicate = {
        id: noteId,
        title: generateDuplicateTitle(source.title),
        content: source.content || '',
        theme: source.theme || settings.defaultColor || 'theme-orange',
        rotation: source.rotation || 0,
        pinned: false,
        alwaysOnTop: false,
        isOpen: false,
        isTemporary: false,
        readOnly: source.readOnly || false,
        fontFamily: source.fontFamily || settings.defaultFont.family,
        fontSize: source.fontSize || settings.defaultFont.size,
        width: source.width || settings.defaultSize.width,
        height: source.height || settings.defaultSize.height
      };

      if (typeof source.x === 'number') duplicate.x = source.x + 24;
      if (typeof source.y === 'number') duplicate.y = source.y + 24;

      notes.push(duplicate);
      persistNotes();
      loadAllNotes(false);
    };

    window.deleteStickyNote = async function(e, id) {
      if (e) e.stopPropagation();
      if (await showCustomConfirm('Delete this sticky note permanently?', 'Delete Note')) {
        notes = notes.filter(n => n.id !== id);
        persistNotes();
        
        // Close using bulletproof Rust command
        if (invoke) {
          invoke('close_note_window', { id }).catch(console.error);
        } else if (window.__TAURI__) {
          const win = window.__TAURI__.window.WebviewWindow.getByLabel(`note_${id}`);
          if (win) win.close();
        }
        
        loadAllNotes(false);
      }
    };

    window.renameStickyNoteInline = function(e, id) {
      if (e) e.stopPropagation();
      const card = e.currentTarget.closest('.note-card-preview');
      const titleEl = card.querySelector('.preview-title');
      const oldTitle = titleEl.innerText;
      
      const input = document.createElement('input');
      input.type = 'text';
      input.value = oldTitle;
      input.className = 'inline-rename-input';
      
      titleEl.replaceWith(input);
      input.focus();
      input.select();
      
      const finishRename = () => {
        const newTitle = input.value.trim() || oldTitle;
        const note = notes.find(n => n.id === id);
        if (note) {
          note.title = newTitle;
          note.isTemporary = false;
          persistNotes();
          
          // Emit settings-changed event to trigger note page refresh
          if (window.__TAURI__) {
            window.__TAURI__.event.emit('notes-changed');
          }
        }
        loadAllNotes(false);
      };
      
      input.addEventListener('keydown', (evt) => {
        if (evt.key === 'Enter') {
          finishRename();
        } else if (evt.key === 'Escape') {
          loadAllNotes(false);
        }
      });
      
      input.addEventListener('blur', finishRename);
      input.addEventListener('click', (evt) => evt.stopPropagation());
    };

    window.openStickyWindow = function(id, focus = true) {
      const note = notes.find(n => n.id === id);
      if (note) {
        note.isOpen = true;
        persistNotes();
        loadAllNotes(false);

        if (invoke) {
          invoke('open_note_window', {
            id: note.id,
            x: note.x ?? null,
            y: note.y ?? null,
            width: note.width || settings.defaultSize.width,
            height: note.height || settings.defaultSize.height,
            alwaysOnTop: note.alwaysOnTop || false
          }).catch(console.error);
        }
      }
    };

    function persistNotes() {
      const notesJson = JSON.stringify(notes);
      localStorage.setItem('carrotnotes_notes', notesJson);

      // Perform local/cloud sync if in on_save mode
      triggerSyncIfOnSave(notesJson);

      if (invoke) {
        invoke('save_notes', { notesJson })
          .then(() => {
            if (window.__TAURI__) {
              window.__TAURI__.event.emit('notes-changed');
            }
          })
          .catch(console.error);
      }
    }

    function triggerSyncIfOnSave(notesJson) {
      if (settings.localSync.enabled && settings.localSync.mode === 'on_save') {
        if (invoke) {
          invoke('sync_to_local_directory', { dirPath: settings.localSync.dir, notesJson })
            .catch(console.error);
        }
      }
      if (settings.cloudSync.enabled && settings.cloudSync.mode === 'on_save') {
        if (invoke) {
          invoke('sync_notes_to_cloud', { 
            endpoint: settings.cloudSync.endpoint, 
            token: settings.cloudSync.token, 
            notesJson 
          }).catch(console.error);
        }
      }
    }

    function startSyncSchedulers() {
      clearInterval(localSyncTimer);
      clearInterval(cloudSyncTimer);
      
      if (settings.localSync.enabled && settings.localSync.mode === 'scheduled') {
        const intervalSec = parseInt(settings.localSync.interval, 10) || 60;
        localSyncTimer = setInterval(() => {
          syncLocalNow();
        }, intervalSec * 1000);
      }
      
      if (settings.cloudSync.enabled && settings.cloudSync.mode === 'scheduled') {
        const intervalSec = parseInt(settings.cloudSync.interval, 10) || 60;
        cloudSyncTimer = setInterval(() => {
          syncCloudNow();
        }, intervalSec * 1000);
      }
    }

    window.syncLocalNow = async function() {
      if (!settings.localSync.enabled) return;
      const statusEl = document.getElementById('local-sync-status');
      const dirPath = settings.localSync.dir;
      
      if (!dirPath) {
        statusEl.textContent = "Status: Error - Missing local folder path";
        statusEl.style.color = '#ff4d4d';
        return;
      }
      
      statusEl.textContent = "Status: Syncing...";
      statusEl.style.color = '';
      
      const notesJson = localStorage.getItem('carrotnotes_notes') || '[]';
      
      if (invoke) {
        invoke('sync_to_local_directory', { dirPath, notesJson })
          .then(() => {
             statusEl.textContent = `Status: Sync success - ${new Date().toLocaleTimeString()}`;
             statusEl.style.color = '#3cd69e';
          })
          .catch(err => {
             statusEl.textContent = `Status: Error - ${err}`;
             statusEl.style.color = '#ff4d4d';
          });
      } else {
        setTimeout(() => {
          statusEl.textContent = `Status: Mock Sync Success (Web Sandbox) - ${new Date().toLocaleTimeString()}`;
          statusEl.style.color = '#3cd69e';
        }, 1000);
      }
    };

    const restoreReasonLabels = {
      deleted_locally: 'Deleted in app — still in sync source',
      modified_locally: 'Changed in app — older copy in sync source',
      archived: 'Archived in sync deleted folder'
    };

    function getRestoreSyncSource() {
      return document.getElementById('restore-sync-source')?.value || 'local';
    }

    function setRestoreStatus(message, color = '') {
      const statusEl = document.getElementById('restore-status');
      if (!statusEl) return;
      statusEl.textContent = message;
      statusEl.style.color = color;
    }

    function renderRestoreItem(item) {
      const reason = restoreReasonLabels[item.reason] || item.reason;
      return `
        <div class="restore-item">
          <div class="restore-item-info">
            <div class="restore-item-title">${escapeHtml(item.title || 'Untitled Note')}</div>
            <div class="restore-item-meta">${escapeHtml(reason)}</div>
          </div>
          <button class="btn-restore no-drag" onclick="restoreNoteFromSync('${item.id}', '${item.source}')">Restore</button>
        </div>
      `;
    }

    function renderRestoreGroup(label, items, withSeparator) {
      if (!items.length) return '';
      return `
        <div class="restore-group">
          ${withSeparator ? '<div class="restore-group-separator"></div>' : ''}
          <div class="restore-group-label">${escapeHtml(label)}</div>
          <div class="restore-group-list">
            ${items.map(renderRestoreItem).join('')}
          </div>
        </div>
      `;
    }

    function renderRestorableNotes(items) {
      const listEl = document.getElementById('restore-list');
      if (!listEl) return;

      if (!items.length) {
        listEl.innerHTML = '<div class="restore-empty">No restorable notes found for the selected sync source.</div>';
        return;
      }

      const syncItems = items.filter(item => item.source !== 'deleted');
      const deletedItems = items.filter(item => item.source === 'deleted');

      listEl.innerHTML =
        renderRestoreGroup('Sync copy', syncItems, false) +
        renderRestoreGroup('Trash', deletedItems, syncItems.length > 0);
    }

    window.scanRestorableNotes = async function() {
      const listEl = document.getElementById('restore-list');
      const syncSource = getRestoreSyncSource();
      const notesJson = localStorage.getItem('carrotnotes_notes') || '[]';

      if (listEl) {
        listEl.innerHTML = '';
      }
      setRestoreStatus('Status: Scanning...');

      if (!invoke) {
        renderRestorableNotes([]);
        setRestoreStatus('Status: Restore is unavailable outside the desktop app');
        return;
      }

      try {
        let resultJson = '[]';

        if (syncSource === 'cloud') {
          const endpoint = settings.cloudSync?.endpoint?.trim();
          const token = settings.cloudSync?.token?.trim() || '';
          if (!endpoint) {
            setRestoreStatus('Status: Error - Missing cloud endpoint URL', '#ff4d4d');
            if (listEl) {
              listEl.innerHTML = '<div class="restore-empty">Configure a cloud sync endpoint above first.</div>';
            }
            return;
          }
          resultJson = await invoke('list_restorable_cloud_notes', {
            endpoint,
            token,
            currentNotesJson: notesJson
          });
        } else {
          const dirPath = settings.localSync?.dir?.trim();
          if (!dirPath) {
            setRestoreStatus('Status: Error - Missing local sync folder path', '#ff4d4d');
            if (listEl) {
              listEl.innerHTML = '<div class="restore-empty">Configure a local sync directory above first.</div>';
            }
            return;
          }
          resultJson = await invoke('list_restorable_sync_notes', { dirPath, currentNotesJson: notesJson });
        }

        const items = JSON.parse(resultJson || '[]');
        renderRestorableNotes(Array.isArray(items) ? items : []);
        const count = Array.isArray(items) ? items.length : 0;
        setRestoreStatus(
          count
            ? `Status: Found ${count} restorable note${count === 1 ? '' : 's'} - ${new Date().toLocaleTimeString()}`
            : `Status: No restorable notes found - ${new Date().toLocaleTimeString()}`,
          count ? '#3cd69e' : ''
        );
      } catch (err) {
        if (listEl) {
          listEl.innerHTML = `<div class="restore-empty">Scan failed: ${escapeHtml(String(err))}</div>`;
        }
        setRestoreStatus(`Status: Error - ${err}`, '#ff4d4d');
      }
    };

    window.restoreNoteFromSync = async function(noteId, source) {
      if (!invoke) return;

      const syncSource = getRestoreSyncSource();
      const confirmMsg = source === 'deleted'
        ? 'Restore this note from the sync deleted folder?'
        : 'Replace the local version with the copy from your sync source?';

      if (!await showCustomConfirm(confirmMsg, 'Restore Note')) return;

      setRestoreStatus('Status: Restoring...');

      try {
        let noteJson;

        if (syncSource === 'cloud') {
          const endpoint = settings.cloudSync?.endpoint?.trim();
          const token = settings.cloudSync?.token?.trim() || '';
          if (!endpoint) {
            throw new Error('Missing cloud endpoint URL');
          }
          noteJson = await invoke('restore_note_from_cloud', { endpoint, token, noteId });
        } else {
          const dirPath = settings.localSync?.dir?.trim();
          if (!dirPath) {
            throw new Error('Missing local sync folder path');
          }
          noteJson = await invoke('restore_note_from_sync', { dirPath, noteId, source });
        }

        const restored = JSON.parse(noteJson);
        const idx = notes.findIndex(n => n.id === noteId);

        if (idx >= 0) {
          const wasOpen = notes[idx].isOpen;
          notes[idx] = { ...restored, isOpen: wasOpen };
        } else {
          restored.isOpen = false;
          notes.push(restored);
        }

        persistNotes();
        loadAllNotes(false);
        await scanRestorableNotes();

        if (window.__TAURI__) {
          window.__TAURI__.event.emit('notes-changed');
        }

        setRestoreStatus(`Status: Restored "${restored.title || 'Untitled Note'}" - ${new Date().toLocaleTimeString()}`, '#3cd69e');
      } catch (err) {
        setRestoreStatus(`Status: Error - ${err}`, '#ff4d4d');
        await showCustomAlert(String(err), 'Restore Failed');
      }
    };

    window.syncCloudNow = async function() {
      if (!settings.cloudSync.enabled) return;
      const statusEl = document.getElementById('cloud-sync-status');
      const endpoint = settings.cloudSync.endpoint;
      const token = settings.cloudSync.token;
      
      if (!endpoint) {
        statusEl.textContent = "Status: Error - Missing URL endpoint";
        statusEl.style.color = '#ff4d4d';
        return;
      }
      
      statusEl.textContent = "Status: Syncing...";
      statusEl.style.color = '';
      
      const notesJson = localStorage.getItem('carrotnotes_notes') || '[]';
      
      if (invoke) {
        invoke('sync_notes_to_cloud', { endpoint, token, notesJson })
          .then(() => {
            statusEl.textContent = `Status: Sync success - ${new Date().toLocaleTimeString()}`;
            statusEl.style.color = '#3cd69e';
          })
          .catch(err => {
            statusEl.textContent = `Status: Error - ${err}`;
            statusEl.style.color = '#ff4d4d';
          });
      } else {
        setTimeout(() => {
          statusEl.textContent = `Status: Mock Sync Success (Web Sandbox) - ${new Date().toLocaleTimeString()}`;
          statusEl.style.color = '#3cd69e';
        }, 1000);
      }
    };

    // Custom alert/confirm Dialogs Implementation
    function resetCustomDialogInput() {
      const inputWrap = document.getElementById('custom-dialog-input-wrap');
      const input = document.getElementById('custom-dialog-input');
      const okBtn = document.getElementById('custom-dialog-ok');
      if (inputWrap) inputWrap.classList.remove('show');
      if (input) {
        input.value = '';
        input.oninput = null;
        input.onkeydown = null;
      }
      if (okBtn) {
        okBtn.className = 'btn-dialog-primary';
        okBtn.textContent = 'OK';
        okBtn.disabled = false;
      }
    }

    window.showCustomAlert = function(message, title = "Alert") {
      return new Promise((resolve) => {
        const overlay = document.getElementById('custom-dialog-overlay');
        const titleEl = document.getElementById('custom-dialog-title');
        const msgEl = document.getElementById('custom-dialog-message');
        const okBtn = document.getElementById('custom-dialog-ok');
        const cancelBtn = document.getElementById('custom-dialog-cancel');
        
        resetCustomDialogInput();
        titleEl.innerText = title;
        msgEl.innerText = message;
        cancelBtn.style.display = 'none';
        overlay.style.display = 'flex';
        
        const onOk = () => {
          okBtn.removeEventListener('click', onOk);
          overlay.style.display = 'none';
          resetCustomDialogInput();
          resolve();
        };
        
        okBtn.addEventListener('click', onOk);
      });
    };

    window.showCustomConfirm = function(message, title = "Confirm") {
      return new Promise((resolve) => {
        const overlay = document.getElementById('custom-dialog-overlay');
        const titleEl = document.getElementById('custom-dialog-title');
        const msgEl = document.getElementById('custom-dialog-message');
        const okBtn = document.getElementById('custom-dialog-ok');
        const cancelBtn = document.getElementById('custom-dialog-cancel');
        
        resetCustomDialogInput();
        titleEl.innerText = title;
        msgEl.innerText = message;
        cancelBtn.style.display = 'inline-block';
        overlay.style.display = 'flex';
        
        const onOk = () => {
          okBtn.removeEventListener('click', onOk);
          cancelBtn.removeEventListener('click', onCancel);
          overlay.style.display = 'none';
          resetCustomDialogInput();
          resolve(true);
        };
        
        const onCancel = () => {
          okBtn.removeEventListener('click', onOk);
          cancelBtn.removeEventListener('click', onCancel);
          overlay.style.display = 'none';
          resetCustomDialogInput();
          resolve(false);
        };
        
        okBtn.addEventListener('click', onOk);
        cancelBtn.addEventListener('click', onCancel);
      });
    };

    window.showTypedConfirm = function(message, title, requiredWord) {
      return new Promise((resolve) => {
        const overlay = document.getElementById('custom-dialog-overlay');
        const titleEl = document.getElementById('custom-dialog-title');
        const msgEl = document.getElementById('custom-dialog-message');
        const okBtn = document.getElementById('custom-dialog-ok');
        const cancelBtn = document.getElementById('custom-dialog-cancel');
        const inputWrap = document.getElementById('custom-dialog-input-wrap');
        const inputLabel = document.getElementById('custom-dialog-input-label');
        const input = document.getElementById('custom-dialog-input');

        resetCustomDialogInput();
        titleEl.innerText = title;
        msgEl.innerText = message;
        cancelBtn.style.display = 'inline-block';
        inputWrap.classList.add('show');
        inputLabel.textContent = `Type "${requiredWord}" to confirm`;
        input.value = '';
        okBtn.textContent = 'Confirm';
        okBtn.className = 'btn-dialog-danger';
        okBtn.disabled = true;
        overlay.style.display = 'flex';

        const cleanup = () => {
          okBtn.removeEventListener('click', onOk);
          cancelBtn.removeEventListener('click', onCancel);
          input.removeEventListener('input', checkInput);
          input.removeEventListener('keydown', onKeydown);
          overlay.style.display = 'none';
          resetCustomDialogInput();
        };

        const checkInput = () => {
          okBtn.disabled = input.value.trim() !== requiredWord;
        };

        const onKeydown = (e) => {
          if (e.key === 'Enter' && !okBtn.disabled) {
            e.preventDefault();
            onOk();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            onCancel();
          }
        };

        const onOk = () => {
          if (input.value.trim() !== requiredWord) return;
          cleanup();
          resolve(true);
        };

        const onCancel = () => {
          cleanup();
          resolve(false);
        };

        input.addEventListener('input', checkInput);
        input.addEventListener('keydown', onKeydown);
        okBtn.addEventListener('click', onOk);
        cancelBtn.addEventListener('click', onCancel);
        setTimeout(() => input.focus(), 0);
      });
    };

    function setDangerZoneStatus(message, color = '') {
      const statusEl = document.getElementById('danger-zone-status');
      if (!statusEl) return;
      statusEl.textContent = message;
      statusEl.style.color = color;
    }

    window.runSyncDangerAction = async function(source, action) {
      const isTrash = action === 'trash';
      const sourceLabel = source === 'local' ? 'local folder sync' : 'cloud server sync';
      const actionTitle = isTrash ? 'Clean Trash' : 'Remove Everything';
      const confirmWord = isTrash ? 'clean' : 'delete';

      const firstMessage = isTrash
        ? `This will permanently delete all archived notes in the ${sourceLabel} deleted folder. This cannot be undone.`
        : `This will permanently delete all synced notes from the ${sourceLabel} source, including backups and deleted archives. This cannot be undone.`;

      if (!await showCustomConfirm(firstMessage, actionTitle)) return;

      const typedMessage = isTrash
        ? `You are about to clean the trash for ${sourceLabel}. Type "${confirmWord}" below to proceed.`
        : `You are about to remove everything synced for ${sourceLabel}. Type "${confirmWord}" below to proceed.`;

      if (!await showTypedConfirm(typedMessage, 'Final Confirmation', confirmWord)) return;

      if (!invoke) {
        await showCustomAlert('This action is only available in the desktop app.', 'Unavailable');
        return;
      }

      setDangerZoneStatus('Status: Working...');

      try {
        let resultMessage = 'Action completed';

        if (source === 'local') {
          const dirPath = settings.localSync?.dir?.trim();
          if (!dirPath) throw new Error('Missing local sync folder path');

          if (isTrash) {
            resultMessage = await invoke('clean_local_sync_trash', { dirPath });
          } else {
            resultMessage = await invoke('remove_all_local_sync', { dirPath });
          }
        } else {
          const endpoint = settings.cloudSync?.endpoint?.trim();
          const token = settings.cloudSync?.token?.trim() || '';
          if (!endpoint) throw new Error('Missing cloud endpoint URL');

          if (isTrash) {
            resultMessage = await invoke('clean_cloud_sync_trash', { endpoint, token });
          } else {
            resultMessage = await invoke('remove_all_cloud_sync', { endpoint, token });
          }
        }

        setDangerZoneStatus(`Status: ${resultMessage} - ${new Date().toLocaleTimeString()}`, '#3cd69e');

        const restoreList = document.getElementById('restore-list');
        if (restoreList && restoreList.innerHTML.trim()) {
          await scanRestorableNotes();
        }
      } catch (err) {
        setDangerZoneStatus(`Status: Error - ${err}`, '#ff4d4d');
        await showCustomAlert(String(err), 'Action Failed');
      }
    };

    // Custom Number Input Spinner functions
    window.stepUp = function(id) {
      const input = document.getElementById(id);
      if (input && !input.disabled) {
        input.stepUp();
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
    };
    
    window.stepDown = function(id) {
      const input = document.getElementById(id);
      if (input && !input.disabled) {
        input.stepDown();
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
    };

    function initCustomSelects() {
      const selects = document.querySelectorAll('.form-group select');
      selects.forEach(select => {
        let container = select.nextElementSibling;
        if (!container || !container.classList.contains('custom-select-container')) {
          container = document.createElement('div');
          container.className = 'custom-select-container';
          select.parentNode.insertBefore(container, select.nextSibling);
        }
        
        container.innerHTML = '';
        
        const trigger = document.createElement('div');
        trigger.className = 'custom-select-trigger';
        
        const selectedOpt = select.options[select.selectedIndex];
        trigger.textContent = selectedOpt ? selectedOpt.textContent : '';
        
        const optionsList = document.createElement('div');
        optionsList.className = 'custom-select-options';
        
        Array.from(select.options).forEach(opt => {
          const customOpt = document.createElement('div');
          customOpt.className = 'custom-select-option';
          if (opt.value === select.value) {
            customOpt.classList.add('selected');
          }
          customOpt.textContent = opt.textContent;
          customOpt.setAttribute('data-value', opt.value);
          
          customOpt.addEventListener('click', (e) => {
            e.stopPropagation();
            if (select.disabled) return;
            select.value = opt.value;
            select.dispatchEvent(new Event('change', { bubbles: true }));
            optionsList.classList.remove('show');
            container.classList.remove('active');
          });
          
          optionsList.appendChild(customOpt);
        });
        
        trigger.addEventListener('click', (e) => {
          e.stopPropagation();
          if (select.disabled) return;
          
          const isShow = optionsList.classList.contains('show');
          
          document.querySelectorAll('.custom-select-options').forEach(el => {
            if (el !== optionsList) el.classList.remove('show');
          });
          document.querySelectorAll('.custom-select-container').forEach(el => {
            if (el !== container) el.classList.remove('active');
          });
          
          if (!isShow) {
            optionsList.classList.add('show');
            container.classList.add('active');
          } else {
            optionsList.classList.remove('show');
            container.classList.remove('active');
          }
        });
        
        container.appendChild(trigger);
        container.appendChild(optionsList);
        
        if (select.disabled) {
          container.classList.add('disabled');
        } else {
          container.classList.remove('disabled');
        }
      });
    }
    
    document.addEventListener('click', () => {
      document.querySelectorAll('.custom-select-options.show').forEach(el => el.classList.remove('show'));
      document.querySelectorAll('.custom-select-container.active').forEach(el => el.classList.remove('active'));
    });
    
    window.initCustomSelects = initCustomSelects;

    // About tab & Auto-Updater helpers
    let latestUpdateInfo = null;

    window.openExternalLink = function(url) {
      if (!url) return;
      if (invoke) {
        invoke('open_external_url', { url }).catch((err) => {
          console.error('Failed to open external URL:', err);
        });
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    };

    window.copyAboutDataDir = async function() {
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
    };

    function showUpdateUI(info) {
      latestUpdateInfo = info;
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
      tracks.forEach(t => { if (t) t.style.display = visible ? 'block' : 'none'; });
      fills.forEach(f => {
        if (!f) return;
        f.classList.toggle('indeterminate', !!indeterminate);
        if (!indeterminate && typeof percent === 'number') {
          f.style.width = `${Math.max(0, Math.min(100, percent))}%`;
        }
      });
    }

    function applyUpdateProgressPayload(payload) {
      if (!payload) return;
      const msgEl = document.getElementById('update-banner-msg');
      const statusEl = document.getElementById('about-update-status');
      const bannerBtn = document.getElementById('update-banner-install');
      const aboutBtn = document.getElementById('about-check-update-btn');
      const versionLabel = latestUpdateInfo?.latestVersion ? `v${latestUpdateInfo.latestVersion}` : 'update';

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
        if (msgEl && latestUpdateInfo?.latestVersion) {
          msgEl.textContent = `Update v${latestUpdateInfo.latestVersion} available`;
        }
        if (statusEl && payload.message) statusEl.textContent = payload.message;
      }
    }

    async function runUpdateInstall() {
      if (!invoke || !latestUpdateInfo || !latestUpdateInfo.updateAvailable) return;
      const bannerBtn = document.getElementById('update-banner-install');
      const dismissBtn = document.getElementById('update-banner-dismiss');
      const aboutBtn = document.getElementById('about-check-update-btn');
      const statusEl = document.getElementById('about-update-status');
      const msgEl = document.getElementById('update-banner-msg');

      if (bannerBtn) { bannerBtn.disabled = true; bannerBtn.textContent = 'Starting...'; }
      if (dismissBtn) dismissBtn.style.display = 'none';
      if (aboutBtn) { aboutBtn.disabled = true; aboutBtn.textContent = 'Starting...'; }
      if (statusEl) statusEl.textContent = 'Connecting to GitHub...';
      if (msgEl) msgEl.textContent = `Downloading v${latestUpdateInfo.latestVersion}...`;
      setUpdateProgressBars(true, 0, true);

      try {
        const result = await invoke('install_update', {
          downloadUrl: latestUpdateInfo.downloadUrl,
          assetName: latestUpdateInfo.assetName || '',
          installMode: latestUpdateInfo.installMode || 'browser',
        });
        if (statusEl) statusEl.textContent = result;
        setUpdateProgressBars(false, 0, false);
      } catch (e) {
        console.error('Update install failed:', e);
        setUpdateProgressBars(false, 0, false);
        if (statusEl) statusEl.textContent = String(e);
        if (msgEl && latestUpdateInfo?.latestVersion) {
          msgEl.textContent = `Update v${latestUpdateInfo.latestVersion} available`;
        }
      } finally {
        if (dismissBtn) dismissBtn.style.display = '';
        if (bannerBtn) { bannerBtn.disabled = false; bannerBtn.textContent = 'Update Now'; }
        if (aboutBtn) {
          aboutBtn.disabled = false;
          aboutBtn.textContent = latestUpdateInfo?.updateAvailable
            ? `Install v${latestUpdateInfo.latestVersion}`
            : 'Check for Updates';
        }
      }
    }

    async function checkForUpdatesUI(manual = false) {
      if (!invoke) return;
      const aboutBtn = document.getElementById('about-check-update-btn');
      const statusEl = document.getElementById('about-update-status');

      if (manual && latestUpdateInfo && latestUpdateInfo.updateAvailable) {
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
          if (!latestUpdateInfo || !latestUpdateInfo.updateAvailable) {
            aboutBtn.textContent = 'Check for Updates';
          }
        }
      }
    }

    async function initAboutTab() {
      if (navigator.platform && /mac/i.test(navigator.platform)) {
        document.querySelectorAll('#tab-about .mod-key').forEach(el => {
          el.textContent = '⌘';
        });
      }

      document.querySelectorAll('#tab-about [data-url]').forEach(el => {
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
        }
      } catch (e) {
        console.error('Failed to load app info:', e);
      }

      // Silent background update check 3s after launch (only notifies if newer release exists)
      setTimeout(() => { checkForUpdatesUI(false); }, 3000);
    }

    function initNotesSearch() {
      const input = document.getElementById('notes-search-input');
      const clearBtn = document.getElementById('notes-search-clear');
      const emptyClearBtn = document.getElementById('search-empty-clear-btn');
      if (!input) return;

      if (navigator.platform && /mac/i.test(navigator.platform)) {
        input.placeholder = 'Search notes… (⌘F)';
      }

      const clearSearch = () => {
        currentSearchQuery = '';
        input.value = '';
        if (clearBtn) clearBtn.style.display = 'none';
        renderNotesList();
        input.focus();
      };

      input.addEventListener('input', () => {
        currentSearchQuery = input.value;
        if (clearBtn) clearBtn.style.display = currentSearchQuery.length > 0 ? 'inline-flex' : 'none';
        renderNotesList();
      });

      input.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && currentSearchQuery) {
          e.preventDefault();
          clearSearch();
        }
      });

      clearBtn?.addEventListener('click', clearSearch);
      emptyClearBtn?.addEventListener('click', clearSearch);

      document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'f') {
          e.preventDefault();
          const notesTabBtn = document.querySelector('.tab-btn[onclick="switchTab(\'tab-notes\')"]');
          if (notesTabBtn && !document.getElementById('tab-notes')?.classList.contains('active')) {
            notesTabBtn.click();
          }
          input.focus();
          input.select();
        }
      });
    }

    function mapKeyboardEventToShortcutKey(e) {
      const code = e.code || '';
      if (/^Key[A-Z]$/.test(code)) return code.slice(3);
      if (/^Digit[0-9]$/.test(code)) return code.slice(5);
      if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) return code;
      const directMap = {
        Space: 'Space',
        Enter: 'Enter',
        Tab: 'Tab',
        Backspace: 'Backspace',
        Delete: 'Delete',
        Insert: 'Insert',
        Home: 'Home',
        End: 'End',
        PageUp: 'PageUp',
        PageDown: 'PageDown',
        ArrowUp: 'ArrowUp',
        ArrowDown: 'ArrowDown',
        ArrowLeft: 'ArrowLeft',
        ArrowRight: 'ArrowRight',
        Minus: 'Minus',
        Equal: 'Equal',
        BracketLeft: 'BracketLeft',
        BracketRight: 'BracketRight',
        Backslash: 'Backslash',
        Semicolon: 'Semicolon',
        Quote: 'Quote',
        Backquote: 'Backquote',
        Comma: 'Comma',
        Period: 'Period',
        Slash: 'Slash',
      };
      return directMap[code] || null;
    }

    const SHORTCUT_MOD_ORDER = ['Ctrl', 'Alt', 'Shift', 'Super'];

    function parseShortcutParts(combo) {
      const parts = String(combo || 'Alt+Shift+N').split('+').map(p => p.trim()).filter(Boolean);
      const mods = new Set();
      let key = 'N';
      parts.forEach(p => {
        if (p === 'Control' || p === 'Ctrl') mods.add('Ctrl');
        else if (p === 'Alt') mods.add('Alt');
        else if (p === 'Shift') mods.add('Shift');
        else if (p === 'Super' || p === 'Meta' || p === 'Cmd' || p === 'Command') mods.add('Super');
        else key = p;
      });
      return { mods, key };
    }

    function formatShortcutCombo(modsSet, key) {
      const ordered = SHORTCUT_MOD_ORDER.filter(m => modsSet.has(m));
      return [...ordered, key].join('+');
    }

    function syncShortcutModPills(combo) {
      const { mods } = parseShortcutParts(combo);
      document.querySelectorAll('#shortcut-mod-pills .shortcut-mod-pill').forEach(pill => {
        pill.classList.toggle('active', mods.has(pill.dataset.mod));
      });
    }

    function initGlobalShortcutRecorder() {
      const recorder = document.getElementById('global-shortcut-recorder');
      const resetBtn = document.getElementById('global-shortcut-reset');
      const statusEl = document.getElementById('global-shortcut-status');
      const modPills = document.querySelectorAll('#shortcut-mod-pills .shortcut-mod-pill');
      if (!recorder) return;

      let isRecording = false;
      let superHeld = false;

      const applyCombo = (combo) => {
        recorder.dataset.shortcut = combo;
        recorder.textContent = combo;
        syncShortcutModPills(combo);
        updateGlobalShortcutSetting();
      };

      const stopRecording = (restoreLabel = true) => {
        isRecording = false;
        superHeld = false;
        recorder.classList.remove('recording');
        if (restoreLabel) {
          recorder.textContent = recorder.dataset.shortcut || 'Alt+Shift+N';
        }
      };

      syncShortcutModPills(recorder.dataset.shortcut || 'Alt+Shift+N');

      modPills.forEach(pill => {
        pill.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const mod = pill.dataset.mod;
          const current = parseShortcutParts(recorder.dataset.shortcut || 'Alt+Shift+N');
          if (current.mods.has(mod)) {
            if (current.mods.size <= 1) {
              if (statusEl) {
                statusEl.textContent = 'At least one modifier is required';
                statusEl.className = 'global-shortcut-status error';
              }
              return;
            }
            current.mods.delete(mod);
          } else {
            current.mods.add(mod);
          }
          const combo = formatShortcutCombo(current.mods, current.key);
          if (isRecording) {
            recorder.dataset.shortcut = combo;
            syncShortcutModPills(combo);
            recorder.textContent = `${SHORTCUT_MOD_ORDER.filter(m => current.mods.has(m)).join('+')}+…`;
          } else {
            applyCombo(combo);
          }
        });
      });

      recorder.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (isRecording) {
          stopRecording(true);
          return;
        }
        isRecording = true;
        recorder.classList.add('recording');
        recorder.textContent = 'Press shortcut…';
        if (statusEl) {
          statusEl.textContent = 'Press keys (or toggle Super pill + press a key; Esc cancels)';
          statusEl.className = 'global-shortcut-status';
        }
      });

      document.addEventListener('keyup', (e) => {
        if (e.code === 'MetaLeft' || e.code === 'MetaRight' || e.key === 'Meta' || e.key === 'Super' || e.key === 'OS') {
          superHeld = false;
        }
      }, true);

      document.addEventListener('keydown', (e) => {
        if (!isRecording) return;
        e.preventDefault();
        e.stopPropagation();

        if (e.key === 'Escape') {
          stopRecording(true);
          if (statusEl) statusEl.textContent = '';
          return;
        }

        if (e.code === 'MetaLeft' || e.code === 'MetaRight' || e.key === 'Meta' || e.key === 'Super' || e.key === 'OS') {
          superHeld = true;
          return;
        }

        // Ignore standalone modifier key presses
        if (['Control', 'Alt', 'Shift'].includes(e.key)) {
          return;
        }

        const keyName = mapKeyboardEventToShortcutKey(e);
        if (!keyName) {
          if (statusEl) {
            statusEl.textContent = `Unsupported key: ${e.code || e.key}`;
            statusEl.className = 'global-shortcut-status error';
          }
          return;
        }

        const mods = new Set();
        if (e.ctrlKey || (e.getModifierState && e.getModifierState('Control'))) mods.add('Ctrl');
        if (e.altKey || (e.getModifierState && e.getModifierState('Alt'))) mods.add('Alt');
        if (e.shiftKey || (e.getModifierState && e.getModifierState('Shift'))) mods.add('Shift');
        if (
          superHeld
          || e.metaKey
          || (e.getModifierState && (e.getModifierState('Meta') || e.getModifierState('Super') || e.getModifierState('OS')))
        ) {
          mods.add('Super');
        }

        // If user pressed a bare key while modifier pills are toggled (e.g. Super pill active), use the pill modifiers
        if (mods.size === 0) {
          modPills.forEach(pill => {
            if (pill.classList.contains('active')) mods.add(pill.dataset.mod);
          });
        }

        if (mods.size === 0) {
          if (statusEl) {
            statusEl.textContent = 'Include at least one modifier (Ctrl, Alt, Shift, or Super)';
            statusEl.className = 'global-shortcut-status error';
          }
          return;
        }

        const combo = formatShortcutCombo(mods, keyName);
        stopRecording(false);
        applyCombo(combo);
      }, true);

      document.addEventListener('click', (e) => {
        if (isRecording && e.target !== recorder && !e.target.closest('#shortcut-mod-pills')) {
          stopRecording(true);
        }
      });

      resetBtn?.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        stopRecording(false);
        applyCombo('Alt+Shift+N');
      });
    }

    document.addEventListener('DOMContentLoaded', () => {
      initNotesSearch();
      initGlobalShortcutRecorder();
      initAboutTab();
    });
