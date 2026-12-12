/**
 * Preview helpers — markdown is stored, rendered visually in the editor and dashboard.
 */
(function (global) {
  function plainTextPreview(md) {
    if (!md || !md.trim()) return '';
    if (global.CarrotMarked && global.CarrotMarked.marked) {
      const html = global.CarrotMarked.marked.parse(md);
      const doc = new DOMParser().parseFromString(html, 'text/html');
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

  function renderPreviewHtml(md) {
    if (!md || !md.trim()) return '';
    if (global.CarrotMarked && global.CarrotMarked.marked) {
      return global.CarrotMarked.marked.parse(md);
    }
    return plainTextPreview(md).replace(/\n/g, '<br>');
  }

  global.CarrotMarkdown = {
    plainTextPreview,
    renderPreviewHtml,
  };
})(typeof window !== 'undefined' ? window : globalThis);
