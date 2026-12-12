import { state, isReadOnly, isEditorFocused, syncEditorContent } from './state.js';

const activeFormats = {
  bold: false,
  italic: false,
  underline: false,
  strikeThrough: false,
  highlight: false,
  code: false,
  codeBlock: false,
};
let toastTimeout = null;

const formatIcons = {
  bold: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width: 10px; height: 10px;"><path d="M6 4h8a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z"></path><path d="M6 12h9a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z"></path></svg>',
  italic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width: 10px; height: 10px;"><line x1="19" y1="4" x2="10" y2="4"></line><line x1="14" y1="20" x2="5" y2="20"></line><line x1="15" y1="4" x2="9" y2="20"></line></svg>',
  underline: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width: 10px; height: 10px;"><path d="M6 3v7a6 6 0 0 0 12 0V3"></path><line x1="4" y1="21" x2="20" y2="21"></line></svg>',
  strikeThrough: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="width: 10px; height: 10px;"><path d="M16 4H9a3 3 0 0 0-2.83 4H19a3 3 0 0 1-2.83 4H7a4 4 0 0 0 4 4h7"></path><line x1="4" y1="12" x2="20" y2="12"></line></svg>',
  highlight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="width: 10px; height: 10px;"><path d="m9 11-6 6v3h9l3-3"></path><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"></path></svg>',
  code: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="width: 10px; height: 10px;"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>',
  codeBlock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="width: 10px; height: 10px;"><rect x="3" y="4" width="18" height="16" rx="2"></rect><polyline points="9 10 7 12 9 14"></polyline><polyline points="15 10 17 12 15 14"></polyline></svg>',
};

export function showFormatToast(message) {
  const toast = document.getElementById('format-toast');
  if (!toast) return;
  toast.innerText = message;
  toast.classList.add('show');

  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    toast.classList.remove('show');
  }, 1500);
}

export function formatDoc(cmd) {
  if (isReadOnly() || !state.noteEditor) return;

  if (cmd === 'insertImage') {
    window.__carrotInsertImage?.();
    return;
  }

  const lineFormats = {
    insertUnorderedList: 'bullet',
    insertOrderedList: 'number',
    insertChecklist: 'checklist',
  };

  if (lineFormats[cmd]) {
    if (window.CarrotLineFormat) {
      window.CarrotLineFormat.apply(state.noteEditor, lineFormats[cmd]);
    }
  } else {
    const chain = state.noteEditor.chain().focus();
    switch (cmd) {
      case 'bold':
        chain.toggleBold().run();
        break;
      case 'italic':
        chain.toggleItalic().run();
        break;
      case 'underline':
        chain.toggleUnderline().run();
        break;
      case 'strikeThrough':
        chain.toggleStrike().run();
        break;
      case 'highlight':
        chain.toggleHighlight().run();
        break;
      case 'code':
        chain.toggleCode().run();
        break;
      case 'codeBlock':
        chain.toggleCodeBlock().run();
        break;
      case 'removeFormat':
        chain.unsetAllMarks().run();
        break;
      default:
        return;
    }
  }

  syncEditorContent();
  updateFormatStates();
}

function getFormatActiveState() {
  if (!state.noteEditor || !state.noteEditor.isFocused || state.isWindowDragging) {
    return {
      bold: false,
      italic: false,
      underline: false,
      strikeThrough: false,
      highlight: false,
      code: false,
      codeBlock: false,
    };
  }
  return {
    bold: state.noteEditor.isActive('bold'),
    italic: state.noteEditor.isActive('italic'),
    underline: state.noteEditor.isActive('underline'),
    strikeThrough: state.noteEditor.isActive('strike'),
    highlight: state.noteEditor.isActive('highlight'),
    code: state.noteEditor.isActive('code'),
    codeBlock: state.noteEditor.isActive('codeBlock'),
  };
}

export function updateFormatStates() {
  const container = document.getElementById('active-formats-indicator');
  if (!container) return;

  if (isReadOnly()) {
    container.innerHTML = '';
    document.querySelectorAll('.format-option[data-cmd="bold"], .format-option[data-cmd="italic"], .format-option[data-cmd="underline"], .format-option[data-cmd="strikeThrough"], .format-option[data-cmd="highlight"], .format-option[data-cmd="code"], .format-option[data-cmd="codeBlock"]').forEach((el) => {
      el.classList.remove('active');
    });
    return;
  }

  const formats = [
    { name: 'bold', label: 'Bold' },
    { name: 'italic', label: 'Italic' },
    { name: 'underline', label: 'Underline' },
    { name: 'strikeThrough', label: 'Strikethrough' },
    { name: 'highlight', label: 'Highlight' },
    { name: 'code', label: 'Code' },
    { name: 'codeBlock', label: 'Code Block' },
  ];

  if (state.isWindowDragging || !isEditorFocused()) {
    container.innerHTML = '';
    formats.forEach((f) => {
      document.querySelector(`.format-option[data-cmd="${f.name}"]`)?.classList.remove('active');
    });
    return;
  }

  container.innerHTML = '';
  const active = getFormatActiveState();

  formats.forEach((f) => {
    const isActive = !!active[f.name];
    const formatOption = document.querySelector(`.format-option[data-cmd="${f.name}"]`);
    if (formatOption) {
      formatOption.classList.toggle('active', isActive);
    }

    if (isActive && !activeFormats[f.name]) {
      showFormatToast(`${f.label} Enabled`);
    }

    activeFormats[f.name] = isActive;

    if (isActive) {
      const pill = document.createElement('div');
      pill.className = 'format-pill';
      pill.title = `Disable ${f.label}`;
      pill.innerHTML = formatIcons[f.name];
      pill.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        e.preventDefault();
      });
      pill.addEventListener('click', (e) => {
        e.stopPropagation();
        formatDoc(f.name);
        updateFormatStates();
      });
      container.appendChild(pill);
    }
  });
}
