/**
 * Preview helpers — markdown is stored, rendered visually in the editor and dashboard.
 */
(function (global) {
  function preprocessMarkdown(md) {
    if (!md) return '';
    // Normalize TipTap hard-break backslashes (`\` at EOL) into two trailing spaces + newline
    // so marked renders them reliably as <br> alongside `breaks: true`.
    let out = String(md).replace(/\\\r?\n/g, '  \n');
    // Convert ==highlight== outside fenced code blocks / inline code spans
    const segments = out.split(/(```[\s\S]*?```|`[^`\n]+`)/g);
    out = segments
      .map((seg, idx) => {
        if (idx % 2 === 1) return seg;
        return seg.replace(/==([^=\n]+)==/g, '<mark class="note-highlight">$1</mark>');
      })
      .join('');
    return out;
  }

  function plainTextPreview(md) {
    if (!md || !md.trim()) return '';
    if (global.CarrotMarked && global.CarrotMarked.marked) {
      const html = global.CarrotMarked.marked.parse(preprocessMarkdown(md), {
        breaks: true,
        gfm: true,
      });
      const doc = new DOMParser().parseFromString(html, 'text/html');
      doc.querySelectorAll('br').forEach((br) => br.replaceWith(doc.createTextNode('\n')));
      doc.querySelectorAll('img').forEach((img) => {
        const alt = (img.getAttribute('alt') || '').trim();
        img.replaceWith(doc.createTextNode(alt ? `[${alt}]` : '[Image]'));
      });
      const text = (doc.body.textContent || '')
        .replace(/==([^=\n]+)==/g, '$1')
        .replace(/\s+\n/g, '\n')
        .trim();
      return text;
    }
    return md.trim();
  }

  function sanitizePreviewHtml(rawHtml) {
    const doc = new DOMParser().parseFromString(rawHtml || '', 'text/html');
    const blockedTags = 'script,style,iframe,object,embed,form,button,textarea,select,link,meta,base';
    doc.querySelectorAll(blockedTags).forEach((el) => el.remove());

    doc.querySelectorAll('*').forEach((el) => {
      // Strip all inline event handlers and unsafe javascript: URLs
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        const val = (attr.value || '').trim();
        if (name.startsWith('on')) {
          el.removeAttribute(attr.name);
        } else if ((name === 'href' || name === 'src') && /^javascript:/i.test(val)) {
          el.removeAttribute(attr.name);
        }
      }

      const tag = el.tagName.toLowerCase();
      if (tag === 'input') {
        if ((el.getAttribute('type') || '').toLowerCase() === 'checkbox') {
          const checked = el.hasAttribute('checked');
          const li = el.closest('li');
          if (li) {
            li.classList.add('preview-task-item');
            if (checked) li.classList.add('is-checked');
            const ul = li.parentElement;
            if (ul && ul.tagName.toLowerCase() === 'ul') {
              ul.classList.add('preview-task-list');
            }
          }
          const box = doc.createElement('span');
          box.className = checked ? 'preview-checkbox is-checked' : 'preview-checkbox';
          box.setAttribute('aria-hidden', 'true');
          el.replaceWith(box);
        } else {
          el.remove();
        }
      } else if (tag === 'a') {
        el.setAttribute('tabindex', '-1');
      } else if (tag === 'img') {
        const rawSrc = (el.getAttribute('src') || '').trim();
        el.classList.add('preview-inline-img');
        el.setAttribute('loading', 'lazy');
        if (!rawSrc) {
          el.remove();
        } else if (!/^(data:|https?:|blob:)/i.test(rawSrc)) {
          // Local per-note attachment filename — hydrate asynchronously via read_note_attachment
          el.setAttribute('data-carrot-img', rawSrc);
          el.removeAttribute('src');
          el.classList.add('pending');
        }
      }
    });

    // Wrap task item content (excluding the checkbox span) in a span so checked
    // strikethrough + flex alignment match the floating note editor 1:1.
    doc.querySelectorAll('li.preview-task-item').forEach((li) => {
      const box = li.querySelector(':scope > span.preview-checkbox');
      if (!box) return;
      const contentWrap = doc.createElement('span');
      contentWrap.className = 'preview-task-text';
      let sibling = box.nextSibling;
      while (sibling) {
        const next = sibling.nextSibling;
        contentWrap.appendChild(sibling);
        sibling = next;
      }
      li.appendChild(contentWrap);
    });

    return doc.body.innerHTML;
  }

  function renderCardPreviewHtml(md) {
    if (!md || !md.trim()) return '';
    if (global.CarrotMarked && global.CarrotMarked.marked) {
      const html = global.CarrotMarked.marked.parse(preprocessMarkdown(md), {
        breaks: true,
        gfm: true,
      });
      return sanitizePreviewHtml(html);
    }
    return md
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\r?\n/g, '<br>');
  }

  function renderPreviewHtml(md) {
    if (!md || !md.trim()) return '';
    if (global.CarrotMarked && global.CarrotMarked.marked) {
      return sanitizePreviewHtml(
        global.CarrotMarked.marked.parse(preprocessMarkdown(md), {
          breaks: true,
          gfm: true,
        })
      );
    }
    return plainTextPreview(md).replace(/\n/g, '<br>');
  }

  global.CarrotMarkdown = {
    preprocessMarkdown,
    plainTextPreview,
    renderCardPreviewHtml,
    renderPreviewHtml,
  };
})(typeof window !== 'undefined' ? window : globalThis);
