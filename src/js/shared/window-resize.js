export function setupWindowResizeHandles(appWindow) {
  if (!appWindow) return;
  document.querySelectorAll('.window-resize-handle').forEach((handle) => {
    handle.addEventListener('mousedown', (e) => {
      if (e.buttons !== 1) return;
      e.preventDefault();
      e.stopPropagation();
      const direction = handle.getAttribute('data-direction');
      appWindow.startResizeDragging(direction).catch(console.error);
    });
  });
}
