# Security Policy

## Supported Versions

Security fixes are provided for the latest minor release line of Carrot Notes.

| Version | Supported |
| ------- | --------- |
| Latest (`0.3.x` / `0.4.x`) | Yes |
| Older releases | No |

## Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub issues or discussions.

Instead, report them privately using **GitHub Private Vulnerability Reporting**:

1. Go to the [Security tab](https://github.com/shakerbr/carrot-notes/security/advisories) of this repository.
2. Click **"Report a vulnerability"**.
3. Include:
   - Affected version and operating system
   - Clear description and impact
   - Steps to reproduce or proof of concept

You should receive an acknowledgment within **72 hours**, and we will work with you to validate, fix, and coordinate disclosure.

## Scope

Security reports are especially welcome for:

- **Desktop app & WebView isolation** — CSP bypasses, XSS in note rendering/Markdown parsing, unsafe Tauri IPC commands, or path traversal in attachment/export/import/snapshot handling
- **Sync & credentials** — WebDAV / Nextcloud sync, self-hosted `sync-server/` authentication or path handling, and credential storage
- **In-app updater & installers** — download verification or installer behavior
