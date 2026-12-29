/*
 * LectureMate core logic (pure functions, no DOM).
 * Used by the browser app (window.LM.core) and by tests/test-core.js in Node.
 */
(function (root) {
  'use strict';

  // ---- Voice command patterns -------------------------------------------
  // Add or remove phrases here. Each entry is a regex source string.
  // Roman/English: "note it", "note kro", "note karo", "note kardo"
  // Urdu script:   "نوٹ کرو", "نوٹ کر دو", "نوٹ کر لو", "نوٹ کریں", "نوٹ اِٹ", "نوٹ اٹ"
  const COMMAND_SOURCES = [
    '(?<![A-Za-z])note\\s*it(?![A-Za-z])',
    '(?<![A-Za-z])note\\s*(?:kar|kr)\\s*(?:o|do)(?![A-Za-z])',
    'نوٹ\\s*(?:[کك]ر\\s*(?:و|دو|لو|[یي]ں)|ا[\\u0650\\u0656]?ٹ|ایٹ|it)'
  ];
  const COMMAND_RE_SOURCE = '(?:' + COMMAND_SOURCES.join('|') + ')';

  function commandRegex() {
    return new RegExp(COMMAND_RE_SOURCE, 'giu');
  }

  // Splits recognized text into plain text parts and command parts.
  // Returns: [{type:'text'|'command', text}] — text is never altered.
  function splitAtCommands(text) {
    const re = commandRegex();
    const parts = [];
    let last = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      if (m.index > last) parts.push({ type: 'text', text: text.slice(last, m.index) });
      parts.push({ type: 'command', text: m[0] });
      last = m.index + m[0].length;
    }
    if (last < text.length) parts.push({ type: 'text', text: text.slice(last) });
    return parts;
  }

  // Only collapses whitespace and trims. Words are never changed.
  function clean(s) {
    return String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  }

  // Joins two verbatim fragments with a single space.
  function join(a, b) {
    a = clean(a); b = clean(b);
    if (!a) return b;
    if (!b) return a;
    return a + ' ' + b;
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Groups notes under their sections. Notes pointing to a missing
  // section fall back to the first section so nothing is hidden.
  function groupNotes(lec) {
    const fallback = lec.sections[0] ? lec.sections[0].id : null;
    const known = new Set(lec.sections.map(s => s.id));
    return lec.sections.map(sec => ({
      section: sec,
      notes: lec.notes.filter(n => (known.has(n.sectionId) ? n.sectionId : fallback) === sec.id)
    }));
  }

  function fmtDate(ts) {
    try { return new Date(ts).toLocaleString(); } catch (e) { return String(ts); }
  }

  function buildTxt(lec) {
    const out = [];
    out.push(lec.title);
    out.push('Date: ' + fmtDate(lec.createdAt));
    out.push('');
    for (const g of groupNotes(lec)) {
      out.push('## ' + g.section.title);
      g.notes.forEach((n, i) => out.push((i + 1) + '. ' + n.text));
      out.push('');
    }
    out.push('--- Full verbatim transcript ---');
    out.push(lec.transcript || '');
    return out.join('\n');
  }

  // Printable HTML used for PDF export (opened in a hidden frame and printed
  // with "Save as PDF"). dir="auto" lets Urdu and English lines each align
  // correctly. Urdu glyphs need an Urdu-capable font on the phone.
  function buildPrintHtml(lec) {
    const groups = groupNotes(lec).map(g => {
      const items = g.notes.map(n => '<li dir="auto">' + escapeHtml(n.text) + '</li>').join('');
      return '<h2 dir="auto">' + escapeHtml(g.section.title) + '</h2>' +
             (items ? '<ol>' + items + '</ol>' : '<p class="empty">No notes in this section.</p>');
    }).join('');
    return '<!DOCTYPE html><html><head><meta charset="utf-8">' +
      '<title>' + escapeHtml(lec.title) + '</title>' +
      '<style>' +
      'body{font-family:"Noto Nastaliq Urdu","Noto Sans Arabic",Arial,sans-serif;color:#111;margin:18px;line-height:1.9;font-size:15px}' +
      'h1{font-family:Arial,sans-serif;font-size:20px;margin:0 0 4px}' +
      '.meta{font-family:Arial,sans-serif;font-size:12px;color:#555;margin-bottom:14px}' +
      'h2{font-family:Arial,sans-serif;font-size:16px;border-bottom:1px solid #999;margin-top:18px}' +
      'li{margin-bottom:8px;text-align:start}' +
      '.tr{white-space:pre-wrap;font-size:13px;border-top:2px solid #111;margin-top:24px;padding-top:10px}' +
      '.empty{color:#777;font-family:Arial,sans-serif;font-size:12px}' +
      '</style></head><body>' +
      '<h1>' + escapeHtml(lec.title) + '</h1>' +
      '<div class="meta">' + escapeHtml(fmtDate(lec.createdAt)) + '</div>' +
      groups +
      '<h2>Full verbatim transcript</h2>' +
      '<div class="tr" dir="auto">' + escapeHtml(lec.transcript || '') + '</div>' +
      '</body></html>';
  }

  const api = { COMMAND_SOURCES, splitAtCommands, clean, join, escapeHtml, groupNotes, buildTxt, buildPrintHtml };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LM = root.LM || {};
  root.LM.core = api;
})(typeof window !== 'undefined' ? window : globalThis);
