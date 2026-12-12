## Summary

<!-- Briefly describe what this PR changes and why. -->

Closes #

## Testing

<!-- Describe how you tested these changes and on which OS/desktop environment. -->

- **OS / Desktop:** <!-- e.g. Ubuntu 24.04 (KDE/Wayland), Windows 11, macOS 15 -->

## Checklist

- [ ] Rebuilt vendor bundles (`npm run build:vendor`) if any `src/js/**` file changed
- [ ] Ran `npm run test:js`
- [ ] Ran `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings`
- [ ] Ran `cargo test --manifest-path src-tauri/Cargo.toml`
- [ ] No inline `<style>` tags or `on*=` attributes added to `src/index.html` or `src/note.html` (strict CSP)
- [ ] Updated docs on both GitHub (`README.md`, `CHANGELOG.md`, `docs/`) and the website (`website/src/app/docs/`, `website/src/app/changelog/page.tsx`) if user-facing behavior changed
