import test from 'node:test';
import assert from 'node:assert/strict';

import { parseHexRgb, relativeLuminance, mixRgb } from '../../src/js/shared/color-utils.js';
import {
  SCOPE_MODES,
  scoreFuzzyMatch,
  parsePaletteQuery,
  makeContentSnippet,
  recordActionUsage,
  rankPaletteActions,
} from '../../src/js/dashboard/command-palette.js';
import {
  reconcileRemoteNotes,
  applyConflictResolutions,
} from '../../src/js/dashboard/conflicts.js';

// ── color-utils ─────────────────────────────────────────────────────────────

test('parseHexRgb handles 6-digit, 3-digit, and invalid hex strings', () => {
  assert.deepEqual(parseHexRgb('#FF9E42'), { r: 255, g: 158, b: 66 });
  assert.deepEqual(parseHexRgb('0f8'), { r: 0, g: 255, b: 136 });
  assert.equal(parseHexRgb('not-a-color'), null);
  assert.equal(parseHexRgb(''), null);
  assert.equal(parseHexRgb(null), null);
});

test('relativeLuminance orders black < mid-gray < white', () => {
  const black = relativeLuminance({ r: 0, g: 0, b: 0 });
  const gray = relativeLuminance({ r: 128, g: 128, b: 128 });
  const white = relativeLuminance({ r: 255, g: 255, b: 255 });
  assert.equal(black, 0);
  assert.ok(gray > black && gray < white);
  assert.ok(Math.abs(white - 1) < 1e-6);
});

test('mixRgb blends two colors at ratio boundaries and midpoint', () => {
  const a = { r: 0, g: 100, b: 200 };
  const b = { r: 100, g: 200, b: 0 };
  assert.deepEqual(mixRgb(a, b, 0), a);
  assert.deepEqual(mixRgb(a, b, 1), b);
  assert.deepEqual(mixRgb(a, b, 0.5), { r: 50, g: 150, b: 100 });
});

// ── command-palette ─────────────────────────────────────────────────────────

test('parsePaletteQuery recognizes all scope prefixes and trims whitespace', () => {
  for (const prefix of Object.keys(SCOPE_MODES)) {
    const parsed = parsePaletteQuery(`  ${prefix}  carrot  `);
    assert.equal(parsed.prefix, prefix);
    assert.equal(parsed.mode.id, SCOPE_MODES[prefix].id);
    assert.equal(parsed.term, 'carrot');
  }
  const plain = parsePaletteQuery('  meeting notes  ');
  assert.equal(plain.prefix, '');
  assert.equal(plain.mode, null);
  assert.equal(plain.term, 'meeting notes');
});

test('scoreFuzzyMatch ranks exact > prefix > word-boundary > subsequence > miss', () => {
  const exact = scoreFuzzyMatch('dark', 'dark');
  const prefix = scoreFuzzyMatch('dark', 'dark mode');
  const wordStart = scoreFuzzyMatch('dark', 'toggle dark theme');
  const subseq = scoreFuzzyMatch('tdt', 'toggle dark theme');
  const miss = scoreFuzzyMatch('xyz', 'toggle dark theme');

  assert.equal(exact, 1000);
  assert.ok(exact > prefix);
  assert.ok(prefix > wordStart);
  assert.ok(wordStart > subseq);
  assert.ok(subseq > 0);
  assert.equal(miss, 0);
});

test('makeContentSnippet centers match with ellipses and handles empty text', () => {
  assert.equal(makeContentSnippet('', 'foo'), 'Empty note');
  const longText = 'A'.repeat(40) + 'TARGET_PHRASE' + 'B'.repeat(60);
  const snippet = makeContentSnippet(longText, 'target_phrase');
  assert.ok(snippet.startsWith('…'));
  assert.ok(snippet.endsWith('…'));
  assert.ok(snippet.includes('TARGET_PHRASE'));
});

test('rankPaletteActions places last 3 used first, then most used, then default priority', () => {
  const actions = [
    { id: 'act:a', priority: 100 },
    { id: 'act:b', priority: 90 },
    { id: 'act:c', priority: 80 },
    { id: 'act:d', priority: 70 },
    { id: 'act:e', priority: 60 },
    { id: 'act:f', priority: 50 },
  ];
  let usage = { recent: [], counts: {} };
  // Use 'act:e' 5 times, 'act:d' 3 times, then 'act:f', 'act:c', 'act:b' as the last 3
  for (let i = 0; i < 5; i++) usage = recordActionUsage(usage, 'act:e');
  for (let i = 0; i < 3; i++) usage = recordActionUsage(usage, 'act:d');
  usage = recordActionUsage(usage, 'act:f');
  usage = recordActionUsage(usage, 'act:c');
  usage = recordActionUsage(usage, 'act:b');

  assert.deepEqual(usage.recent, ['act:b', 'act:c', 'act:f']);
  const ranked = rankPaletteActions(actions, usage);
  assert.deepEqual(
    ranked.map((a) => a.id),
    ['act:b', 'act:c', 'act:f', 'act:e', 'act:d', 'act:a']
  );
  assert.equal(ranked[0].badge, 'Recent');
  assert.equal(ranked[3].badge, 'Frequent');
  assert.equal(ranked[5].badge, '');
});

// ── conflicts ───────────────────────────────────────────────────────────────

test('reconcileRemoteNotes merges new notes, ignores temp notes, and flags conflicts', () => {
  const local = [
    { id: 'n1', title: 'Same', content: 'Hello\r\nWorld', tags: ['Work', 'urgent'], isOpen: true },
    { id: 'n2', title: 'Edited', content: 'Local body', tags: ['a'], isOpen: true },
    { id: 'n3', title: 'Scratch', content: 'Temp', isTemporary: true },
  ];
  const remote = [
    { id: 'n1', title: 'Same', content: 'Hello\nWorld', tags: ['urgent', 'work'] },
    { id: 'n2', title: 'Edited', content: 'Remote body', tags: ['a'] },
    { id: 'n3', title: 'Scratch', content: 'Remote temp', isTemporary: true },
    { id: 'n4', title: 'Brand New', content: 'From cloud', tags: ['sync'], isOpen: true },
  ];

  const { merged, conflicts, remoteAddedCount } = reconcileRemoteNotes(local, remote);
  assert.equal(remoteAddedCount, 1);
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].id, 'n2');

  const added = merged.find((n) => n.id === 'n4');
  assert.ok(added);
  assert.equal(added.isOpen, false);
  assert.equal(added.isTemporary, false);
});

test('applyConflictResolutions supports local, remote, and keep-both choices', () => {
  const local = [
    { id: 'c1', title: 'Keep Local', content: 'L1', isOpen: true },
    { id: 'c2', title: 'Take Remote', content: 'L2', isOpen: true },
    { id: 'c3', title: 'Keep Both', content: 'L3', isOpen: false },
  ];
  const remote = [
    { id: 'c1', title: 'Keep Local', content: 'R1' },
    { id: 'c2', title: 'Take Remote', content: 'R2' },
    { id: 'c3', title: 'Keep Both', content: 'R3' },
  ];
  const { merged, conflicts } = reconcileRemoteNotes(local, remote);
  const choices = new Map([
    ['c1', 'local'],
    ['c2', 'remote'],
    ['c3', 'both'],
  ]);

  const { notes, changedLocal } = applyConflictResolutions(merged, conflicts, choices);
  assert.equal(changedLocal, true);
  assert.equal(notes.length, 4);
  assert.equal(notes.find((n) => n.id === 'c1').content, 'L1');
  assert.equal(notes.find((n) => n.id === 'c2').content, 'R2');
  assert.equal(notes.find((n) => n.id === 'c2').isOpen, true);
  assert.equal(notes.find((n) => n.id === 'c3').content, 'L3');
  const copy = notes.find((n) => n.title === 'Keep Both (Remote Copy)');
  assert.ok(copy);
  assert.equal(copy.content, 'R3');
  assert.equal(copy.isOpen, false);
});

// ── markdown-helpers ────────────────────────────────────────────────────────

test('CarrotMarkdown.preprocessMarkdown normalizes hard breaks and highlights outside code', async () => {
  await import('../../src/js/markdown-helpers.js');
  const { preprocessMarkdown } = globalThis.CarrotMarkdown;
  assert.equal(preprocessMarkdown('line 1\\\nline 2'), 'line 1  \nline 2');
  assert.equal(
    preprocessMarkdown('Hello ==world== and `==code==`'),
    'Hello <mark class="note-highlight">world</mark> and `==code==`'
  );
});
