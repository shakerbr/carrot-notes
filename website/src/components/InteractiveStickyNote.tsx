"use client";

import { useState } from "react";

interface NoteTheme {
  id: string;
  name: string;
  swatch: string;
  bg: string;
  text: string;
  accent: string;
  accentLight: string;
  border: string;
  highlightBg: string;
  isDark?: boolean;
}

const NOTE_THEMES: NoteTheme[] = [
  {
    id: "orange",
    name: "Carrot Orange",
    swatch: "#FF7A00",
    bg: "#FFF2E6",
    text: "#5C2D00",
    accent: "#FF7A00",
    accentLight: "rgba(255, 122, 0, 0.14)",
    border: "rgba(92, 45, 0, 0.14)",
    highlightBg: "rgba(255, 158, 66, 0.36)",
  },
  {
    id: "dark",
    name: "Clean Dark Gray",
    swatch: "#3E3E4A",
    bg: "#2D2D35",
    text: "#E2E2EA",
    accent: "#FF8C24",
    accentLight: "rgba(255, 140, 36, 0.22)",
    border: "rgba(255, 255, 255, 0.14)",
    highlightBg: "rgba(255, 140, 36, 0.28)",
    isDark: true,
  },
  {
    id: "lavender",
    name: "Lavender Purple",
    swatch: "#9B4CE8",
    bg: "#F9EFFF",
    text: "#38006E",
    accent: "#9B4CE8",
    accentLight: "rgba(155, 76, 232, 0.15)",
    border: "rgba(56, 0, 110, 0.14)",
    highlightBg: "rgba(176, 105, 245, 0.3)",
  },
  {
    id: "green",
    name: "Mint Green",
    swatch: "#18A974",
    bg: "#EAFDF5",
    text: "#034A2E",
    accent: "#18A974",
    accentLight: "rgba(24, 169, 116, 0.15)",
    border: "rgba(3, 74, 46, 0.14)",
    highlightBg: "rgba(60, 214, 158, 0.34)",
  },
  {
    id: "blue",
    name: "Sky Blue",
    swatch: "#1B9CD1",
    bg: "#EAF9FF",
    text: "#003F5C",
    accent: "#1B9CD1",
    accentLight: "rgba(27, 156, 209, 0.15)",
    border: "rgba(0, 63, 92, 0.14)",
    highlightBg: "rgba(60, 184, 230, 0.32)",
  },
  {
    id: "yellow",
    name: "Butter Yellow",
    swatch: "#C7AD00",
    bg: "#FFFDE6",
    text: "#4A4000",
    accent: "#C7AD00",
    accentLight: "rgba(199, 173, 0, 0.16)",
    border: "rgba(74, 64, 0, 0.15)",
    highlightBg: "rgba(230, 200, 30, 0.4)",
  },
];

interface ChecklistItem {
  id: string;
  text: string;
  highlight?: string;
  done: boolean;
}

const INITIAL_ITEMS: ChecklistItem[] = [
  { id: "1", text: "Tags & multi-reminders", done: true },
  { id: "2", text: "Nextcloud / WebDAV sync", done: true },
  { id: "3", text: "release notes", highlight: "Ship v0.4.0", done: false },
  { id: "4", text: "Try toggling themes or rolling me up!", done: false },
];

export default function InteractiveStickyNote() {
  const [themeId, setThemeId] = useState("orange");
  const [colorMenuOpen, setColorMenuOpen] = useState(false);
  const [fontHand, setFontHand] = useState(true);
  const [alwaysOnTop, setAlwaysOnTop] = useState(true);
  const [locked, setLocked] = useState(false);
  const [shaded, setShaded] = useState(false);
  const [showMarkdown, setShowMarkdown] = useState(false);
  const [title, setTitle] = useState("Weekly Sprint");
  const [items, setItems] = useState<ChecklistItem[]>(INITIAL_ITEMS);
  const [newTask, setNewTask] = useState("");
  const [tags] = useState(["work", "release"]);

  const theme = NOTE_THEMES.find((t) => t.id === themeId) ?? NOTE_THEMES[0];
  const doneCount = items.filter((i) => i.done).length;
  const pct = items.length ? Math.round((doneCount / items.length) * 100) : 0;

  const toggleItem = (id: string) => {
    if (locked) return;
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, done: !item.done } : item))
    );
  };

  const addItem = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTask.trim();
    if (!trimmed || locked) return;
    setItems((prev) => [
      ...prev,
      { id: String(Date.now()), text: trimmed, done: false },
    ]);
    setNewTask("");
  };

  const clearCompleted = () => {
    if (locked) return;
    const remaining = items.filter((i) => !i.done);
    setItems(remaining.length > 0 ? remaining : INITIAL_ITEMS);
  };

  const resetDemo = () => {
    setItems(INITIAL_ITEMS);
    setTitle("Weekly Sprint");
    setLocked(false);
    setShaded(false);
  };

  const markdownOutput = [
    `---`,
    `title: "${title}"`,
    `theme: "theme-${theme.id}"`,
    `tags: [${tags.map((t) => `"${t}"`).join(", ")}]`,
    `---`,
    ``,
    ...items.map((item) => {
      const box = item.done ? "[x]" : "[ ]";
      const body = item.highlight ? `==${item.highlight}== ${item.text}` : item.text;
      return `- ${box} ${body}`;
    }),
  ].join("\n");

  const cardStyle = {
    "--pn-bg": theme.bg,
    "--pn-text": theme.text,
    "--pn-accent": theme.accent,
    "--pn-accent-light": theme.accentLight,
    "--pn-border": theme.border,
    "--pn-highlight": theme.highlightBg,
  } as React.CSSProperties;

  return (
    <div className="playground-layout">
      <div className="playground-info">
        <span className="section-badge">Interactive Demo</span>
        <h2>Try a real Carrot Note right here</h2>
        <p>
          Click checkboxes, add a task, switch between all 6 built-in themes, toggle{" "}
          <strong>Caveat</strong> handwriting font, lock read-only mode, or double-click
          the header to <strong>Roll-Up / Shade</strong> the note.
        </p>

        <div className="playground-controls">
          <div className="playground-swatches" role="group" aria-label="Note color themes">
            {NOTE_THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`playground-swatch${t.id === themeId ? " is-active" : ""}`}
                style={{ backgroundColor: t.swatch }}
                title={t.name}
                aria-label={`Switch note theme to ${t.name}`}
                onClick={() => setThemeId(t.id)}
              />
            ))}
          </div>

          <div className="playground-mode-pills">
            <button
              type="button"
              className={`playground-pill${!showMarkdown ? " is-active" : ""}`}
              onClick={() => setShowMarkdown(false)}
            >
              Visual Note
            </button>
            <button
              type="button"
              className={`playground-pill${showMarkdown ? " is-active" : ""}`}
              onClick={() => setShowMarkdown(true)}
            >
              Markdown on Disk
            </button>
          </div>
        </div>

        <p className="playground-hint">
          Tip: Double-click the note titlebar to test Roll-Up / Shade mode, or flip to{" "}
          <strong>Markdown on Disk</strong> to see your edits serialize live.
        </p>
      </div>

      <div className="playground-stage">
        {!showMarkdown ? (
          <div
            className={`cn-sim-card${theme.isDark ? " is-dark" : ""}${shaded ? " is-shaded" : ""}`}
            style={cardStyle}
          >
            {/* Authentic 38px Carrot Notes header */}
            <div
              className="cn-sim-header"
              onDoubleClick={() => setShaded((s) => !s)}
              title="Double-click to Roll Up / Unroll"
            >
              <div className="cn-sim-header-left">
                <img
                  src="/assets/svg/carrots/carrot-color.svg"
                  alt=""
                  width={16}
                  height={16}
                  className="cn-sim-carrot"
                />
                <input
                  type="text"
                  value={title}
                  readOnly={locked}
                  onChange={(e) => setTitle(e.target.value)}
                  className="cn-sim-title-input"
                  aria-label="Note title"
                />
              </div>

              <div className="cn-sim-tools">
                <button
                  type="button"
                  className={`cn-sim-btn${locked ? " is-active" : ""}`}
                  title={locked ? "Unlock editing" : "Toggle Read-Only Lock"}
                  aria-label="Toggle Read-Only Lock"
                  onClick={() => setLocked((v) => !v)}
                >
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="11" width="18" height="11" rx="2" />
                    {locked ? (
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    ) : (
                      <path d="M7 11V7a5 5 0 0 1 9.9-1" />
                    )}
                  </svg>
                </button>

                <div className="cn-sim-color-wrap">
                  <button
                    type="button"
                    className="cn-sim-btn"
                    title="Change Color"
                    aria-label="Change Note Color"
                    onClick={() => setColorMenuOpen((v) => !v)}
                  >
                    <span
                      className="cn-sim-color-dot"
                      style={{ backgroundColor: theme.swatch }}
                    />
                  </button>
                  {colorMenuOpen && (
                    <div className="cn-sim-color-pop">
                      {NOTE_THEMES.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          className={`cn-sim-color-opt${t.id === themeId ? " is-active" : ""}`}
                          style={{ backgroundColor: t.swatch }}
                          title={t.name}
                          onClick={() => {
                            setThemeId(t.id);
                            setColorMenuOpen(false);
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  className={`cn-sim-btn${fontHand ? " is-active" : ""}`}
                  title="Toggle Caveat / Inter font"
                  aria-label="Toggle Font"
                  onClick={() => setFontHand((v) => !v)}
                >
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="4 7 4 4 20 4 20 7" />
                    <line x1="9" y1="20" x2="15" y2="20" />
                    <line x1="12" y1="4" x2="12" y2="20" />
                  </svg>
                </button>

                <span className="cn-sim-divider" aria-hidden="true" />

                <button
                  type="button"
                  className={`cn-sim-btn${alwaysOnTop ? " is-active" : ""}`}
                  title="Always on Top"
                  aria-label="Toggle Always on Top"
                  onClick={() => setAlwaysOnTop((v) => !v)}
                >
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="8" width="18" height="13" rx="2" />
                    <path d="M12 2v6" />
                    <path d="M8 5l4-3 4 3" />
                  </svg>
                </button>

                <button
                  type="button"
                  className={`cn-sim-btn${shaded ? " is-active" : ""}`}
                  title={shaded ? "Unroll Note" : "Roll Up Note"}
                  aria-label={shaded ? "Unroll Note" : "Roll Up Note"}
                  onClick={() => setShaded((s) => !s)}
                >
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    {shaded ? (
                      <polyline points="6 9 12 15 18 9" />
                    ) : (
                      <polyline points="18 15 12 9 6 15" />
                    )}
                  </svg>
                </button>
              </div>
            </div>

            {!shaded && (
              <>
                <div className="cn-sim-tags">
                  {tags.map((tag) => (
                    <span key={tag} className="cn-sim-tag">
                      #{tag}
                    </span>
                  ))}
                  {locked && <span className="cn-sim-lock-pill">Read-only</span>}
                </div>

                <div className={`cn-sim-body${fontHand ? " is-hand" : ""}`}>
                  <ul className="cn-sim-list">
                    {items.map((item) => (
                      <li key={item.id} className={item.done ? "is-done" : ""}>
                        <label>
                          <input
                            type="checkbox"
                            checked={item.done}
                            disabled={locked}
                            onChange={() => toggleItem(item.id)}
                          />
                          <span>
                            {item.highlight ? (
                              <>
                                <mark className="cn-sim-mark">{item.highlight}</mark>{" "}
                                {item.text}
                              </>
                            ) : (
                              item.text
                            )}
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>

                  {!locked && (
                    <form onSubmit={addItem} className="cn-sim-add-form">
                      <input
                        type="text"
                        value={newTask}
                        onChange={(e) => setNewTask(e.target.value)}
                        placeholder="+ Add a checklist item and press Enter…"
                        className="cn-sim-add-input"
                        aria-label="Add checklist item"
                      />
                    </form>
                  )}
                </div>

                <div className="cn-sim-footer">
                  <div className="cn-sim-progress-wrap">
                    <div className="cn-sim-progress-track">
                      <div
                        className="cn-sim-progress-fill"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span>
                      {doneCount}/{items.length} done
                    </span>
                  </div>
                  <div className="cn-sim-footer-actions">
                    {doneCount > 0 ? (
                      <button
                        type="button"
                        className="cn-sim-footer-btn"
                        disabled={locked}
                        onClick={clearCompleted}
                      >
                        Clear completed
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="cn-sim-footer-btn"
                        onClick={resetDemo}
                      >
                        Reset demo
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="cn-sim-md-card">
            <div className="cn-sim-md-head">
              <span>notes/weekly-sprint.md</span>
              <span>Plain Markdown</span>
            </div>
            <pre className="cn-sim-md-pre">
              <code>{markdownOutput}</code>
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
