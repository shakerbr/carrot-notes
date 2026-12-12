import { Editor, Extension, Node, wrappingInputRule } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Highlight from '@tiptap/extension-highlight';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Placeholder from '@tiptap/extension-placeholder';
import { Markdown } from '@tiptap/markdown';
import { BulletList } from '@tiptap/extension-bullet-list';
import { OrderedList } from '@tiptap/extension-ordered-list';

const BulletListNoInput = BulletList.extend({
  addInputRules() {
    return [];
  },
});

const OrderedListNoInput = OrderedList.extend({
  addInputRules() {
    return [];
  },
});

const CarrotInputRules = Extension.create({
  name: 'carrotInputRules',
  priority: 1010,
  addInputRules() {
    const { taskItem, bulletList, orderedList } = this.editor.schema.nodes;

    return [
      wrappingInputRule({
        find: /^\s*-\s*\[\s*([xX ])?\s*\]\s$/,
        type: taskItem,
        getAttributes: (match) => ({
          checked: (match[1] || '').trim().toLowerCase() === 'x',
        }),
      }),
      wrappingInputRule({
        find: /^\s*([-+*])\s$/,
        type: bulletList,
      }),
      wrappingInputRule({
        find: /^(\d+)\.\s$/,
        type: orderedList,
      }),
    ];
  },
});

const CarrotShortcuts = Extension.create({
  name: 'carrotShortcuts',
  priority: 1000,
  addKeyboardShortcuts() {
    const afterFormat = () => {
      window.__carrotUpdateFormatStates?.();
      return true;
    };

    const insertHardBreakAndScroll = () => {
      if (this.editor.commands.exitCode()) {
        return true;
      }
      const { state, view } = this.editor;
      const { selection, storedMarks, schema } = state;
      const hardBreakType = schema.nodes.hardBreak;
      if (!hardBreakType || selection.$from.parent.type.spec.isolating) {
        return false;
      }
      const splittableMarks = this.editor.extensionManager.splittableMarks || [];
      const marks =
        storedMarks ||
        (selection.$to.parentOffset ? selection.$from.marks() : null);

      const tr = state.tr.replaceSelectionWith(hardBreakType.create(), false);
      if (marks && marks.length) {
        const filteredMarks = marks.filter((m) => splittableMarks.includes(m.type.name));
        tr.ensureMarks(filteredMarks);
      }
      tr.scrollIntoView();
      view.dispatch(tr);

      // Force browser caret repaint so the blink cycle resets to solid-visible
      // immediately (matching native Enter across a new <p> block).
      try {
        const domSel = window.getSelection();
        if (domSel && domSel.rangeCount > 0) {
          const range = domSel.getRangeAt(0).cloneRange();
          domSel.removeAllRanges();
          domSel.addRange(range);
        }
      } catch (_) {}

      requestAnimationFrame(() => {
        try {
          const coords = view.coordsAtPos(view.state.selection.head);
          const scroller = view.dom;
          const rect = scroller.getBoundingClientRect();
          const pad = 16;
          if (coords.bottom > rect.bottom - pad) {
            scroller.scrollTop += coords.bottom - (rect.bottom - pad);
          } else if (coords.top < rect.top + pad) {
            scroller.scrollTop -= rect.top + pad - coords.top;
          }
        } catch (_) {}
      });
      return true;
    };

    return {
      'Shift-Enter': () => insertHardBreakAndScroll(),
      'Mod-Enter': () => insertHardBreakAndScroll(),
      'Mod-b': () => {
        this.editor.commands.toggleBold();
        return afterFormat();
      },
      'Mod-i': () => {
        this.editor.commands.toggleItalic();
        return afterFormat();
      },
      'Mod-u': () => {
        this.editor.commands.toggleUnderline();
        return afterFormat();
      },
      'Mod-Shift-x': () => {
        this.editor.commands.toggleStrike();
        return afterFormat();
      },
      'Mod-Shift-h': () => {
        this.editor.commands.toggleHighlight();
        return afterFormat();
      },
      'Mod-e': () => {
        this.editor.commands.toggleCode();
        return afterFormat();
      },
      'Mod-Alt-c': () => {
        this.editor.commands.toggleCodeBlock();
        return afterFormat();
      },
      'Mod-s': () => {
        if (typeof window.__carrotSave === 'function') {
          window.__carrotSave();
          return true;
        }
        return false;
      },
      'Mod-Shift-l': () => {
        window.__carrotApplyLineFormat?.('bullet');
        return true;
      },
      'Mod-Shift-o': () => {
        window.__carrotApplyLineFormat?.('number');
        return true;
      },
      'Mod-Shift-c': () => {
        window.__carrotApplyLineFormat?.('checklist');
        return true;
      },
      'Mod-Shift-i': () => {
        window.__carrotInsertImage?.();
        return true;
      },
    };
  },
});

const carrotSearchPluginKey = new PluginKey('carrotSearch');

const CarrotSearchHighlight = Extension.create({
  name: 'carrotSearchHighlight',
  addCommands() {
    return {
      setCarrotSearchMatches:
        (matches, activeIndex = -1) =>
        ({ tr, dispatch }) => {
          tr.setMeta(carrotSearchPluginKey, { matches, activeIndex });
          if (dispatch) dispatch(tr);
          return true;
        },
    };
  },
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: carrotSearchPluginKey,
        state: {
          init() {
            return DecorationSet.empty;
          },
          apply(tr, oldSet) {
            const meta = tr.getMeta(carrotSearchPluginKey);
            if (meta) {
              const { matches = [], activeIndex = -1 } = meta;
              if (!matches.length) return DecorationSet.empty;
              const decos = matches
                .filter((m) => m && typeof m.from === 'number' && typeof m.to === 'number' && m.to > m.from)
                .map((m, idx) =>
                  Decoration.inline(m.from, m.to, {
                    class: idx === activeIndex ? 'note-find-match note-find-match-active' : 'note-find-match',
                    style:
                      idx === activeIndex
                        ? 'background-color:var(--note-find-active-bg,var(--note-accent,#ff7a00));color:var(--note-find-active-text,#ffffff);border-radius:3px;padding:0 2px;'
                        : 'background-color:var(--note-find-match-bg,rgba(255,196,0,0.45));color:inherit;border-radius:3px;padding:0 1px;',
                  })
                );
              return DecorationSet.create(tr.doc, decos);
            }
            if (tr.docChanged) {
              return oldSet.map(tr.mapping, tr.doc);
            }
            return oldSet;
          },
        },
        props: {
          decorations(state) {
            return carrotSearchPluginKey.getState(state);
          },
        },
      }),
    ];
  },
});

const CarrotImage = Node.create({
  name: 'image',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  markdownTokenName: 'image',

  addAttributes() {
    return {
      src: { default: '' },
      alt: { default: '' },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'img[src]',
        getAttrs: (el) => ({
          src: el.getAttribute('data-carrot-src') || el.getAttribute('src') || '',
          alt: el.getAttribute('alt') || '',
        }),
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'img',
      {
        src: HTMLAttributes.src || '',
        'data-carrot-src': HTMLAttributes.src || '',
        alt: HTMLAttributes.alt || '',
        class: 'carrot-inline-img',
      },
    ];
  },

  renderMarkdown: (node) => {
    const src = node?.attrs?.src || '';
    const alt = (node?.attrs?.alt || '').replace(/[\[\]]/g, '');
    return `![${alt}](${src})`;
  },

  parseMarkdown: (token) => ({
    type: 'image',
    attrs: {
      src: token?.href || '',
      alt: token?.text || '',
    },
  }),

  addNodeView() {
    return ({ node, editor, getPos }) => {
      const wrap = document.createElement('figure');
      wrap.className = 'carrot-image-wrap';
      wrap.contentEditable = 'false';

      const img = document.createElement('img');
      img.className = 'carrot-inline-img';
      img.alt = node.attrs.alt || 'Image';
      img.draggable = false;

      const rawSrc = node.attrs.src || '';
      img.setAttribute('data-carrot-src', rawSrc);

      const applySrc = (srcVal) => {
        if (!srcVal) return;
        if (srcVal.startsWith('data:') || srcVal.startsWith('blob:')) {
          img.src = srcVal;
          return;
        }
        if (typeof window.__carrotResolveImage === 'function') {
          window.__carrotResolveImage(srcVal).then((resolved) => {
            if (resolved) img.src = resolved;
          });
        } else {
          img.src = srcVal;
        }
      };
      applySrc(rawSrc);

      img.title = 'Click to preview · Double-click to open full size';
      img.addEventListener('mousedown', (e) => {
        e.stopPropagation();
      });
      img.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (typeof window.__carrotPreviewImage === 'function') {
          window.__carrotPreviewImage(img.src, rawSrc, img.alt || rawSrc);
        } else {
          wrap.classList.toggle('is-expanded');
        }
      });
      img.addEventListener('dblclick', (e) => {
        e.preventDefault();
        e.stopPropagation();
        window.__carrotOpenImageExternal?.(rawSrc);
      });

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'carrot-image-remove';
      removeBtn.title = 'Remove image';
      removeBtn.setAttribute('aria-label', 'Remove image');
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!editor.isEditable) return;
        if (typeof getPos === 'function') {
          const pos = getPos();
          if (typeof pos === 'number') {
            const tr = editor.state.tr.delete(pos, pos + node.nodeSize);
            editor.view.dispatch(tr);
            window.__carrotOnImageRemoved?.(rawSrc);
          }
        }
      });

      wrap.appendChild(img);
      wrap.appendChild(removeBtn);

      return {
        dom: wrap,
        update(updatedNode) {
          if (updatedNode.type.name !== 'image') return false;
          const nextSrc = updatedNode.attrs.src || '';
          if (nextSrc !== img.getAttribute('data-carrot-src')) {
            img.setAttribute('data-carrot-src', nextSrc);
            applySrc(nextSrc);
          }
          img.alt = updatedNode.attrs.alt || 'Image';
          return true;
        },
      };
    };
  },
});

export {
  Editor,
  Extension,
  StarterKit,
  Underline,
  Highlight,
  TaskList,
  TaskItem,
  Placeholder,
  Markdown,
  CarrotImage,
  CarrotShortcuts,
  CarrotInputRules,
  CarrotSearchHighlight,
  BulletListNoInput,
  OrderedListNoInput,
};
