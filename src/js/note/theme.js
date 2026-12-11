import { parseHexRgb, relativeLuminance, mixRgb } from '../shared/color-utils.js';
import { state, persistNotes, markUnsavedChanges } from './state.js';

export function closeAllDropdowns() {
  document.querySelectorAll('.dropdown-menu').forEach((el) => el.classList.remove('show'));
}

export function fontFamilyCSSValue(font) {
  if (font === 'Caveat') return 'var(--font-hand)';
  if (font === 'Inter') return 'var(--font-ui)';
  if (font === 'Roboto') return "'Roboto', sans-serif";
  if (font === 'Courier Prime') return "'Courier Prime', monospace";
  return `'${font}', sans-serif`;
}

export function applyEditorTypography() {
  const editorHostEl = document.getElementById('editor-host');
  if (!editorHostEl || !state.noteData) return;
  editorHostEl.style.fontFamily = fontFamilyCSSValue(state.noteData.fontFamily || state.settings.defaultFont.family);
  editorHostEl.style.fontSize = state.noteData.fontSize || state.settings.defaultFont.size;
}

export function buildColorDropdownMenu() {
  const menu = document.getElementById('color-dropdown-menu');
  if (!menu) return;
  menu.innerHTML = '';

  const activeColors = state.settings.colors.filter((c) => c.enabled);
  if (activeColors.length === 0) {
    activeColors.push({ id: 'theme-orange', name: 'Carrot Orange', bg: '#FFF2E6', text: '#5C2D00', dot: '#FF9E42', isBuiltIn: true });
  }

  activeColors.forEach((color) => {
    const item = document.createElement('div');
    item.className = 'color-option-row';

    const dot = document.createElement('span');
    dot.className = 'color-option-dot';
    dot.style.backgroundColor = color.isBuiltIn ? color.dot : color.bg;

    const label = document.createElement('span');
    label.innerText = color.name;

    item.appendChild(dot);
    item.appendChild(label);

    item.addEventListener('click', () => {
      applyColor(color);
      closeAllDropdowns();
    });

    menu.appendChild(item);
  });
}

export function buildFontDropdownMenu() {
  const fontMenu = document.getElementById('font-dropdown-menu');
  if (!fontMenu) return;
  fontMenu.innerHTML = '';

  const titleFamily = document.createElement('div');
  titleFamily.className = 'menu-title';
  titleFamily.innerText = 'Font Family';
  fontMenu.appendChild(titleFamily);

  const builtInFonts = [
    { name: 'Handwriting', font: 'Caveat', style: "font-family: 'Caveat', cursive;" },
    { name: 'Inter (UI)', font: 'Inter', style: "font-family: 'Inter', sans-serif;" },
    { name: 'Roboto', font: 'Roboto', style: "font-family: 'Roboto', sans-serif;" },
    { name: 'Monospace', font: 'Courier Prime', style: "font-family: 'Courier Prime', monospace;" },
  ];

  builtInFonts.forEach((f) => {
    const div = document.createElement('div');
    div.className = 'font-option';
    div.setAttribute('data-font', f.font);
    div.setAttribute('style', f.style);
    div.innerText = f.name;
    div.addEventListener('click', (e) => {
      e.stopPropagation();
      applyFontFamily(f.font);
      closeAllDropdowns();
    });
    fontMenu.appendChild(div);
  });

  if (state.settings.customFonts && state.settings.customFonts.length > 0) {
    state.settings.customFonts.forEach((f) => {
      const div = document.createElement('div');
      div.className = 'font-option';
      div.setAttribute('data-font', f);
      div.setAttribute('style', `font-family: '${f}', sans-serif;`);
      div.innerText = f;
      div.addEventListener('click', (e) => {
        e.stopPropagation();
        applyFontFamily(f);
        closeAllDropdowns();
      });
      fontMenu.appendChild(div);
    });
  }

  const separator = document.createElement('div');
  separator.className = 'menu-separator';
  fontMenu.appendChild(separator);

  const titleSize = document.createElement('div');
  titleSize.className = 'menu-title';
  titleSize.innerText = 'Font Size';
  fontMenu.appendChild(titleSize);

  const sizesDiv = document.createElement('div');
  sizesDiv.className = 'font-sizes';

  const builtInSizes = ['14px', '16px', '18px', '20px', '22px', '24px', '28px'];
  const allSizes = [...builtInSizes];
  if (state.settings.customFontSizes && state.settings.customFontSizes.length > 0) {
    state.settings.customFontSizes.forEach((s) => {
      let normalized = s.trim();
      if (!normalized.endsWith('px')) {
        normalized += 'px';
      }
      if (!allSizes.includes(normalized)) {
        allSizes.push(normalized);
      }
    });
    allSizes.sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
  }

  allSizes.forEach((sz) => {
    const span = document.createElement('span');
    span.className = 'size-btn';
    span.setAttribute('data-size', sz);
    span.innerText = parseInt(sz, 10);
    span.addEventListener('click', (e) => {
      e.stopPropagation();
      applyFontSize(sz);
      closeAllDropdowns();
    });
    sizesDiv.appendChild(span);
  });

  fontMenu.appendChild(sizesDiv);
}

export function applyColor(color) {
  const noteCardEl = document.getElementById('note-card');
  if (!noteCardEl) return;

  const colorId = typeof color === 'string' ? color : color.id;
  const colorObj = state.settings.colors.find((c) => c.id === colorId) || { id: colorId, isBuiltIn: true };

  const customVars = [
    '--note-bg', '--note-text', '--note-accent', '--note-accent-light',
    '--note-menu-bg', '--note-menu-border', '--note-hover',
    '--note-input-bg', '--note-input-border',
    '--note-highlight-bg', '--note-find-match-bg',
    '--note-find-active-bg', '--note-find-active-text',
  ];

  noteCardEl.className = '';

  const colorBtnDot = document.getElementById('color-btn-dot');
  if (colorObj.isBuiltIn) {
    noteCardEl.classList.add(colorObj.id);
    noteCardEl.style.backgroundColor = '';
    noteCardEl.style.color = '';
    customVars.forEach((v) => noteCardEl.style.setProperty(v, ''));

    if (colorBtnDot) {
      colorBtnDot.style.backgroundColor = colorObj.dot || '#FF9E42';
      colorBtnDot.style.border = '';
    }
  } else {
    noteCardEl.style.backgroundColor = colorObj.bg;
    noteCardEl.style.color = colorObj.text;

    const bgRgb = parseHexRgb(colorObj.bg) || { r: 255, g: 242, b: 230 };
    const txtRgb = parseHexRgb(colorObj.text) || { r: 40, g: 40, b: 40 };
    const isDarkBg = relativeLuminance(bgRgb) < 0.35;
    const isDarkTxt = relativeLuminance(txtRgb) < 0.45;
    if (isDarkBg) noteCardEl.classList.add('theme-dark-surface');

    const menuRgb = isDarkBg
      ? mixRgb(bgRgb, { r: 0, g: 0, b: 0 }, 0.14)
      : mixRgb(bgRgb, { r: 255, g: 255, b: 255 }, 0.35);

    noteCardEl.style.setProperty('--note-bg', colorObj.bg);
    noteCardEl.style.setProperty('--note-text', colorObj.text);
    noteCardEl.style.setProperty('--note-accent', colorObj.text);
    noteCardEl.style.setProperty('--note-accent-light', `rgba(${txtRgb.r}, ${txtRgb.g}, ${txtRgb.b}, 0.15)`);
    noteCardEl.style.setProperty('--note-menu-bg', `rgb(${menuRgb.r}, ${menuRgb.g}, ${menuRgb.b})`);
    noteCardEl.style.setProperty('--note-menu-border', `rgba(${txtRgb.r}, ${txtRgb.g}, ${txtRgb.b}, 0.16)`);
    noteCardEl.style.setProperty('--note-hover', `rgba(${txtRgb.r}, ${txtRgb.g}, ${txtRgb.b}, 0.09)`);
    noteCardEl.style.setProperty('--note-input-bg', isDarkBg ? 'rgba(0, 0, 0, 0.28)' : 'rgba(255, 255, 255, 0.72)');
    noteCardEl.style.setProperty('--note-input-border', `rgba(${txtRgb.r}, ${txtRgb.g}, ${txtRgb.b}, 0.2)`);
    noteCardEl.style.setProperty('--note-highlight-bg', `rgba(${txtRgb.r}, ${txtRgb.g}, ${txtRgb.b}, 0.2)`);
    noteCardEl.style.setProperty('--note-find-match-bg', `rgba(${txtRgb.r}, ${txtRgb.g}, ${txtRgb.b}, 0.28)`);
    noteCardEl.style.setProperty('--note-find-active-bg', colorObj.text);
    noteCardEl.style.setProperty('--note-find-active-text', isDarkTxt ? '#FFFFFF' : '#18181F');

    if (colorBtnDot) {
      colorBtnDot.style.backgroundColor = colorObj.bg;
      colorBtnDot.style.border = `1px solid rgba(${txtRgb.r}, ${txtRgb.g}, ${txtRgb.b}, 0.25)`;
    }
  }

  if (state.noteData) {
    state.noteData.theme = colorObj.id;
    if (state.settings.autosave) {
      persistNotes();
    } else {
      markUnsavedChanges();
    }
  }
}

export function applyFontFamily(font) {
  if (state.noteData) {
    state.noteData.fontFamily = font;
    applyEditorTypography();
  }

  document.querySelectorAll('.font-option').forEach((el) => {
    el.classList.toggle('active', el.getAttribute('data-font') === font);
  });

  if (state.noteData) {
    if (state.settings.autosave) {
      persistNotes();
    } else {
      markUnsavedChanges();
    }
  }
}

export function applyFontSize(size) {
  if (state.noteData) {
    state.noteData.fontSize = size;
    applyEditorTypography();
  }

  document.querySelectorAll('.size-btn').forEach((el) => {
    el.classList.toggle('active', el.getAttribute('data-size') === size);
  });

  if (state.noteData) {
    if (state.settings.autosave) {
      persistNotes();
    } else {
      markUnsavedChanges();
    }
  }
}
