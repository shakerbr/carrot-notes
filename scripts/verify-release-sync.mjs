#!/usr/bin/env node
/**
 * Release & Docs Sync Guard for Carrot Notes.
 * Ensures versions, changelogs, installer URLs, CSS cache-busting, and
 * light/dark media assets stay 100% in sync across the app, GitHub docs, and website.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const errors = [];
const ok = [];

function readText(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function check(cond, passMsg, failMsg) {
  if (cond) ok.push(passMsg);
  else errors.push(failMsg);
}

// 1. Version parity across app & website
const pkg = JSON.parse(readText("package.json"));
const version = pkg.version;
const versionTag = `v${version}`;

const tauriConf = JSON.parse(readText("src-tauri/tauri.conf.json"));
check(
  tauriConf.version === version,
  `src-tauri/tauri.conf.json version matches (${version})`,
  `src-tauri/tauri.conf.json version (${tauriConf.version}) != package.json (${version})`
);

const cargoToml = readText("src-tauri/Cargo.toml");
const cargoMatch = cargoToml.match(/^version\s*=\s*"([^"]+)"/m);
check(
  cargoMatch && cargoMatch[1] === version,
  `src-tauri/Cargo.toml version matches (${version})`,
  `src-tauri/Cargo.toml version (${cargoMatch?.[1] ?? "missing"}) != package.json (${version})`
);

const siteConfig = readText("website/src/lib/config.ts");
check(
  siteConfig.includes(`version: "${version}"`) && siteConfig.includes(`versionTag: "${versionTag}"`),
  `website/src/lib/config.ts version & versionTag match (${versionTag})`,
  `website/src/lib/config.ts is missing version: "${version}" or versionTag: "${versionTag}"`
);

// 2. All 7 direct installer URLs in website/src/lib/config.ts match current version
const requiredAssets = [
  `releases/download/${versionTag}/carrotnotes_${version}_amd64.deb`,
  `releases/download/${versionTag}/carrotnotes-${version}-1.x86_64.rpm`,
  `releases/download/${versionTag}/carrotnotes_${version}_amd64.AppImage`,
  `releases/download/${versionTag}/carrotnotes_${version}_x64-setup.exe`,
  `releases/download/${versionTag}/carrotnotes_${version}_x64_en-US.msi`,
  `releases/download/${versionTag}/carrotnotes_${version}_x64_portable.zip`,
  `releases/download/${versionTag}/carrotnotes_${version}_universal.dmg`,
];
for (const asset of requiredAssets) {
  check(
    siteConfig.includes(asset),
    `config.ts installer URL synced: ${path.basename(asset)}`,
    `config.ts missing or stale installer URL for ${versionTag}: ${asset}`
  );
}

// 3. Changelog parity (GitHub CHANGELOG.md + Website changelog page)
const changelogMd = readText("CHANGELOG.md");
check(
  changelogMd.includes(`## [${version}]`),
  `CHANGELOG.md has entry for [${version}]`,
  `CHANGELOG.md is missing "## [${version}]" section`
);

const webChangelog = readText("website/src/app/changelog/page.tsx");
check(
  webChangelog.includes(`<h2>${version}</h2>`),
  `website/src/app/changelog/page.tsx has entry for ${version}`,
  `website/src/app/changelog/page.tsx is missing "<h2>${version}</h2>"`
);

const flatpakMetainfo = readText("packaging/flatpak/io.github.shakerbr.CarrotNotes.metainfo.xml");
check(
  flatpakMetainfo.includes(`version="${version}"`),
  `packaging/flatpak/io.github.shakerbr.CarrotNotes.metainfo.xml has release ${version}`,
  `packaging/flatpak/io.github.shakerbr.CarrotNotes.metainfo.xml is missing release version="${version}"`
);

const wingetVer = readText("packaging/winget/shakerbr.CarrotNotes.yaml");
const wingetInst = readText("packaging/winget/shakerbr.CarrotNotes.installer.yaml");
check(
  wingetVer.includes(`PackageVersion: ${version}`) && wingetInst.includes(`v${version}/carrotnotes_${version}_x64-setup.exe`),
  `packaging/winget/ manifests match ${version}`,
  `packaging/winget/ manifests are stale for ${version}`
);

const aurPkg = readText("packaging/aur/PKGBUILD");
check(
  aurPkg.includes(`pkgver=${version}`),
  `packaging/aur/PKGBUILD matches ${version}`,
  `packaging/aur/PKGBUILD pkgver does not match ${version}`
);

const readmeMd = readText("README.md");
check(
  readmeMd.includes(`carrotnotes_${version}_amd64.deb`) &&
    readmeMd.includes(`carrotnotes_${version}_amd64.AppImage`) &&
    readmeMd.includes(`carrotnotes_${version}_x64-setup.exe`) &&
    readmeMd.includes(`carrotnotes_${version}_universal.dmg`),
  `README.md install snippets match ${version}`,
  `README.md install snippets have stale version numbers (expected ${version})`
);

// 4. Website SEO & Cloudflare CSS cache-buster
const layoutTsx = readText("website/src/app/layout.tsx");
check(
  layoutTsx.includes("/assets/css/main.css?v=${SITE.version}"),
  `website/src/app/layout.tsx busts main.css cache with SITE.version`,
  `website/src/app/layout.tsx must version main.css with ?v=\${SITE.version}`
);
check(
  fs.existsSync(path.join(ROOT, "website/public/robots.txt")) &&
    fs.existsSync(path.join(ROOT, "website/public/sitemap.xml")),
  `website/public/robots.txt and sitemap.xml exist`,
  `website/public/robots.txt or sitemap.xml is missing`
);

// 5. Light & Dark media parity between docs/screenshots/ and website/public/assets/screenshots/
const requiredMedia = [
  "demo.gif",
  "demo-dark.gif",
  "dashboard-my-notes-light.png",
  "dashboard-my-notes-dark.png",
  "dashboard-sync-cloud-light.png",
  "dashboard-sync-cloud-dark.png",
  "dashboard-backups-light.png",
  "dashboard-backups-dark.png",
  "dashboard-preferences-light.png",
  "dashboard-preferences-dark.png",
  "command-palette-light.png",
  "command-palette-dark.png",
  "note-reminders-tags.png",
  "note-reminders-tags-dark.png",
  "note-selection-toolbar-light.png",
  "note-selection-toolbar-dark.png",
  "note-theme-carrot-orange.png",
  "note-theme-clean-dark-gray.png",
  "note-theme-lavender-purple.png",
];

let mediaMismatch = 0;
for (const file of requiredMedia) {
  const docPath = path.join(ROOT, "docs", "screenshots", file);
  const webPath = path.join(ROOT, "website", "public", "assets", "screenshots", file);
  if (!fs.existsSync(docPath) || !fs.existsSync(webPath)) {
    errors.push(`Missing media file in docs/ or website/: ${file}`);
    mediaMismatch++;
    continue;
  }
  const docStat = fs.statSync(docPath);
  const webStat = fs.statSync(webPath);
  if (docStat.size !== webStat.size || docStat.size === 0) {
    errors.push(
      `Media size mismatch for ${file}: docs=${docStat.size}B vs website=${webStat.size}B (run: node scripts/capture-media.mjs)`
    );
    mediaMismatch++;
  }
}
if (mediaMismatch === 0) {
  ok.push(`All ${requiredMedia.length} light/dark screenshots & GIFs synced between docs/ and website/`);
}

for (const msg of ok) console.log(`  ✓ ${msg}`);
if (errors.length > 0) {
  console.error("\nRelease sync check FAILED:");
  for (const err of errors) console.error(`  ✗ ${err}`);
  process.exit(1);
}

console.log(`\nRelease sync check PASSED for ${versionTag} (${ok.length} checks).`);
