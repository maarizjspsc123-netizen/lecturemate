/* LectureMate Online - browser app logic (runs on the phone in Chrome). */
(function () {
  'use strict';

  const C = window.LM.core;
  const KEY = 'lecturemate.v1';
  const $ = (id) => document.getElementById(id);

  // ---------- State ----------
  let db = load();
  let rec = null;            // current SpeechRecognition instance
  let running = false;       // session started and not stopped
  let paused = false;        // paused by user
  let restartTimer = null;
  let retryDelay = 300;      // ms, grows on repeated failures, resets on speech
  let wakeLock = null;

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (d && Array.isArray(d.lectures)) return Object.assign({ activeId: null, lang: 'ur-PK' }, d);
    } catch (e) { /* ignore corrupt data */ }
    return { lectures: [], activeId: null, lang: 'ur-PK' };
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(db));
      $('lastSaved').textContent = 'Saved ' + new Date().toLocaleTimeString();
    } catch (e) {
      toast('Storage is full or blocked. Export your lectures as TXT now.');
    }
  }

  function active() { return db.lectures.find(l => l.id === db.activeId) || null; }

  // ---------- Lecture + section management ----------
  function newLecture(title) {
    const sec = { id: uid(), title: 'General' };
    const lec = {
      id: uid(),
      title: title || ('Lecture ' + new Date().toLocaleString()),
      createdAt: Date.now(), updatedAt: Date.now(),
      sections: [sec], currentSection: sec.id,
      notes: [], pending: '', transcript: ''
    };
    db.lectures.unshift(lec);
    db.activeId = lec.id;
    save();
    return lec;
  }

  function addSection() {
    const lec = active() || newLecture();
    const name = (prompt('Section name (for example: Chapter 2, Ohm\'s law):') || '').trim();
    if (!name) return;
    const sec = { id: uid(), title: name };
    lec.sections.push(sec);
    lec.currentSection = sec.id;   // following notes go into the new section
    save(); render();
  }

  // Adds verbatim text to the pending buffer (saved on the next "Note it").
  function addPending(lec, s) {
    const t = C.clean(s);
    if (t) lec.pending = C.join(lec.pending, t);
  }

  // Turns the pending buffer into a saved note. Returns true if a note was saved.
  function flush(lec, source) {
    const text = C.clean(lec.pending);
    lec.pending = '';
    if (!text) {
      if (source === 'button') toast('Nothing new to save yet');
      save(); render();
      return false;
    }
    lec.notes.push({ id: uid(), sectionId: lec.currentSection, text, ts: Date.now(), source });
    lec.updatedAt = Date.now();
    save(); render();
    toast('Note saved (' + (lec.notes.length) + ')');
    return true;
  }

  // ---------- Recognition ----------
  function speechClass() { return window.SpeechRecognition || window.webkitSpeechRecognition; }

  function startRec() {
    const SR = speechClass();
    if (!SR) { setMic('unsupported'); return; }
    clearTimeout(restartTimer);
    if (rec) return;
    rec = new SR();
    rec.lang = db.lang || 'ur-PK';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onstart = () => setMic('waiting');
    rec.onaudiostart = () => setMic('listening');
    rec.onresult = onResult;
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        running = false; setMic('denied'); releaseWake(); return;
      }
      if (e.error === 'network') setMic('network');
      // 'no-speech' and 'aborted' are normal; onend decides on restart.
    };
    rec.onend = () => {
      rec = null;
      if (!running) { if (micState !== 'denied') setMic('stopped'); return; }
      if (paused) { setMic('paused'); return; }
      if (document.visibilityState !== 'visible') { setMic('background'); return; }
      scheduleRestart();
    };
    try { rec.start(); }
    catch (e) { rec = null; scheduleRestart(); }
    render();
  }

  // Chrome ends recognition after silence or interruptions; restart it.
  function scheduleRestart() {
    setMic('reconnecting');
    clearTimeout(restartTimer);
    restartTimer = setTimeout(() => {
      if (running && !paused && !rec) startRec();
    }, retryDelay);
    retryDelay = Math.min(retryDelay * 1.5, 3000);
  }

  function stopRec() {
    clearTimeout(restartTimer);
    const r = rec;
    rec = null;
    if (r) {
      r.onend = null; r.onresult = null; r.onerror = null;
      try { r.stop(); } catch (e) { /* already stopped */ }
    }
  }

  function onResult(e) {
    retryDelay = 300;
    const lec = active();
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) {
        if (!lec) continue;
        const said = C.clean(r[0].transcript);
        if (!said) continue;
        // Full verbatim stream of everything the teacher said
        lec.transcript = C.join(lec.transcript, said);
        // Split at "Note it" commands: text before a command goes into that note
        for (const part of C.splitAtCommands(said)) {
          if (part.type === 'command') flush(lec, 'voice');
          else addPending(lec, part.text);
        }
        lec.updatedAt = Date.now();
        save();
      } else {
        interim += r[0].transcript;
      }
    }
    $('interim').textContent = interim;
    render(false);
  }

  // ---------- Controls ----------
  function startSession() {
    if (!speechClass()) { setMic('unsupported'); toast('Open this app in Chrome.'); return; }
    if (running) return;
    if (!active()) newLecture();
    running = true; paused = false; retryDelay = 300;
    takeWake();
    startRec();
    render();
  }

  function pauseSession() {
    if (!running) return;
    paused = true;
    stopRec();
    setMic('paused');
    render();
  }

  function resumeSession() {
    if (!running) { startSession(); return; }
    paused = false;
    startRec();
  }

  function stopSession() {
    running = false; paused = false;
    stopRec();
    const lec = active();
    if (lec) flush(lec, 'stop');   // never lose the last words
    releaseWake();
    setMic('stopped');
    render();
  }

  // Keep the screen on while listening; Android/Chrome may pause the mic otherwise.
  async function takeWake() {
    try {
      if ('wakeLock' in navigator && !wakeLock) {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; });
      }
    } catch (e) { /* not supported or denied: fine */ }
  }
  function releaseWake() {
    if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if (running && !paused) { takeWake(); if (!rec) startRec(); }
    } else {
      save();
    }
  });
  window.addEventListener('pagehide', save);
  window.addEventListener('beforeunload', save);

  // ---------- Mic status ----------
  const STATUS = {
    listening:    ['Mic active - listening', 'ok'],
    waiting:      ['Connected - waiting for audio', 'warn'],
    reconnecting: ['Reconnecting to microphone...', 'warn'],
    paused:       ['Paused', 'idle'],
    stopped:      ['Stopped', 'idle'],
    background:   ['Paused in background. Keep LectureMate in split screen, or return to it.', 'warn'],
    denied:       ['Microphone blocked. Allow microphone for this site in Chrome settings.', 'bad'],
    network:      ['Speech service unreachable. Urdu recognition needs internet.', 'bad'],
    unsupported:  ['Speech recognition not available here. Open this app in Chrome.', 'bad']
  };
  let micState = 'stopped';
  function setMic(state) {
    micState = state;
    const [text, cls] = STATUS[state] || STATUS.stopped;
    $('micStatus').textContent = text;
    $('micDot').className = 'dot ' + cls;
  }

  async function watchPermission() {
    try {
      const p = await navigator.permissions.query({ name: 'microphone' });
      const show = () => { $('permState').textContent = 'Mic permission: ' + p.state; };
      show(); p.onchange = show;
    } catch (e) { $('permState').textContent = 'Mic permission: check in Chrome settings'; }
  }

  // ---------- Rendering ----------
  function render(full = true) {
    const lec = active();
    const isRunning = running && !paused;
    $('btnStart').disabled = running;
    $('btnPause').disabled = !(running && !paused);
    $('btnResume').disabled = !(running && paused);
    $('btnStop').disabled = !running;
    $('btnNote').disabled = !lec;
    $('btnNote').classList.toggle('pulse', isRunning);
    $('recIndicator').hidden = !isRunning;

    if (!full) { $('pending').textContent = lec ? (lec.pending || '') : ''; return; }

    $('lectureTitle').textContent = lec ? lec.title : 'No lecture yet. Press Start.';
    $('pending').textContent = lec ? (lec.pending || '') : '';
    $('noteCount').textContent = lec ? (lec.notes.length + ' notes') : '';

    // Section selector
    const sel = $('sectionSelect');
    sel.innerHTML = '';
    if (lec) {
      for (const s of lec.sections) {
        const o = document.createElement('option');
        o.value = s.id; o.textContent = s.title;
        if (s.id === lec.currentSection) o.selected = true;
        sel.appendChild(o);
      }
    }
    sel.disabled = !lec;
    $('btnExportTxt').disabled = !lec;
    $('btnExportPdf').disabled = !lec;

    // Notes grouped by section
    const list = $('notesList');
    list.innerHTML = '';
    if (lec) {
      for (const g of C.groupNotes(lec)) {
        const h = document.createElement('h3');
        h.textContent = g.section.title;
        list.appendChild(h);
        if (!g.notes.length) {
          const p = document.createElement('p'); p.className = 'muted'; p.textContent = 'No notes in this section yet.';
          list.appendChild(p);
        }
        for (const n of g.notes) {
          const card = document.createElement('div');
          card.className = 'note';
          card.innerHTML = '<div class="note-text" dir="auto"></div>' +
            '<div class="note-meta"><span>' + new Date(n.ts).toLocaleTimeString() + (n.source === 'voice' ? ' - voice' : '') + '</span>' +
            '<span><button data-act="edit" data-id="' + n.id + '">Edit</button> ' +
            '<button data-act="del" data-id="' + n.id + '" class="danger">Delete</button></span></div>';
          card.querySelector('.note-text').textContent = n.text;
          list.appendChild(card);
        }
      }
    }

    renderHistory();
  }

  function renderHistory() {
    const ul = $('lecList');
    ul.innerHTML = '';
    if (!db.lectures.length) {
      ul.innerHTML = '<li class="muted">No lectures saved yet.</li>';
    }
    for (const l of db.lectures) {
      const li = document.createElement('li');
      li.className = 'lec' + (l.id === db.activeId ? ' current' : '');
      li.innerHTML = '<div class="lec-title"></div>' +
        '<div class="muted small">' + new Date(l.createdAt).toLocaleString() + ' - ' + l.notes.length + ' notes</div>' +
        '<div class="row-btns">' +
        '<button data-act="open" data-id="' + l.id + '">Open</button>' +
        '<button data-act="rename" data-id="' + l.id + '">Rename</button>' +
        '<button data-act="txt" data-id="' + l.id + '">TXT</button>' +
        '<button data-act="pdf" data-id="' + l.id + '">PDF</button>' +
        '<button data-act="delLec" data-id="' + l.id + '" class="danger">Delete</button></div>';
      li.querySelector('.lec-title').textContent = l.title;
      ul.appendChild(li);
    }
    $('langSelect').value = db.lang || 'ur-PK';
  }

  // ---------- Notes: edit / delete ----------
  let editingId = null;
  function openEdit(id) {
    const lec = active(); if (!lec) return;
    const n = lec.notes.find(x => x.id === id); if (!n) return;
    editingId = id;
    $('editText').value = n.text;
    $('editDlg').showModal();
  }
  function saveEdit() {
    const lec = active(); if (!lec) return;
    const n = lec.notes.find(x => x.id === editingId);
    if (n) { n.text = C.clean($('editText').value); lec.updatedAt = Date.now(); save(); render(); }
    $('editDlg').close();
  }

  // ---------- Export ----------
  function safeName(s) { return (s || 'lecture').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'lecture'; }

  function exportTxt(lec) {
    const blob = new Blob(['\ufeff' + C.buildTxt(lec)], { type: 'text/plain;charset=utf-8' });
    download(blob, safeName(lec.title) + '.txt');
  }

  function exportPdf(lec) {
    // Prints a hidden page; choose "Save as PDF" in the Android print dialog.
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
    f.onload = () => {
      try { f.contentWindow.focus(); f.contentWindow.print(); }
      catch (e) { toast('Could not open print dialog'); }
      setTimeout(() => f.remove(), 120000);
    };
    f.srcdoc = C.buildPrintHtml(lec);
    document.body.appendChild(f);
  }

  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  // ---------- Toast ----------
  let toastTimer = null;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }

  // ---------- Wiring ----------
  function showView(name) {
    for (const v of ['record', 'lectures', 'settings']) {
      $('view-' + v).hidden = v !== name;
      $('tab-' + v).classList.toggle('active', v === name);
    }
    render();
  }

  function bind() {
    $('tab-record').onclick = () => showView('record');
    $('tab-lectures').onclick = () => showView('lectures');
    $('tab-settings').onclick = () => showView('settings');

    $('btnStart').onclick = startSession;
    $('btnPause').onclick = pauseSession;
    $('btnResume').onclick = resumeSession;
    $('btnStop').onclick = stopSession;
    $('btnNote').onclick = () => { const lec = active(); if (lec) flush(lec, 'button'); };
    $('btnNewSection').onclick = addSection;
    $('sectionSelect').onchange = (e) => {
      const lec = active(); if (lec) { lec.currentSection = e.target.value; save(); render(); }
    };
    $('btnExportTxt').onclick = () => { const l = active(); if (l) exportTxt(l); };
    $('btnExportPdf').onclick = () => { const l = active(); if (l) exportPdf(l); };
    $('btnNewLecture').onclick = () => {
      if (running) { toast('Stop the current lecture first'); return; }
      const t = prompt('Lecture title (for example: iSkill Physics - Lecture 4):');
      if (t === null) return;
      newLecture(C.clean(t) || undefined); render();
    };

    $('notesList').onclick = (e) => {
      const b = e.target.closest('button[data-act]'); if (!b) return;
      const lec = active(); if (!lec) return;
      if (b.dataset.act === 'edit') openEdit(b.dataset.id);
      if (b.dataset.act === 'del' && confirm('Delete this note?')) {
        lec.notes = lec.notes.filter(n => n.id !== b.dataset.id); save(); render();
      }
    };

    $('lecList').onclick = (e) => {
      const b = e.target.closest('button[data-act]'); if (!b) return;
      const lec = db.lectures.find(l => l.id === b.dataset.id); if (!lec) return;
      const act = b.dataset.act;
      if (act === 'open') {
        if (running) { toast('Stop the current lecture first'); return; }
        db.activeId = lec.id; save(); showView('record');
      } else if (act === 'rename') {
        const t = prompt('New title:', lec.title);
        if (t && C.clean(t)) { lec.title = C.clean(t); save(); render(); }
      } else if (act === 'txt') exportTxt(lec);
      else if (act === 'pdf') exportPdf(lec);
      else if (act === 'delLec') {
        if (running && lec.id === db.activeId) { toast('Stop recording before deleting'); return; }
        if (confirm('Delete "' + lec.title + '" and all its notes? This cannot be undone.')) {
          db.lectures = db.lectures.filter(l => l.id !== lec.id);
          if (db.activeId === lec.id) db.activeId = db.lectures[0] ? db.lectures[0].id : null;
          save(); render();
        }
      }
    };

    $('langSelect').onchange = (e) => {
      db.lang = e.target.value; save();
      if (running && !paused) { stopRec(); startRec(); }   // apply language now
      toast('Language: ' + (db.lang === 'ur-PK' ? 'Urdu / Roman Urdu / mixed' : 'English'));
    };

    $('btnClearAll').onclick = () => {
      if (running) { toast('Stop recording first'); return; }
      if (confirm('Delete ALL lectures on this phone? Export first if needed.')) {
        db = { lectures: [], activeId: null, lang: db.lang }; save(); render();
      }
    };

    $('editSave').onclick = saveEdit;
    $('editCancel').onclick = () => $('editDlg').close();
  }

  // ---------- Start ----------
  function init() {
    bind();
    setMic('stopped');
    watchPermission();
    if (!speechClass()) setMic('unsupported');
    showView('record');
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./service-worker.js').catch(() => {});
    }
  }

  init();
})();
