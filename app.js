import { evaluateDocument, formatValue, summarizeLineRange } from './engine.js';
import { TEMPLATES } from './templates.js';

const STORAGE_KEY = 'chalk_notebooks_v1';
const THEME_KEY = 'chalk_theme_v1';

const DEFAULT_STATE = {
  activeId: 'sheet-1',
  sheets: [
    {
      id: 'sheet-1',
      title: 'API & Launch Calc',
      content: TEMPLATES.llm.content,
    },
    {
      id: 'sheet-2',
      title: 'Quick Scratch',
      content: [
        '# Scratchpad',
        '// Plain notes stay quiet; math evaluates live',
        'from 80 to 100',
        '1440px / 12',
        '72 F in C',
        '2h 15m + 45m',
      ].join('\n'),
    },
  ],
};

// DOM Elements
const tabsStrip = document.getElementById('tabsStrip');
const newSheetBtn = document.getElementById('newSheetBtn');
const templatesBtn = document.getElementById('templatesBtn');
const templatesMenu = document.getElementById('templatesMenu');
const exportBtn = document.getElementById('exportBtn');
const exportMenu = document.getElementById('exportMenu');
const copyAnnotatedBtn = document.getElementById('copyAnnotatedBtn');
const copyMarkdownBtn = document.getElementById('copyMarkdownBtn');
const copyLinkBtn = document.getElementById('copyLinkBtn');
const downloadTxtBtn = document.getElementById('downloadTxtBtn');
const cmdBtn = document.getElementById('cmdBtn');
const refToggleBtn = document.getElementById('refToggleBtn');
const refCloseBtn = document.getElementById('refCloseBtn');
const refDrawer = document.getElementById('refDrawer');
const themeToggleBtn = document.getElementById('themeToggleBtn');

const lineNumbers = document.getElementById('lineNumbers');
const editorPane = document.getElementById('editorPane');
const editorHighlight = document.getElementById('editorHighlight');
const editorInput = document.getElementById('editorInput');
const editorMirror = document.getElementById('editorMirror');
const gutterPane = document.getElementById('gutterPane');

const varsBar = document.getElementById('varsBar');
const scrubBar = document.getElementById('scrubBar');
const scrubDrag = document.getElementById('scrubDrag');
const statLines = document.getElementById('statLines');
const statVars = document.getElementById('statVars');
const statActiveSum = document.getElementById('statActiveSum');

const paletteModal = document.getElementById('paletteModal');
const paletteInput = document.getElementById('paletteInput');
const paletteList = document.getElementById('paletteList');
const toastEl = document.getElementById('toast');

let state = loadState();
let lastEval = null;
let activeLineIdx = 0;
let activeNumberToken = null;
let toastTimer = null;
let paletteIndex = 0;
let paletteItems = [];

let hoveredLineIdx = null;
const sheetHistory = new Map(); // id -> { undo: Array<{text,start,end}>, redo: Array<...>, lastTypedAt: number }

function getHistory(sheet) {
  let h = sheetHistory.get(sheet.id);
  if (!h) {
    h = {
      undo: [{ text: sheet.content, start: 0, end: 0 }],
      redo: [],
      lastTypedAt: 0,
    };
    sheetHistory.set(sheet.id, h);
  }
  return h;
}

function recordSnapshot(sheet, text, start, end, coalesce = false) {
  const h = getHistory(sheet);
  const top = h.undo[h.undo.length - 1];
  if (top && top.text === text) return;
  const now = Date.now();
  if (coalesce && h.undo.length > 1 && now - h.lastTypedAt < 400) {
    h.undo[h.undo.length - 1] = { text, start, end };
  } else {
    h.undo.push({ text, start, end });
    if (h.undo.length > 150) h.undo.shift();
  }
  h.lastTypedAt = coalesce ? now : 0;
  h.redo = [];
}

function applyUndoRedo(isRedo) {
  const sheet = getActiveSheet();
  const h = getHistory(sheet);
  if (!isRedo) {
    if (h.undo.length <= 1) return false;
    const current = h.undo.pop();
    h.redo.push(current);
    const prev = h.undo[h.undo.length - 1];
    sheet.content = prev.text;
    editorInput.value = prev.text;
    saveState();
    renderSheet();
    editorInput.setSelectionRange(prev.start, prev.end);
    updateCursorContext();
    return true;
  } else {
    if (h.redo.length === 0) return false;
    const next = h.redo.pop();
    h.undo.push(next);
    sheet.content = next.text;
    editorInput.value = next.text;
    saveState();
    renderSheet();
    editorInput.setSelectionRange(next.start, next.end);
    updateCursorContext();
    return true;
  }
}

function encodeBase64Utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function decodeBase64Utf8(b64) {
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function loadState() {
  // Check URL hash snapshot first (#s=...)
  if (window.location.hash && window.location.hash.startsWith('#s=')) {
    try {
      const encoded = window.location.hash.slice(3);
      const json = decodeBase64Utf8(encoded);
      const parsed = JSON.parse(json);
      if (parsed && typeof parsed.content === 'string') {
        const stored = loadStoredOnly();
        const sharedId = 'shared-' + Date.now();
        stored.sheets.unshift({
          id: sharedId,
          title: parsed.title || 'Shared Sheet',
          content: parsed.content,
        });
        stored.activeId = sharedId;
        history.replaceState(null, '', window.location.pathname + window.location.search);
        return stored;
      }
    } catch {
      // Ignore malformed hash
    }
  }
  return loadStoredOnly();
}

function loadStoredOnly() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.sheets) && parsed.sheets.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage errors
  }
  return structuredClone(DEFAULT_STATE);
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

function getActiveSheet() {
  return state.sheets.find((s) => s.id === state.activeId) || state.sheets[0];
}

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('show');
  }, 1800);
}

/* Theme Handling */
function applyTheme(theme) {
  if (theme === 'paper') {
    document.documentElement.setAttribute('data-theme', 'paper');
    themeToggleBtn.textContent = 'Graphite';
  } else {
    document.documentElement.removeAttribute('data-theme');
    themeToggleBtn.textContent = 'Paper';
  }
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {}
}

function toggleTheme() {
  const isPaper = document.documentElement.getAttribute('data-theme') === 'paper';
  applyTheme(isPaper ? 'graphite' : 'paper');
}

/* HTML Escaping & Syntax Highlighting */
function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function highlightLineTokens(raw, lineRes) {
  if (!raw) return ' ';
  const trimmed = raw.trim();

  if (lineRes?.kind === 'heading') {
    return `<span class="tok-heading">${escapeHtml(raw)}</span>`;
  }
  if (lineRes?.kind === 'comment') {
    return `<span class="tok-comment">${escapeHtml(raw)}</span>`;
  }
  if (lineRes?.kind === 'divider') {
    return `<span class="tok-divider">${escapeHtml(raw)}</span>`;
  }
  if (lineRes?.kind === 'prose') {
    return `<span class="tok-prose">${escapeHtml(raw)}</span>`;
  }

  // Tokenize expression visually while preserving exact character positions/text
  let rest = raw;
  let prefixHtml = '';

  const assignMatch = raw.match(/^(\s*[A-Za-z_][A-Za-z0-9_]*\s*)(=)(.*)$/);
  if (assignMatch) {
    prefixHtml = `<span class="tok-var">${escapeHtml(assignMatch[1])}</span><span class="tok-op">${escapeHtml(assignMatch[2])}</span>`;
    rest = assignMatch[3];
  } else {
    const labelMatch = !/^\s*https?:\/\//i.test(raw) && raw.match(/^(\s*[A-Za-z0-9][^:=]{0,120}:)(\s+.*)$/);
    if (labelMatch) {
      prefixHtml = `<span class="tok-label">${escapeHtml(labelMatch[1])}</span>`;
      rest = labelMatch[2];
    }
  }

  // Highlight numbers, currencies, hex/bin/oct, line refs, keywords, comments inside `rest`
  const tokenRegex = /(\/\/.*$)|(@\d+\b)|([$€£¥₹₩₿]?\d[\d,_.]*(?:k|K|M|B)?%?|\b0[xbo][0-9a-fA-F_]+\b)|(\b(?:in|to|as|of|sum|total|avg|mean|count|prev|now|today|from|line|hex|bin|oct|dec|unix|epoch|unix_ms|epoch_ms|mod|xor)\b)|(<<|>>|[+\-*/^=()&|]+)/gi;
  let out = '';
  let lastIdx = 0;

  for (const m of rest.matchAll(tokenRegex)) {
    if (m.index > lastIdx) {
      out += escapeHtml(rest.slice(lastIdx, m.index));
    }
    const text = m[0];
    if (m[1]) out += `<span class="tok-comment">${escapeHtml(text)}</span>`;
    else if (m[2] || m[4]) out += `<span class="tok-kw">${escapeHtml(text)}</span>`;
    else if (m[3]) out += `<span class="tok-num">${escapeHtml(text)}</span>`;
    else if (m[5]) out += `<span class="tok-op">${escapeHtml(text)}</span>`;
    else out += escapeHtml(text);
    lastIdx = m.index + text.length;
  }
  if (lastIdx < rest.length) {
    out += escapeHtml(rest.slice(lastIdx));
  }

  return prefixHtml + out;
}

/* Pixel-Accurate Line Height Measurement */
function measureLineHeights(rawLines) {
  const width = editorInput.clientWidth;
  if (!width) return rawLines.map(() => 26);

  editorMirror.style.width = `${width}px`;
  const heights = [];
  for (let i = 0; i < rawLines.length; i++) {
    editorMirror.textContent = rawLines[i] || ' ';
    const h = Math.max(26, editorMirror.offsetHeight);
    heights.push(h);
  }
  return heights;
}

/* Active Cursor Line, Selection Sum, Dependencies & Number Detection */
function clearDependencyHighlights() {
  const lnRows = lineNumbers.children;
  const gtRows = gutterPane.children;
  for (let i = 0; i < lnRows.length; i++) {
    lnRows[i]?.classList.remove('dep-source', 'dep-target');
    gtRows[i]?.classList.remove('dep-source', 'dep-target');
  }
  varsBar.querySelectorAll('.var-chip').forEach((c) => c.classList.remove('dep-active'));
}

function applyDependencyHighlights(focusIdx) {
  clearDependencyHighlights();
  const lnRows = lineNumbers.children;
  const gtRows = gutterPane.children;
  const chips = varsBar.querySelectorAll('.var-chip');

  const lineRes = lastEval?.lines?.[focusIdx];
  if (!lineRes) return;

  const sourceLineNums = new Set(lineRes.refLines || []);
  const activeDeps = new Set(lineRes.deps || []);
  for (const dep of activeDeps) {
    const defLine = lastEval?.varDefLines?.[dep];
    if (defLine) sourceLineNums.add(defLine);
  }

  for (const lnNum of sourceLineNums) {
    const idx = lnNum - 1;
    if (idx !== focusIdx && idx >= 0 && idx < lnRows.length) {
      lnRows[idx]?.classList.add('dep-source');
      gtRows[idx]?.classList.add('dep-source');
    }
  }

  if (activeDeps.size > 0) {
    chips.forEach((chip) => {
      if (activeDeps.has(chip.dataset.varName)) {
        chip.classList.add('dep-active');
      }
    });
  }
}

function highlightVarDependents(varName) {
  clearDependencyHighlights();
  if (!lastEval || !varName) return;
  const lnRows = lineNumbers.children;
  const gtRows = gutterPane.children;

  const defLine = lastEval.varDefLines?.[varName];
  if (defLine) {
    const defIdx = defLine - 1;
    lnRows[defIdx]?.classList.add('dep-source');
    gtRows[defIdx]?.classList.add('dep-source');
  }
  lastEval.lines.forEach((lr, idx) => {
    if (lr.deps?.includes(varName)) {
      lnRows[idx]?.classList.add('dep-target');
      gtRows[idx]?.classList.add('dep-target');
    }
  });
  varsBar.querySelectorAll('.var-chip').forEach((c) => {
    if (c.dataset.varName === varName) c.classList.add('dep-active');
  });
}

function updateCursorContext() {
  const pos = editorInput.selectionStart || 0;
  const endPos = editorInput.selectionEnd ?? pos;
  const textBefore = editorInput.value.slice(0, pos);
  activeLineIdx = textBefore.split('\n').length - 1;
  const endLineIdx = editorInput.value.slice(0, endPos).split('\n').length - 1;

  // Detect number token touching cursor for live scrubbing
  const text = editorInput.value;
  const lineStart = text.lastIndexOf('\n', pos - 1) + 1;
  let lineEnd = text.indexOf('\n', pos);
  if (lineEnd === -1) lineEnd = text.length;
  const lineText = text.slice(lineStart, lineEnd);
  const relPos = pos - lineStart;

  activeNumberToken = findNumberAt(lineText, relPos, lineStart);
  if (activeNumberToken) {
    scrubBar.style.display = 'inline-flex';
    scrubDrag.textContent = activeNumberToken.display;
    const showTenths = activeNumberToken.hasDecimal || Math.abs(activeNumberToken.value) < 10;
    scrubBar.classList.toggle('show-tenths', showTenths);
  } else {
    scrubBar.style.display = 'none';
  }

  // Highlight active row classes cleanly without full re-render if lines haven't changed
  const lnRows = lineNumbers.children;
  const hlRows = editorHighlight.children;
  const gtRows = gutterPane.children;
  for (let i = 0; i < hlRows.length; i++) {
    const isAct = i === activeLineIdx;
    lnRows[i]?.classList.toggle('active', isAct);
    hlRows[i]?.classList.toggle('active', isAct);
    gtRows[i]?.classList.toggle('active', isAct);
  }

  applyDependencyHighlights(hoveredLineIdx !== null ? hoveredLineIdx : activeLineIdx);

  // Live selection sum in status bar when spanning multiple lines
  if (lastEval && pos !== endPos && endLineIdx > activeLineIdx) {
    const summary = summarizeLineRange(lastEval.lines.slice(activeLineIdx, endLineIdx + 1));
    if (summary) {
      statActiveSum.classList.add('sel-sum');
      statActiveSum.innerHTML = `Sel ∑: <strong>${escapeHtml(summary.sum)}</strong> (${summary.count} · avg ${escapeHtml(summary.avg)})`;
      return;
    }
  }
  statActiveSum.classList.remove('sel-sum');
  renderStatusActiveFallback(lastEval);
}

function findNumberAt(lineText, relPos, lineOffset) {
  // Match numeric values (ignore @N line refs and 10:50 time parts? allow tweaking regular numbers)
  const regex = /(?<![A-Za-z_@:])(-?\d[\d,]*(?:\.\d+)?)(k|K|M|B)?/g;
  for (const m of lineText.matchAll(regex)) {
    const start = m.index;
    const end = start + m[0].length;
    if (relPos >= start && relPos <= end) {
      const cleanNum = parseFloat(m[1].replace(/,/g, ''));
      if (Number.isNaN(cleanNum)) continue;
      return {
        start: lineOffset + start,
        end: lineOffset + end,
        numStart: lineOffset + start,
        numEnd: lineOffset + start + m[1].length,
        value: cleanNum,
        suffix: m[2] || '',
        display: m[0],
        hasDecimal: m[1].includes('.'),
      };
    }
  }
  return null;
}

function nudgeActiveNumber(delta) {
  if (!activeNumberToken) return;
  const { numStart, numEnd, value, hasDecimal } = activeNumberToken;
  let nextVal = value + delta;
  if (hasDecimal || Math.abs(delta) < 1) {
    nextVal = Math.round(nextVal * 100) / 100;
  } else {
    nextVal = Math.round(nextVal);
  }
  const replacement = String(nextVal);
  const oldText = editorInput.value;
  const newText = oldText.slice(0, numStart) + replacement + oldText.slice(numEnd);

  const cursorTarget = numStart + replacement.length;
  editorInput.value = newText;
  editorInput.setSelectionRange(cursorTarget, cursorTarget);
  handleEditorInput(false);
}

/* Main Render Pipeline */
function renderTabs() {
  tabsStrip.innerHTML = '';
  for (const sheet of state.sheets) {
    const btn = document.createElement('button');
    btn.className = `tab-btn${sheet.id === state.activeId ? ' active' : ''}`;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', sheet.id === state.activeId ? 'true' : 'false');
    btn.title = 'Click to switch · Double-click to rename';

    const dot = document.createElement('span');
    dot.className = 'tab-dot';
    btn.appendChild(dot);

    const label = document.createElement('span');
    label.textContent = sheet.title;
    btn.appendChild(label);

    if (state.sheets.length > 1) {
      const close = document.createElement('span');
      close.className = 'tab-close';
      close.textContent = '×';
      close.title = 'Close sheet';
      close.addEventListener('click', (e) => {
        e.stopPropagation();
        closeSheet(sheet.id);
      });
      btn.appendChild(close);
    }

    btn.addEventListener('click', () => switchSheet(sheet.id));
    btn.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'tab-rename-input';
      input.value = sheet.title;
      label.replaceWith(input);
      input.focus();
      input.select();

      let done = false;
      const commit = (save) => {
        if (done) return;
        done = true;
        const next = input.value.trim();
        if (save && next) {
          sheet.title = next;
          saveState();
        }
        renderTabs();
        editorInput.focus();
      };
      input.addEventListener('keydown', (ke) => {
        if (ke.key === 'Enter') {
          ke.preventDefault();
          commit(true);
        } else if (ke.key === 'Escape') {
          ke.preventDefault();
          commit(false);
        }
      });
      input.addEventListener('blur', () => commit(true));
      input.addEventListener('click', (ce) => ce.stopPropagation());
    });

    tabsStrip.appendChild(btn);
  }
}

function renderSheet() {
  const sheet = getActiveSheet();
  getHistory(sheet);
  if (editorInput.value !== sheet.content) {
    editorInput.value = sheet.content;
  }

  lastEval = evaluateDocument(sheet.content);
  const rawLines = sheet.content.split(/\r?\n/);

  // Auto-size textarea height first so clientWidth is settled
  editorInput.style.height = 'auto';
  const heights = measureLineHeights(rawLines);
  const totalHeight = Math.max(460, heights.reduce((a, b) => a + b, 0) + 40);
  editorInput.style.height = `${totalHeight}px`;

  // Render line numbers, highlight lines, and result gutter rows
  const lnFrag = document.createDocumentFragment();
  const hlFrag = document.createDocumentFragment();
  const gtFrag = document.createDocumentFragment();

  for (let i = 0; i < rawLines.length; i++) {
    const lineRes = lastEval.lines[i];
    const h = heights[i] || 26;
    const isAct = i === activeLineIdx;

    // Line number cell
    const ln = document.createElement('div');
    ln.className = `ln-row${isAct ? ' active' : ''}`;
    ln.style.height = `${h}px`;
    ln.textContent = String(i + 1);
    ln.title = `Click to insert @${i + 1}`;
    ln.addEventListener('mousedown', (e) => {
      e.preventDefault();
      insertAtCursor(`@${i + 1}`);
    });
    lnFrag.appendChild(ln);

    // Syntax highlighted line
    const hl = document.createElement('span');
    hl.className = `hl-line${isAct ? ' active' : ''}`;
    hl.style.minHeight = `${h}px`;
    hl.innerHTML = highlightLineTokens(rawLines[i], lineRes);
    hlFrag.appendChild(hl);

    // Result gutter row
    const gt = document.createElement('div');
    gt.className = `gutter-row${isAct ? ' active' : ''}`;
    gt.style.height = `${h}px`;
    gt.addEventListener('mouseenter', () => {
      hoveredLineIdx = i;
      applyDependencyHighlights(i);
    });
    gt.addEventListener('mouseleave', () => {
      hoveredLineIdx = null;
      applyDependencyHighlights(activeLineIdx);
    });

    if (lineRes?.kind === 'divider') {
      const divRule = document.createElement('div');
      divRule.className = 'gutter-divider';
      gt.appendChild(divRule);
    } else if (lineRes?.kind === 'heading' && lineRes.subtotal) {
      const sub = document.createElement('button');
      sub.type = 'button';
      sub.className = 'gutter-heading-sub';
      sub.textContent = `∑ ${lineRes.subtotal}`;
      sub.title = 'Click to copy section subtotal';
      sub.addEventListener('click', () => {
        copyText(lineRes.subtotal);
        sub.classList.add('copied');
        showToast(`Copied ${lineRes.subtotal}`);
        setTimeout(() => sub.classList.remove('copied'), 750);
      });
      gt.appendChild(sub);
    } else if (lineRes?.formatted) {
      const pill = document.createElement('button');
      pill.type = 'button';
      const isConv = lineRes.badge === '→';
      const isAgg = lineRes.kind === 'aggregate';
      const isErr = lineRes.kind === 'error';
      pill.className = `result-pill${isAgg ? ' kind-aggregate' : isConv ? ' kind-convert' : isErr ? ' kind-error' : ''}`;

      const badgeSpan = document.createElement('span');
      badgeSpan.className = 'pill-badge';
      badgeSpan.textContent = isErr ? '⚠' : lineRes.badge || '=';
      pill.appendChild(badgeSpan);

      const textSpan = document.createElement('span');
      textSpan.className = 'pill-text';
      textSpan.textContent = lineRes.formatted;
      pill.appendChild(textSpan);

      if (!isErr) {
        pill.title = 'Click to copy · Shift+Click to reference in editor';
        pill.addEventListener('click', (e) => {
          if (e.shiftKey) {
            const ref = lineRes.varName || `@${lineRes.lineNumber}`;
            insertAtCursor(ref);
          } else {
            copyText(lineRes.formatted);
            pill.classList.add('copied');
            showToast(`Copied ${lineRes.formatted}`);
            setTimeout(() => pill.classList.remove('copied'), 750);
          }
        });
      }
      gt.appendChild(pill);
    }

    gtFrag.appendChild(gt);
  }

  lineNumbers.replaceChildren(lnFrag);
  editorHighlight.replaceChildren(hlFrag);
  gutterPane.replaceChildren(gtFrag);

  renderVariablesBar(lastEval.variables);
  renderStatusStats(lastEval);
  updateCursorContext();
}

function renderVariablesBar(vars) {
  const entries = Object.entries(vars || {});
  varsBar.innerHTML = '<span class="vars-label">Vars</span>';
  if (entries.length === 0) {
    const empty = document.createElement('span');
    empty.style.fontSize = '11.5px';
    empty.style.color = 'var(--text-muted)';
    empty.innerHTML = 'Define variables like <code>rate = $3/M</code> — click any chip to insert';
    varsBar.appendChild(empty);
    return;
  }

  for (const [name, val] of entries) {
    const formattedVal = formatValue(val);
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'var-chip';
    chip.dataset.varName = name;
    chip.title = `Click to insert "${name}" · Shift+Click to copy ${formattedVal}`;
    chip.innerHTML = `<strong>${escapeHtml(name)}</strong><span>${escapeHtml(formattedVal)}</span>`;
    chip.addEventListener('mouseenter', () => highlightVarDependents(name));
    chip.addEventListener('mouseleave', () => applyDependencyHighlights(activeLineIdx));
    chip.addEventListener('mousedown', (e) => {
      e.preventDefault();
      if (e.shiftKey) {
        copyText(formattedVal);
        showToast(`Copied ${formattedVal}`);
      } else {
        insertAtCursor(name);
      }
    });
    varsBar.appendChild(chip);
  }
}

function renderStatusActiveFallback(docEval) {
  if (!docEval) {
    statActiveSum.textContent = '';
    return;
  }
  const lastAgg = [...docEval.lines].reverse().find((l) => l.kind === 'aggregate' && l.formatted);
  const lastResult = [...docEval.lines].reverse().find((l) => l.value && l.formatted);
  if (lastAgg) {
    statActiveSum.innerHTML = `Last ∑: <strong>${escapeHtml(lastAgg.formatted)}</strong>`;
  } else if (lastResult) {
    statActiveSum.innerHTML = `Last: <strong>${escapeHtml(lastResult.formatted)}</strong>`;
  } else {
    statActiveSum.textContent = '';
  }
}

function renderStatusStats(docEval) {
  const totalLines = docEval.lines.length;
  const varCount = Object.keys(docEval.variables).length;
  statLines.innerHTML = `<strong>${totalLines}</strong> lines`;
  statVars.innerHTML = `<strong>${varCount}</strong> vars`;
  renderStatusActiveFallback(docEval);
}

/* Editing & Sheet Operations */
function handleEditorInput(coalesce = true) {
  const sheet = getActiveSheet();
  sheet.content = editorInput.value;
  recordSnapshot(sheet, editorInput.value, editorInput.selectionStart ?? 0, editorInput.selectionEnd ?? 0, coalesce);
  saveState();
  renderSheet();
}

function insertAtCursor(text) {
  const start = editorInput.selectionStart ?? editorInput.value.length;
  const end = editorInput.selectionEnd ?? start;
  const val = editorInput.value;
  editorInput.value = val.slice(0, start) + text + val.slice(end);
  const nextPos = start + text.length;
  editorInput.focus();
  editorInput.setSelectionRange(nextPos, nextPos);
  handleEditorInput(false);
}

function insertSnippetLine(snippet) {
  const val = editorInput.value;
  const pos = editorInput.selectionStart ?? val.length;
  const lineStart = val.lastIndexOf('\n', pos - 1) + 1;
  const currentLine = val.slice(lineStart, val.indexOf('\n', pos) === -1 ? val.length : val.indexOf('\n', pos));
  if (currentLine.trim() === '') {
    insertAtCursor(snippet);
  } else {
    const prefix = val.endsWith('\n') ? '' : '\n';
    editorInput.setSelectionRange(val.length, val.length);
    insertAtCursor(prefix + snippet);
  }
}

function createSheet(title = null, content = '') {
  const idx = state.sheets.length + 1;
  const id = 'sheet-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
  state.sheets.push({
    id,
    title: title || `Sheet ${idx}`,
    content,
  });
  state.activeId = id;
  saveState();
  renderTabs();
  renderSheet();
  editorInput.focus();
}

function switchSheet(id) {
  if (state.activeId === id) return;
  state.activeId = id;
  saveState();
  renderTabs();
  renderSheet();
}

function closeSheet(id) {
  if (state.sheets.length <= 1) return;
  const idx = state.sheets.findIndex((s) => s.id === id);
  state.sheets.splice(idx, 1);
  if (state.activeId === id) {
    state.activeId = state.sheets[Math.max(0, idx - 1)].id;
  }
  saveState();
  renderTabs();
  renderSheet();
}

/* Export & Share */
async function copyText(str) {
  try {
    await navigator.clipboard.writeText(str);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = str;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

function buildAnnotatedText() {
  if (!lastEval) return editorInput.value;
  const maxLen = Math.min(
    46,
    Math.max(18, ...lastEval.lines.filter((l) => l.formatted).map((l) => l.raw.length))
  );
  return lastEval.lines
    .map((l) => {
      if (!l.formatted) return l.raw;
      const pad = ' '.repeat(Math.max(2, maxLen - l.raw.length + 2));
      return `${l.raw}${pad}// ${l.badge || '='} ${l.formatted}`;
    })
    .join('\n');
}

function buildMarkdownTable() {
  if (!lastEval) return '';
  const rows = ['| Expression | Result |', '| --- | ---: |'];
  for (const l of lastEval.lines) {
    if (!l.raw.trim()) continue;
    const expr = l.raw.replace(/\|/g, '\\|');
    const res = l.formatted ? l.formatted.replace(/\|/g, '\\|') : l.subtotal ? `∑ ${l.subtotal}` : '';
    rows.push(`| \`${expr}\` | ${res} |`);
  }
  return rows.join('\n');
}

/* Command Palette */
function openPalette() {
  paletteModal.classList.add('open');
  paletteInput.value = '';
  paletteIndex = 0;
  renderPalette('');
  paletteInput.focus();
}

function closePalette() {
  paletteModal.classList.remove('open');
  editorInput.focus();
}

function getPaletteActions() {
  const actions = [];
  for (const s of state.sheets) {
    actions.push({
      label: `Switch to: ${s.title}`,
      hint: 'Sheet',
      run: () => switchSheet(s.id),
    });
  }
  actions.push({
    label: 'New Blank Sheet',
    hint: 'Action',
    run: () => createSheet(),
  });
  actions.push({
    label: 'Duplicate Active Sheet',
    hint: 'Action',
    run: () => {
      const cur = getActiveSheet();
      createSheet(`${cur.title} (Copy)`, cur.content);
    },
  });
  for (const [key, tpl] of Object.entries(TEMPLATES)) {
    actions.push({
      label: `Open Template: ${tpl.title}`,
      hint: 'Template',
      run: () => createSheet(tpl.title, tpl.content),
    });
  }
  actions.push({
    label: 'Copy Sheet with // Results',
    hint: 'Export',
    run: () => {
      copyText(buildAnnotatedText());
      showToast('Copied annotated sheet');
    },
  });
  actions.push({
    label: 'Copy as Markdown Table',
    hint: 'Export',
    run: () => {
      copyText(buildMarkdownTable());
      showToast('Copied Markdown table');
    },
  });
  actions.push({
    label: 'Toggle Graphite / Paper Theme',
    hint: 'Theme',
    run: () => toggleTheme(),
  });
  actions.push({
    label: 'Toggle Cheat Sheet Drawer',
    hint: 'Help',
    run: () => refDrawer.classList.toggle('open'),
  });
  actions.push({
    label: 'Toggle // Comment on Active Line(s)',
    hint: '⌘/',
    run: () => toggleCommentLines(),
  });
  actions.push({
    label: 'Clear Current Sheet',
    hint: 'Reset',
    run: () => {
      const sheet = getActiveSheet();
      sheet.content = '';
      editorInput.value = '';
      handleEditorInput(false);
      showToast('Cleared sheet (⌘Z to undo)');
    },
  });
  actions.push({
    label: 'Restore Default Demo Sheets',
    hint: 'Reset',
    run: () => {
      state = structuredClone(DEFAULT_STATE);
      saveState();
      renderTabs();
      renderSheet();
      showToast('Restored default demo sheets');
    },
  });
  return actions;
}

function toggleCommentLines() {
  const val = editorInput.value;
  const start = editorInput.selectionStart ?? 0;
  const end = editorInput.selectionEnd ?? start;
  const blockStart = val.lastIndexOf('\n', start - 1) + 1;
  let blockEnd = val.indexOf('\n', end);
  if (blockEnd === -1) blockEnd = val.length;

  const lines = val.slice(blockStart, blockEnd).split('\n');
  const nonEmpty = lines.filter((l) => l.trim().length > 0);
  const allCommented = nonEmpty.length > 0 && nonEmpty.every((l) => /^\s*\/\//.test(l));

  const nextLines = lines.map((l) => {
    if (!l.trim()) return l;
    if (allCommented) return l.replace(/^(\s*)\/\/\s?/, '$1');
    return l.replace(/^(\s*)/, '$1// ');
  });

  const replaced = nextLines.join('\n');
  editorInput.value = val.slice(0, blockStart) + replaced + val.slice(blockEnd);
  editorInput.setSelectionRange(blockStart, blockStart + replaced.length);
  handleEditorInput(false);
}

function renderPalette(query) {
  const q = query.trim().toLowerCase();
  paletteItems = getPaletteActions().filter(
    (a) => !q || a.label.toLowerCase().includes(q) || a.hint.toLowerCase().includes(q)
  );
  if (paletteIndex >= paletteItems.length) paletteIndex = 0;

  paletteList.innerHTML = '';
  paletteItems.forEach((item, idx) => {
    const btn = document.createElement('button');
    btn.className = `palette-item${idx === paletteIndex ? ' selected' : ''}`;
    btn.innerHTML = `<span>${escapeHtml(item.label)}</span><small>${escapeHtml(item.hint)}</small>`;
    btn.addEventListener('click', () => {
      closePalette();
      item.run();
    });
    paletteList.appendChild(btn);
  });
}

/* Event Bindings */
editorInput.addEventListener('input', () => handleEditorInput(true));
editorInput.addEventListener('click', updateCursorContext);
editorInput.addEventListener('mouseup', updateCursorContext);
editorInput.addEventListener('keyup', updateCursorContext);
document.addEventListener('selectionchange', () => {
  if (document.activeElement === editorInput) updateCursorContext();
});

editorInput.addEventListener('keydown', (e) => {
  // Undo / Redo preserving programmatic edits (nudge, snippets, tab)
  if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    applyUndoRedo(e.shiftKey);
    return;
  }
  if ((e.ctrlKey && !e.metaKey) && e.key.toLowerCase() === 'y') {
    e.preventDefault();
    applyUndoRedo(true);
    return;
  }

  // Cmd/Ctrl+Enter copies the active line's result (or section subtotal)
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
    const lineRes = lastEval?.lines?.[activeLineIdx];
    const textToCopy = lineRes?.kind === 'heading' ? lineRes.subtotal : lineRes?.kind !== 'error' ? lineRes?.formatted : '';
    if (textToCopy) {
      e.preventDefault();
      copyText(textToCopy);
      const pill = gutterPane.children[activeLineIdx]?.querySelector('.result-pill, .gutter-heading-sub');
      if (pill) {
        pill.classList.add('copied');
        setTimeout(() => pill.classList.remove('copied'), 750);
      }
      showToast(`Copied ${textToCopy}`);
      return;
    }
  }

  // Cmd/Ctrl+/ toggles // comments on active/selected lines
  if ((e.metaKey || e.ctrlKey) && e.key === '/') {
    e.preventDefault();
    toggleCommentLines();
    return;
  }

  // Tab inserts 2 spaces
  if (e.key === 'Tab') {
    e.preventDefault();
    insertAtCursor('  ');
    return;
  }

  // Nudge number under cursor: Alt+ArrowUp/Down or Ctrl+Shift+ArrowUp/Down
  if ((e.altKey || (e.ctrlKey && e.shiftKey)) && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    if (activeNumberToken) {
      e.preventDefault();
      const base = e.shiftKey && e.altKey ? 10 : 1;
      nudgeActiveNumber(e.key === 'ArrowUp' ? base : -base);
    }
  }
});

// Scrub bar buttons, drag & wheel
scrubDrag.addEventListener('wheel', (e) => {
  if (!activeNumberToken) return;
  e.preventDefault();
  const dir = e.deltaY < 0 || e.deltaX > 0 ? 1 : -1;
  const mult = e.shiftKey ? 10 : e.altKey || activeNumberToken.hasDecimal ? 0.1 : 1;
  nudgeActiveNumber(dir * mult);
}, { passive: false });

// Scrub bar buttons & drag
scrubBar.querySelectorAll('.scrub-step').forEach((btn) => {
  btn.addEventListener('mousedown', (e) => {
    e.preventDefault();
    nudgeActiveNumber(Number(btn.dataset.delta));
  });
});

let draggingScrub = false;
let scrubStartX = 0;
let scrubAccum = 0;
scrubDrag.addEventListener('mousedown', (e) => {
  if (!activeNumberToken) return;
  e.preventDefault();
  draggingScrub = true;
  scrubStartX = e.clientX;
  scrubAccum = 0;
});
window.addEventListener('mousemove', (e) => {
  if (!draggingScrub) return;
  const dx = e.clientX - scrubStartX;
  const steps = Math.trunc(dx / 8);
  if (steps !== scrubAccum) {
    const diff = steps - scrubAccum;
    scrubAccum = steps;
    const mult = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
    nudgeActiveNumber(diff * mult);
  }
});
window.addEventListener('mouseup', () => {
  draggingScrub = false;
});

// Topbar buttons & menus
newSheetBtn.addEventListener('click', () => createSheet());
themeToggleBtn.addEventListener('click', toggleTheme);
refToggleBtn.addEventListener('click', () => refDrawer.classList.toggle('open'));
refCloseBtn.addEventListener('click', () => refDrawer.classList.remove('open'));
cmdBtn.addEventListener('click', openPalette);

function closeMenus() {
  templatesMenu.classList.remove('open');
  exportMenu.classList.remove('open');
}

templatesBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  exportMenu.classList.remove('open');
  templatesMenu.classList.toggle('open');
});

exportBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  templatesMenu.classList.remove('open');
  exportMenu.classList.toggle('open');
});

document.addEventListener('click', closeMenus);

templatesMenu.querySelectorAll('[data-template]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tpl = TEMPLATES[btn.dataset.template];
    if (tpl) createSheet(tpl.title, tpl.content);
    closeMenus();
  });
});

copyAnnotatedBtn.addEventListener('click', () => {
  copyText(buildAnnotatedText());
  showToast('Copied sheet with // results');
  closeMenus();
});

copyMarkdownBtn.addEventListener('click', () => {
  copyText(buildMarkdownTable());
  showToast('Copied Markdown table');
  closeMenus();
});

copyLinkBtn.addEventListener('click', () => {
  const sheet = getActiveSheet();
  const payload = JSON.stringify({ title: sheet.title, content: sheet.content });
  const encoded = encodeBase64Utf8(payload);
  const url = `${window.location.origin}${window.location.pathname}#s=${encoded}`;
  copyText(url);
  showToast('Copied shareable URL');
  closeMenus();
});

downloadTxtBtn.addEventListener('click', () => {
  const sheet = getActiveSheet();
  const blob = new Blob([buildAnnotatedText()], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${sheet.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.txt`;
  a.click();
  URL.revokeObjectURL(a.href);
  closeMenus();
});

// Cheat sheet snippet insertion
refDrawer.querySelectorAll('[data-insert]').forEach((btn) => {
  btn.addEventListener('click', () => insertSnippetLine(btn.dataset.insert));
});

// Global shortcuts & Palette navigation
window.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (paletteModal.classList.contains('open')) closePalette();
    else openPalette();
  }
  if (e.key === 'Escape') {
    if (paletteModal.classList.contains('open')) closePalette();
    else if (refDrawer.classList.contains('open')) refDrawer.classList.remove('open');
    closeMenus();
  }
});

paletteModal.addEventListener('click', (e) => {
  if (e.target === paletteModal) closePalette();
});

paletteInput.addEventListener('input', () => {
  paletteIndex = 0;
  renderPalette(paletteInput.value);
});

paletteInput.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    paletteIndex = (paletteIndex + 1) % Math.max(1, paletteItems.length);
    renderPalette(paletteInput.value);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    paletteIndex = (paletteIndex - 1 + Math.max(1, paletteItems.length)) % Math.max(1, paletteItems.length);
    renderPalette(paletteInput.value);
  } else if (e.key === 'Enter' && paletteItems[paletteIndex]) {
    e.preventDefault();
    const item = paletteItems[paletteIndex];
    closePalette();
    item.run();
  }
});

// Re-sync wrapped line heights on resize
const resizeObserver = new ResizeObserver(() => {
  renderSheet();
});
resizeObserver.observe(editorPane);

// Live refresh for sheets containing `now` every 15s (preserving caret/selection)
setInterval(() => {
  const sheet = getActiveSheet();
  if (/\bnow\b/i.test(sheet.content)) {
    const start = editorInput.selectionStart;
    const end = editorInput.selectionEnd;
    renderSheet();
    if (document.activeElement === editorInput) {
      editorInput.setSelectionRange(start, end);
    }
  }
}, 15000);

// Initialize
try {
  const savedTheme = localStorage.getItem(THEME_KEY);
  if (savedTheme) applyTheme(savedTheme);
} catch {}

renderTabs();
renderSheet();
