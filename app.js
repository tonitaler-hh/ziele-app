'use strict';
/* Ziele-App V1 – eine Datei, kein Build. Aufbau:
   1 Konstanten · 2 Daten · 3 Drive-Sync · 4 Hilfen (Sheet, Toast) · 5 Screens · 6 Aktionen · 7 Start */

/* ───────── 1 Konstanten ───────── */
const CLIENT_ID = '845543626634-3pdpqcpit3idft6a97o67h2aam9rid1f.apps.googleusercontent.com';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER = 'Ziele-App', FILE = 'ziele-daten.json';
const LS_DATA = 'ziele.daten', LS_LINK = 'ziele.drive.verbunden', LS_SYNCED = 'ziele.drive.stand', LS_FILE = 'ziele.drive.dateiId';

const BEREICHE = ['Gesundheit und Körper', 'Selbstbild', 'Partnerschaft', 'Familie und Freunde', 'Arbeit', 'Finanzen',
  'Lernen und Wachsen', 'Freizeit und Abenteuer', 'Zuhause', 'Sinn und Beitrag'];
const SPANNUNG = ['Ruhe ↔ Tempo', 'Nähe ↔ Freiheit', 'Loslassen ↔ Halten', 'Planen ↔ Folgen'];
const FREI = 'Einfach so';
const KASSEN_THEMEN = ['Klar / Ruhig / Fokus', 'Liebe', 'Gesund / Fit', 'Finanzielle Freiheit', 'Körper / Geist / Seele', 'Female Networking'];
const STATUS = [['erledigt', 'Erledigt'], ['teilweise', 'Teilweise'], ['offen', 'Offen']];
const CHECK_TAGE = 28;

/* ───────── 2 Daten ───────── */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
const heute = () => new Date().toISOString().slice(0, 10);
const plusTage = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const datumKurz = iso => new Date(iso + 'T12:00:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });

function leer() {
  return {
    schemaVersion: 1, app: 'Ziele-App',
    vision: { text: 'Zeitmillionärin sein, die Zeit selbst besitzen.', satz: 'Ich lebe mein Leben mit vollem Herzen und fokussiert.' },
    fokus: { themaId: null, seit: null, naechsterCheck: null, checks: [] },
    aktivesJahr: 2027,
    jahre: [
      { jahr: 2027, wuensche: [], themen: [] },
      { jahr: 2026, kassensturz: true, punkte: [] }
    ],
    meta: { geaendert: new Date().toISOString(), leer: true }
  };
}
function neuesThema(name) {
  return { id: uid(), name, status: 'offen', hinweise: { zieht: false, feuer: false },
    gefuehl: { story: '', satz: '', zweiterSatz: '', zeile: '' }, ziele: [] };
}
function migrate(d) {
  const b = leer();
  d.vision = { ...b.vision, ...(d.vision || {}) };
  d.fokus = { ...b.fokus, ...(d.fokus || {}) };
  d.aktivesJahr = d.aktivesJahr || 2027;
  d.jahre = Array.isArray(d.jahre) ? d.jahre : b.jahre;
  if (!d.jahre.find(j => j.jahr === d.aktivesJahr)) d.jahre.unshift({ jahr: d.aktivesJahr, wuensche: [], themen: [] });
  if (!d.jahre.find(j => j.kassensturz)) d.jahre.push({ jahr: 2026, kassensturz: true, punkte: [] });
  d.jahre.forEach(j => {
    if (j.kassensturz) j.punkte = j.punkte || [];
    else {
      j.wuensche = j.wuensche || []; j.themen = j.themen || [];
      j.themen.forEach(t => {
        t.hinweise = { zieht: false, feuer: false, ...(t.hinweise || {}) };
        t.gefuehl = { story: '', satz: '', zweiterSatz: '', zeile: '', ...(t.gefuehl || {}) };
        t.ziele = t.ziele || [];
        t.ziele.forEach(z => { z.keyResults = z.keyResults || []; z.schritte = z.schritte || []; z.aufgabe = z.aufgabe || ''; z.system = z.system || ''; z.titel = z.titel || ''; });
      });
    }
  });
  d.meta = { ...b.meta, ...(d.meta || {}) };
  d.schemaVersion = 1;
  return d;
}
function laden() {
  try { const r = JSON.parse(localStorage.getItem(LS_DATA)); if (r && r.schemaVersion === 1) return migrate(r); } catch { /* leer starten */ }
  return leer();
}
let D = laden();
const UI = { impuls: { art: 'frei', name: FREI }, alle: false, auswahl: null, kThema: null, focus: null };

function save() {
  D.meta.geaendert = new Date().toISOString();
  D.meta.leer = false;
  localStorage.setItem(LS_DATA, JSON.stringify(D));
  Sync.schedule();
}
const jahr = () => D.jahre.find(j => j.jahr === D.aktivesJahr);
const kassen = () => D.jahre.find(j => j.kassensturz);
const thema = id => jahr().themen.find(t => t.id === id);
const fokusThema = () => (D.fokus.themaId ? thema(D.fokus.themaId) || null : null);
function ziel(t) {
  if (!t.ziele.length) t.ziele.push({ id: uid(), titel: '', keyResults: [], aufgabe: '', system: '', schritte: [] });
  return t.ziele[0];
}
const naechster = z => (z ? z.schritte.find(s => !s.erledigt && s.text.trim()) : null);
const zielSteht = t => { const z = t.ziele[0]; return !!(z && z.titel.trim() && z.schritte.some(s => s.text.trim())); };
const hatInhalt = t => { const z = t.ziele[0]; return !!(z && (z.titel || z.keyResults.length || z.schritte.length)) || !!(t.gefuehl.story || t.gefuehl.satz); };

/* ───────── 3 Drive-Sync ───────── */
const Sync = {
  token: null, exp: 0, fileId: localStorage.getItem(LS_FILE) || null, folderId: null, synced: false, timer: null,
  status: localStorage.getItem(LS_LINK) ? 'wartet' : 'lokal',
  linked: () => !!localStorage.getItem(LS_LINK),
  setStatus(s) { this.status = s; refreshChips(); },

  schedule() {
    if (!this.linked()) return;
    this.setStatus('wartet');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.push(), 1500);
  },
  getToken(interactive) {
    if (this.token && Date.now() < this.exp - 60000) return Promise.resolve(this.token);
    return new Promise((resolve, reject) => {
      if (!window.google?.accounts?.oauth2) return reject(new Error('Die Google-Anmeldung ist gerade nicht erreichbar (offline?).'));
      const tc = google.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID, scope: SCOPE,
        callback: r => {
          if (r.error) return reject(new Error(r.error));
          this.token = r.access_token; this.exp = Date.now() + (r.expires_in || 3600) * 1000; resolve(this.token);
        },
        error_callback: e => reject(new Error(e.type || 'abgebrochen'))
      });
      tc.requestAccessToken({ prompt: this.linked() ? '' : 'select_account' });
    });
  },
  async call(url, opts = {}) {
    const res = await fetch(url, { ...opts, headers: { Authorization: 'Bearer ' + this.token, ...(opts.headers || {}) } });
    if (res.status === 401) { this.token = null; throw new Error('Anmeldung abgelaufen'); }
    if (!res.ok) { const e = new Error(res.status + ' ' + (await res.text()).slice(0, 200)); e.status = res.status; throw e; }
    return res;
  },
  async find(q) {
    const r = await this.call(`${API}/files?q=${encodeURIComponent(q + ' and trashed=false')}&fields=files(id)&spaces=drive`);
    return (await r.json()).files[0] || null;
  },
  async create(meta) {
    const r = await this.call(`${API}/files?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(meta) });
    return (await r.json()).id;
  },
  async ensureFile() {
    if (this.fileId) return this.fileId;
    let folder = await this.find(`name='${FOLDER}' and mimeType='application/vnd.google-apps.folder'`);
    const folderId = folder ? folder.id : await this.create({ name: FOLDER, mimeType: 'application/vnd.google-apps.folder' });
    const f = await this.find(`name='${FILE}' and '${folderId}' in parents`);
    this.fileId = f ? f.id : await this.create({ name: FILE, parents: [folderId], mimeType: 'application/json' });
    localStorage.setItem(LS_FILE, this.fileId);
    return this.fileId;
  },
  async read() {
    try {
      const r = await this.call(`${API}/files/${this.fileId}?alt=media`);
      const t = await r.text();
      return t.trim() ? JSON.parse(t) : null;
    } catch (e) {
      if (e.status === 404) { this.fileId = null; localStorage.removeItem(LS_FILE); await this.ensureFile(); return null; }
      if (e instanceof SyntaxError) return null;
      throw e;
    }
  },
  async write() {
    const stand = D.meta.geaendert;
    await this.call(`${UPLOAD}/files/${this.fileId}?uploadType=media`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(D, null, 2)
    });
    localStorage.setItem(LS_SYNCED, stand);
    if (D.meta.geaendert !== stand) this.schedule();
  },
  /* Abgleich beim Verbinden: Drive ist die sichtbare Datei, das Handy die Arbeitskopie. */
  async sync(interactive) {
    if (this.status === 'verbinden') return;
    this.setStatus('verbinden');
    try {
      await this.getToken(interactive);
      localStorage.setItem(LS_LINK, '1');
      await this.ensureFile();
      const remote = await this.read();
      const stand = localStorage.getItem(LS_SYNCED) || '';
      const dirty = !D.meta.leer && D.meta.geaendert !== stand;
      if (remote && remote.schemaVersion === 1 && remote.meta && remote.meta.geaendert) {
        const rg = remote.meta.geaendert;
        if (rg === D.meta.geaendert) localStorage.setItem(LS_SYNCED, rg);
        else if (rg === stand) { if (dirty) await this.write(); }
        else if (!dirty) übernehmen(remote);
        else {
          const w = await askChoice({
            title: 'Zwei Stände',
            intro: 'In Drive liegt ein anderer Stand als auf diesem Handy. Welchen willst du behalten?',
            options: [{ label: 'Drive-Stand laden', value: 'drive' }, { label: 'Stand von diesem Handy behalten', value: 'handy', cls: 'ghost' }]
          });
          if (w === 'drive') übernehmen(remote); else if (w === 'handy') await this.write(); else { this.setStatus('wartet'); return; }
        }
      } else await this.write(); // Datei fehlt oder ist die Test-Datei aus dem Spike: mit dem eigenen Stand füllen
      this.synced = true;
      this.setStatus('ok');
    } catch (e) {
      this.setStatus(this.linked() ? 'wartet' : 'lokal');
      if (interactive) toast(e.message || 'Verbinden hat nicht geklappt.');
    }
  },
  async push() {
    if (!this.linked()) return;
    if (!this.synced) return this.sync(false);
    try {
      await this.getToken(false);
      await this.ensureFile();
      await this.write();
      this.setStatus('ok');
    } catch { this.setStatus('wartet'); }
  },
  trennen() {
    if (this.token && window.google?.accounts?.oauth2) google.accounts.oauth2.revoke(this.token, () => { });
    [LS_LINK, LS_SYNCED, LS_FILE].forEach(k => localStorage.removeItem(k));
    this.token = null; this.fileId = null; this.synced = false; this.setStatus('lokal');
  }
};
function übernehmen(remote) {
  D = migrate(remote);
  localStorage.setItem(LS_DATA, JSON.stringify(D));
  localStorage.setItem(LS_SYNCED, D.meta.geaendert);
  render();
  toast('Stand aus Drive geladen.');
}
const SYNC_TXT = { lokal: 'Nur auf diesem Handy', wartet: 'Wartet auf Drive', verbinden: 'Verbinde …', ok: 'In Drive gespeichert' };
function chip() {
  const s = Sync.status;
  return `<button class="sync ${s === 'ok' ? 'ok' : ''}" data-act="sync-tap" data-sync><i></i>${SYNC_TXT[s]}</button>`;
}
function refreshChips() { document.querySelectorAll('[data-sync]').forEach(e => { e.outerHTML = chip(); }); }

/* ───────── 4 Hilfen: Sheet, Toast, Navigation ───────── */
let SH = null;
function sheet(html) {
  const s = $('#sheet');
  s.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  s.hidden = false;
}
function closeSheet() { const s = $('#sheet'); s.hidden = true; s.innerHTML = ''; if (SH) { const r = SH.res; SH = null; r(null); } }
function askText(o) {
  return new Promise(res => {
    const f = o.multiline
      ? `<textarea id="sh-in" placeholder="${esc(o.placeholder || '')}">${esc(o.value || '')}</textarea>`
      : `<input type="text" id="sh-in" value="${esc(o.value || '')}" placeholder="${esc(o.placeholder || '')}" autocomplete="off">`;
    sheet(`<h2>${esc(o.title)}</h2>${o.intro ? `<p class="sub">${esc(o.intro)}</p>` : ''}${f}
      <button class="btn" data-sh="ok">${o.okLabel || 'Speichern'}</button>
      ${o.deleteLabel ? `<button class="btn quiet" data-sh="del">${esc(o.deleteLabel)}</button>` : ''}
      <button class="btn quiet" data-sh="cancel">Abbrechen</button>`);
    SH = { res, kind: 'text' };
    setTimeout(() => $('#sh-in')?.focus(), 60);
  });
}
function askChoice(o) {
  return new Promise(res => {
    sheet(`<h2>${esc(o.title)}</h2>${o.intro ? `<p class="sub">${esc(o.intro)}</p>` : ''}
      ${o.options.map((p, i) => `<button class="btn ${p.cls || ''}" data-sh="opt" data-i="${i}">${esc(p.label)}</button>`).join('')}
      <button class="btn quiet" data-sh="cancel">Abbrechen</button>`);
    SH = { res, kind: 'choice', options: o.options };
  });
}
function endSheet(value) { const r = SH.res; SH = null; $('#sheet').hidden = true; $('#sheet').innerHTML = ''; r(value); }
let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3200);
}

const ICON = {
  start: '<path d="M3.5 11 12 3.5 20.5 11M5.5 9.5V20h4.5v-6h4v6h4.5V9.5"/>',
  sammeln: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
  fokus: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/>',
  ziel: '<path d="M5 21V4M5 4h12l-2 4 2 4H5"/>',
  jahre: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  einst: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'
};
const NAV = [['start', 'Start'], ['sammeln', 'Sammeln'], ['fokus', 'Fokus'], ['ziel', 'Ziel'], ['jahre', 'Jahre']];
const NAV_ELTERN = { ordnen: 'sammeln', kassensturz: 'jahre', einstellungen: 'start' };
function renderNav(cur) {
  const on = NAV_ELTERN[cur] || cur;
  $('#nav').innerHTML = NAV.map(([k, l]) =>
    `<a href="#/${k}" class="${k === on ? 'on' : ''}" ${k === on ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>${l}</a>`).join('');
}

/* ───────── 5 Screens ───────── */
const go = r => { location.hash = '#/' + r; };

function viewStart() {
  const t = fokusThema();
  const kopf = `<div class="row between"><span class="small">${new Date().toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
    <div class="row" style="gap:4px">${chip()}<button class="icon-btn" data-go="einstellungen" aria-label="Einstellungen"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">${ICON.einst}</svg></button></div></div>`;
  if (!t) {
    const j = jahr();
    const [txt, ziel_] = !j.wuensche.length ? ['Fang mit dem Sammeln an. Noch wird nichts bewertet.', 'sammeln']
      : !j.themen.length ? ['Du hast Wünsche gesammelt. Schieb sie jetzt zu Themen zusammen.', 'ordnen']
        : ['Deine Themen stehen. Welches ist jetzt dran?', 'fokus'];
    const lbl = { sammeln: 'Sammeln starten', ordnen: 'Wünsche ordnen', fokus: 'Fokus wählen' }[ziel_];
    return `${kopf}
      <div class="head"><div class="stack" style="gap:4px"><h3>Mein Fokus</h3><h1>Noch offen</h1></div><img src="figur.png" alt="Deine rosa Figur"></div>
      <div class="card dashed"><p>${txt}</p><button class="btn" data-go="${ziel_}">${lbl}</button></div>`;
  }
  const z = t.ziele[0], g = t.gefuehl;
  const gefuehl = g.satz.trim()
    ? `<div class="card tint"><div class="feel">${esc(g.satz)}</div>
        ${g.zweiterSatz.trim() ? `<div class="feel2">${esc(g.zweiterSatz)}</div>` : ''}
        ${g.zeile.trim() ? `<div class="zeile">${esc(g.zeile)}</div>` : ''}<div class="small">Mein Gefühlssatz</div></div>`
    : `<div class="card dashed"><p class="sub">Dein Gefühlssatz entsteht, sobald dein Ziel und der erste Schritt stehen.</p><button class="link" data-go="ziel">Zum Ziel</button></div>`;
  let zielCard;
  if (z && z.titel.trim()) {
    const n = naechster(z);
    zielCard = `<div class="card"><h3>Mein Ziel</h3><div style="font-size:18px;font-weight:600">${esc(z.titel)}</div>
      ${n ? `<h3>Nächster Schritt</h3><div class="item"><button class="check" data-act="schritt-fertig" data-id="${n.id}" aria-label="Schritt erledigt"></button><span class="txt">${esc(n.text)}</span></div>`
        : z.schritte.length ? `<p class="sub">Alle Schritte erledigt. Was ist der nächste Handgriff?</p><button class="link" data-go="ziel">Neuen Schritt festlegen</button>`
          : `<p class="sub">Noch kein erster Schritt.</p><button class="link" data-go="ziel">Ersten Schritt festlegen</button>`}</div>`;
  } else zielCard = `<div class="card dashed"><p class="sub">Formuliere dein Ziel für „${esc(t.name)}“.</p><button class="btn" data-go="ziel">Ziel formulieren</button></div>`;
  const due = D.fokus.naechsterCheck && heute() >= D.fokus.naechsterCheck;
  return `${kopf}
    <div class="head"><div class="stack" style="gap:4px"><h3>Mein Fokus</h3><h1>${esc(t.name)}</h1></div><img src="figur.png" alt="Deine rosa Figur"></div>
    ${gefuehl}${zielCard}${pausiertHtml()}
    <button class="btn" data-act="sparring">Sparring mit Claude starten</button>
    <button class="btn ${due ? '' : 'ghost'}" data-act="check">${due ? 'Fokus-Check ist fällig' : 'Fokus-Check alle 4 Wochen'}</button>
    ${D.fokus.naechsterCheck && !due ? `<p class="small" style="text-align:center">Nächster Check: ${datumKurz(D.fokus.naechsterCheck)}</p>` : ''}`;
}
function pausiertHtml() {
  const p = jahr().themen.filter(t => t.id !== D.fokus.themaId && t.status !== 'erreicht');
  if (!p.length) return '';
  return `<div class="card"><h3>Pausiert, nicht gelöscht</h3><div class="chips">${p.map(t => `<span class="tag">${esc(t.name)}</span>`).join('')}</div></div>`;
}

function viewSammeln() {
  const j = jahr(), imp = UI.impuls;
  const n = name => j.wuensche.filter(w => w.anstoss.name === name).length;
  const chips = (liste, art) => liste.map(name =>
    `<button class="chip ${imp.name === name ? 'on' : ''}" data-act="impuls" data-art="${art}" data-name="${esc(name)}">${esc(name)}${n(name) ? `<span class="n">${n(name)}</span>` : ''}</button>`).join('');
  const liste = UI.alle ? j.wuensche : j.wuensche.filter(w => w.anstoss.name === imp.name);
  const frage = imp.art === 'frei' ? 'Ich will …' : imp.art === 'spannung' ? `Zu „${imp.name}“ …` : `Zu „${imp.name}“ will ich …`;
  return `<div class="stack" style="gap:6px"><h1>Was willst du überhaupt?</h1><p class="sub">Sammle breit. Noch wird nichts bewertet.</p></div>
    <h3>Lebensbereiche als Impuls</h3><div class="chips">${chips(BEREICHE, 'bereich')}</div>
    <h3>Spannungsfelder als Impuls</h3><div class="chips">${chips(SPANNUNG, 'spannung')}${chips([FREI], 'frei')}</div>
    <div class="card"><h2>${esc(frage)}</h2>
      <div class="row"><input type="text" id="wish-input" class="grow" placeholder="Schreib, was dir einfällt" autocomplete="off" enterkeyhint="done">
      <button class="btn small" data-act="wish-add" aria-label="Wunsch hinzufügen">Hinzufügen</button></div>
      ${liste.length ? `<div>${liste.map(w => `<div class="item"><button class="txt" data-act="wish-edit" data-id="${w.id}">${esc(w.text)}</button>${UI.alle ? `<span class="tag">${esc(w.anstoss.name)}</span>` : ''}</div>`).join('')}</div>`
      : `<p class="small">${UI.alle ? 'Noch keine Wünsche.' : 'Hier stehen deine Wünsche zu diesem Impuls.'}</p>`}
    </div>
    <button class="link" data-act="alle">${UI.alle ? 'Nur diesen Impuls zeigen' : `Alle Wünsche anzeigen (${j.wuensche.length})`}</button>
    <button class="btn" data-go="ordnen">Weiter zum Ordnen${j.wuensche.length ? ` (${j.wuensche.length})` : ''}</button>`;
}

function viewOrdnen() {
  const j = jahr();
  const ohne = j.wuensche.filter(w => !w.themaId || !thema(w.themaId));
  const row = w => `<div class="item"><button class="txt" data-act="wish-move" data-id="${w.id}">${esc(w.text)}</button><span class="small">verschieben</span></div>`;
  if (!j.wuensche.length) return `<div class="stack" style="gap:6px"><h1>Was gehört zusammen?</h1></div>
    <div class="card dashed"><p class="sub">Du hast noch keine Wünsche gesammelt.</p><button class="btn" data-go="sammeln">Zum Sammeln</button></div>`;
  return `<div class="stack" style="gap:6px"><h1>Was gehört zusammen?</h1><p class="sub">Tipp auf einen Wunsch, um ihn in eine Gruppe zu schieben. Jede Gruppe ist ein Thema.</p></div>
    ${j.themen.map(t => { const ws = j.wuensche.filter(w => w.themaId === t.id);
      return `<div class="card"><div class="row between"><button class="link grow" style="font:500 20px var(--serif);text-decoration:none;color:var(--text)" data-act="thema-edit" data-id="${t.id}">${esc(t.name)}</button><span class="small">${ws.length}</span></div>
        ${ws.length ? ws.map(row).join('') : '<p class="small">Noch leer.</p>'}</div>`; }).join('')}
    <div class="card ${ohne.length ? '' : 'dashed'}"><h3>Noch ohne Gruppe</h3>${ohne.length ? ohne.map(row).join('') : '<p class="small">Alles zugeordnet. Wünsche ohne Gruppe dürfen aber auch einfach bleiben.</p>'}</div>
    <button class="btn ghost" data-act="thema-neu">+ Neue Gruppe</button>
    <button class="btn" data-go="fokus">Weiter zum Fokus</button>`;
}

function viewFokus() {
  const j = jahr();
  if (!j.themen.length) return `<h1>Welches Thema ist jetzt dran?</h1>
    <div class="card dashed"><p class="sub">Du hast noch keine Themen. Die entstehen, wenn du Wünsche in Gruppen ordnest.</p><button class="btn" data-go="ordnen">Zum Ordnen</button></div>`;
  const sel = UI.auswahl ?? D.fokus.themaId;
  const hatFokus = !!fokusThema();
  const offen = j.themen.filter(t => t.status !== 'erreicht'), fertig = j.themen.filter(t => t.status === 'erreicht');
  const card = t => {
    const st = t.id === D.fokus.themaId ? '<span class="tag acc">Fokus</span>' : hatFokus ? '<span class="tag">pausiert</span>' : '';
    return `<div class="opt ${t.id === sel ? 'on' : ''}"><button class="row between" style="background:none;border:0;padding:0;min-height:44px;text-align:left;width:100%" data-act="fokus-pick" data-id="${t.id}" aria-pressed="${t.id === sel}">
        <span class="name">${esc(t.name)}</span>${st}</button>
      <div class="chips"><button class="chip ${t.hinweise.zieht ? 'on' : ''}" data-act="hinweis" data-id="${t.id}" data-k="zieht">zieht andere mit</button>
      <button class="chip ${t.hinweise.feuer ? 'on' : ''}" data-act="hinweis" data-id="${t.id}" data-k="feuer">Feuer</button></div></div>`;
  };
  const gleich = sel && sel === D.fokus.themaId;
  return `<div class="stack" style="gap:6px"><h1>Welches Thema ist jetzt dran?</h1><p class="sub">Eins zur Zeit. Frag dich bei jedem Thema:</p>
      <p>Was zieht die anderen Ziele mit? Wo ist gerade mein Feuer?</p></div>
    ${offen.map(card).join('')}
    <p class="small">Die anderen Themen bleiben sichtbar, nur pausiert.</p>
    <button class="btn" data-act="fokus-setzen" ${sel ? '' : 'disabled'}>${gleich ? 'Weiter mit dem Ziel' : 'Fokus festlegen'}</button>
    ${fertig.length ? `<h3>Erreicht</h3><div class="chips">${fertig.map(t => `<span class="tag acc">${esc(t.name)}</span>`).join('')}</div>` : ''}`;
}

function viewZiel() {
  const t = fokusThema();
  if (!t) return `<h1>Dein Ziel</h1><div class="card dashed"><p class="sub">Erst wählst du ein Fokusthema. Dann formulierst du hier dein Ziel.</p><button class="btn" data-go="fokus">Fokus wählen</button></div>`;
  const z = ziel(t), g = t.gefuehl, offen = zielSteht(t);
  UI.offen = offen;
  const kr = z.keyResults.map((k, i) => `<div class="item"><input type="text" class="grow" data-bind="z.keyResults.${i}.text" value="${esc(k.text)}" placeholder="Key Result ${i + 1}" aria-label="Key Result ${i + 1}">
      <button class="icon-btn" data-act="kr-del" data-i="${i}" aria-label="Key Result entfernen">×</button></div>`).join('');
  const st = z.schritte.map((s, i) => `<div class="item"><button class="check ${s.erledigt ? 'on' : ''}" data-act="schritt-toggle" data-i="${i}" aria-label="${s.erledigt ? 'Wieder öffnen' : 'Erledigt'}" aria-pressed="${!!s.erledigt}">${s.erledigt ? '✓' : ''}</button>
      <input type="text" class="grow ${s.erledigt ? 'done' : ''}" data-bind="z.schritte.${i}.text" value="${esc(s.text)}" placeholder="Nächster Handgriff" aria-label="Schritt ${i + 1}">
      ${i > 0 && !s.erledigt ? `<button class="icon-btn" data-act="schritt-hoch" data-i="${i}" aria-label="Zum nächsten Schritt machen">↑</button>` : ''}
      <button class="icon-btn" data-act="schritt-del" data-i="${i}" aria-label="Schritt entfernen">×</button></div>`).join('');
  return `<div class="stack" style="gap:6px"><h3>Fokus: ${esc(t.name)}</h3><h1>Dein Ziel</h1></div>
    <div class="card"><label class="lbl" for="z-titel">Ziel</label>
      <input type="text" id="z-titel" data-bind="z.titel" value="${esc(z.titel)}" placeholder="z. B. Ein System für gute Führung schaffen">
      <h3>Key Results</h3><p class="small">Woran merkst du, dass du es erreicht hast?</p>${kr}
      <button class="btn ghost small" data-act="kr-add">+ Key Result</button></div>
    <div class="card"><h3>Runterbrechen bis zum ersten Handgriff</h3>
      <label class="lbl" for="z-aufgabe">Aufgabe</label><input type="text" id="z-aufgabe" data-bind="z.aufgabe" value="${esc(z.aufgabe)}" placeholder="Was ist die Aufgabe dahinter?">
      <label class="lbl" for="z-system">System</label><input type="text" id="z-system" data-bind="z.system" value="${esc(z.system)}" placeholder="Welches System hilft dir dabei?">
      <h3>Schritte</h3><p class="small">Der oberste offene Schritt ist dein nächster Handgriff.</p>${st}
      <button class="btn ghost small" data-act="schritt-add">+ Nächster Handgriff</button></div>
    <div class="card ${offen ? 'tint' : 'locked'}"><h3>Wenn es erreicht ist</h3>
      ${offen ? `<label class="lbl" for="g-story">Wie fühlt sich das an? Schreib es als kleine Geschichte.</label>
        <textarea id="g-story" data-bind="g.story" placeholder="Es ist Montagmorgen und …">${esc(g.story)}</textarea>
        <label class="lbl" for="g-satz">Dein Gefühlssatz – ein Satz, der daraus wird</label>
        <textarea id="g-satz" data-bind="g.satz" style="min-height:80px" placeholder="Ich fühle …">${esc(g.satz)}</textarea>
        <label class="lbl" for="g-2">Zweiter, kleinerer Satz (optional)</label>
        <textarea id="g-2" data-bind="g.zweiterSatz" style="min-height:70px">${esc(g.zweiterSatz)}</textarea>
        <label class="lbl" for="g-z">Zeile darunter (optional)</label>
        <input type="text" id="g-z" data-bind="g.zeile" value="${esc(g.zeile)}" placeholder="z. B. Fühlen. Fließen. Wurzeln.">`
      : `<p class="sub">Das Gefühl kommt nach der Zieldefinition. Trag erst Ziel und mindestens einen ersten Schritt ein.</p>`}</div>
    <button class="btn" data-act="ziel-fertig">Ziel speichern</button>
    <button class="btn ghost" data-act="sparring">Sparring mit Claude starten</button>
    <button class="btn quiet" data-act="erreicht">Thema ist erreicht</button>`;
}

function viewJahre() {
  const j = jahr(), k = kassen(), t = fokusThema();
  const c = s => k.punkte.filter(p => p.status === s).length;
  const fertig = j.themen.filter(x => x.status === 'erreicht');
  return `<div class="stack" style="gap:6px"><h1>Meine Jahre</h1><p class="sub">Was du Jahr für Jahr erreicht hast.</p></div>
    <div class="card tint"><h3>Große Vision</h3><button class="link" style="font:italic 400 20px/1.3 var(--serif);color:var(--text);text-decoration:none;padding:0" data-act="vision-edit">${esc(D.vision.text)}</button>
      <div class="feel2" style="margin-top:0">${esc(D.vision.satz)}</div></div>
    <div class="card"><div class="row between"><h2>${j.jahr}</h2><span class="small">${t ? 'Fokus: ' + esc(t.name) : 'Fokus noch offen'}</span></div>
      ${fertig.length ? `<h3>Erreicht</h3>${fertig.map(x => `<div class="item"><span class="txt">${esc(x.name)}</span><span class="tag acc">erreicht</span></div>`).join('')}` : ''}
      ${t ? '' : '<button class="btn" data-go="fokus">Fokus wählen</button>'}</div>
    <div class="card"><div class="row between"><h2>2026</h2><span class="tag">Kassensturz</span></div>
      <p class="sub">Was habe ich erreicht? Zur Stärkung.</p>
      ${k.punkte.length ? `<p class="small">${c('erledigt')} erledigt · ${c('teilweise')} teilweise · ${c('offen')} offen</p>` : ''}
      <button class="btn ${k.punkte.length ? 'ghost' : ''}" data-go="kassensturz">${k.punkte.length ? 'Kassensturz ansehen' : 'Kassensturz 2026 starten'}</button></div>`;
}

function viewKassensturz() {
  const k = kassen();
  const sel = UI.kThema || KASSEN_THEMEN[0];
  const gruppen = [];
  k.punkte.forEach(p => { let g = gruppen.find(x => x.name === p.thema); if (!g) gruppen.push(g = { name: p.thema, items: [] }); g.items.push(p); });
  const extra = [...new Set(k.punkte.map(p => p.thema))].filter(n => !KASSEN_THEMEN.includes(n));
  return `<div class="stack" style="gap:6px"><button class="link" data-go="jahre">‹ Meine Jahre</button><h1>Kassensturz 2026</h1>
      <p class="sub">Was habe ich erreicht? Dein Visionboard 2026 ist der Anker. Hier gibt es keine Bewertung, nur: erledigt, teilweise, offen.</p></div>
    <div class="card"><h3>Thema</h3><div class="chips">${[...KASSEN_THEMEN, ...extra].map(n => `<button class="chip ${n === sel ? 'on' : ''}" data-act="k-thema" data-name="${esc(n)}">${esc(n)}</button>`).join('')}
      <button class="chip" data-act="k-thema-neu">+ Anderes</button></div>
      <label class="lbl" for="punkt-input">Was habe ich bei „${esc(sel)}“ erreicht?</label>
      <div class="row"><input type="text" id="punkt-input" class="grow" autocomplete="off" enterkeyhint="done"><button class="btn small" data-act="k-add">Hinzufügen</button></div></div>
    ${gruppen.map(g => `<div class="card"><h3>${esc(g.name)}</h3>${g.items.map(p => `<div class="stack" style="gap:8px;padding:8px 0;border-top:1px solid var(--line)">
        <button class="txt" style="background:none;border:0;text-align:left;padding:4px 0;color:var(--text);font:inherit" data-act="k-edit" data-id="${p.id}">${esc(p.text)}</button>
        <div class="seg">${STATUS.map(([v, l]) => `<button class="${p.status === v ? 'on' : ''}" data-act="k-status" data-id="${p.id}" data-v="${v}" aria-pressed="${p.status === v}">${l}</button>`).join('')}</div></div>`).join('')}</div>`).join('')}`;
}

function viewEinstellungen() {
  return `<div class="stack" style="gap:6px"><button class="link" data-go="start">‹ Start</button><h1>Einstellungen</h1></div>
    <div class="card"><h3>Speicherort</h3>
      <p class="sub">Deine Daten liegen auf diesem Handy und, sobald du dich verbindest, als lesbare Datei <b>${FILE}</b> in deinem Google Drive im Ordner „${FOLDER}“. Sonst nirgends.</p>
      <div>${chip()}</div>
      ${Sync.linked() ? `<button class="btn ghost" data-act="sync-jetzt">Jetzt abgleichen</button><button class="btn quiet" data-act="sync-trennen">Drive trennen</button>`
      : `<button class="btn" data-act="sync-tap">Mit Google Drive verbinden</button>`}</div>
    <div class="card"><h3>Sicherung</h3><p class="sub">Falls Drive mal nicht geht: Exportiere deine Daten als Datei oder spiele eine Sicherung ein.</p>
      <button class="btn ghost" data-act="export">Daten exportieren</button>
      <button class="btn ghost" data-act="import">Daten importieren</button>
      <input type="file" id="imp" accept="application/json,.json" hidden></div>
    <p class="small" style="text-align:center">Ziele-App V1 · Datenstruktur ${D.schemaVersion}</p>`;
}

const ROUTES = { start: viewStart, sammeln: viewSammeln, ordnen: viewOrdnen, fokus: viewFokus, ziel: viewZiel, jahre: viewJahre, kassensturz: viewKassensturz, einstellungen: viewEinstellungen };
let CUR = 'start';
function render() {
  const y = scrollY;
  $('#view').innerHTML = ROUTES[CUR]();
  renderNav(CUR);
  scrollTo(0, y);
  if (UI.focus) { const e = $(UI.focus); if (e) e.focus(); UI.focus = null; }
}
function route() {
  const r = location.hash.replace(/^#\/?/, '') || 'start';
  CUR = ROUTES[r] ? r : 'start';
  UI.auswahl = null;
  render(); scrollTo(0, 0);
}

/* ───────── 6 Aktionen ───────── */
function sparringText() {
  const j = jahr(), t = fokusThema(), L = [];
  L.push(`Hallo Claude, ich möchte Sparring zu meinem Fokus-System (Ziele-App). Stand vom ${new Date().toLocaleDateString('de-DE')}.`, '');
  if (t) {
    const z = t.ziele[0], g = t.gefuehl;
    L.push(`Fokusthema: ${t.name}`);
    if (z?.titel) L.push(`Ziel: ${z.titel}`);
    if (z?.keyResults.filter(k => k.text.trim()).length) L.push('Key Results:', ...z.keyResults.filter(k => k.text.trim()).map(k => `- ${k.text}`));
    if (z?.aufgabe) L.push(`Aufgabe: ${z.aufgabe}`);
    if (z?.system) L.push(`System: ${z.system}`);
    if (z?.schritte.length) L.push('Schritte:', ...z.schritte.map(s => `- [${s.erledigt ? 'x' : ' '}] ${s.text}`));
    const n = naechster(z); if (n) L.push(`Nächster Schritt: ${n.text}`);
    if (g.story) L.push('', `Meine Geschichte: ${g.story}`);
    if (g.satz) L.push(`Gefühlssatz: ${g.satz}`);
    if (g.zweiterSatz) L.push(`Zweiter Satz: ${g.zweiterSatz}`);
  } else L.push('Ich habe noch kein Fokusthema gewählt.');
  const p = j.themen.filter(x => x.id !== D.fokus.themaId && x.status !== 'erreicht').map(x => x.name);
  if (p.length) L.push('', `Pausierte Themen: ${p.join(', ')}`);
  const ohne = j.wuensche.filter(w => !w.themaId || !thema(w.themaId)).map(w => w.text);
  if (ohne.length) L.push(`Wünsche ohne Gruppe: ${ohne.join('; ')}`);
  L.push('', 'Wobei ich gerade Hilfe brauche: ');
  return L.join('\n');
}
async function teilen(text) {
  if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  kopieren(text);
}
async function kopieren(text) {
  try { await navigator.clipboard.writeText(text); toast('Stand kopiert. Füg ihn in Claude ein.'); }
  catch { toast('Kopieren hat nicht geklappt.'); }
}

const ACT = {
  impuls(el) { UI.impuls = { art: el.dataset.art, name: el.dataset.name }; UI.alle = false; render(); $('#wish-input')?.focus(); },
  alle() { UI.alle = !UI.alle; render(); },
  'wish-add'() {
    const inp = $('#wish-input'), text = inp.value.trim(); if (!text) return inp.focus();
    jahr().wuensche.push({ id: uid(), text, anstoss: { ...UI.impuls }, themaId: null });
    save(); UI.focus = '#wish-input'; render();
  },
  async 'wish-edit'(el) {
    const w = jahr().wuensche.find(x => x.id === el.dataset.id);
    const r = await askText({ title: 'Wunsch', value: w.text, deleteLabel: 'Wunsch löschen' });
    if (!r) return;
    if (r.del) jahr().wuensche = jahr().wuensche.filter(x => x !== w); else if (r.text) w.text = r.text;
    save(); render();
  },
  async 'wish-move'(el) {
    const j = jahr(), w = j.wuensche.find(x => x.id === el.dataset.id);
    const opts = j.themen.filter(t => t.id !== w.themaId).map(t => ({ label: t.name, value: t.id }));
    opts.push({ label: '+ Neue Gruppe …', value: '__neu', cls: 'ghost' });
    if (w.themaId) opts.push({ label: 'Ohne Gruppe', value: '__ohne', cls: 'quiet' });
    const v = await askChoice({ title: 'Wohin damit?', intro: w.text, options: opts });
    if (!v) return;
    if (v === '__ohne') w.themaId = null;
    else if (v === '__neu') {
      const r = await askText({ title: 'Name der neuen Gruppe', placeholder: 'z. B. Klar und ruhig führen', okLabel: 'Anlegen' });
      if (!r?.text) return;
      const t = neuesThema(r.text); j.themen.push(t); w.themaId = t.id;
    } else w.themaId = v;
    save(); render();
  },
  async 'thema-neu'() {
    const r = await askText({ title: 'Name der neuen Gruppe', okLabel: 'Anlegen' });
    if (!r?.text) return;
    jahr().themen.push(neuesThema(r.text)); save(); render();
  },
  async 'thema-edit'(el) {
    const j = jahr(), t = thema(el.dataset.id);
    const r = await askText({ title: 'Gruppe', value: t.name, deleteLabel: 'Gruppe auflösen (Wünsche bleiben)' });
    if (!r) return;
    if (r.del) {
      if (hatInhalt(t) || t.id === D.fokus.themaId) {
        const ok = await askChoice({ title: 'Wirklich auflösen?', intro: 'Dieses Thema hat schon ein Ziel oder Gefühl. Beides geht dabei verloren.', options: [{ label: 'Ja, auflösen', value: 'ja' }] });
        if (ok !== 'ja') return;
      }
      j.wuensche.forEach(w => { if (w.themaId === t.id) w.themaId = null; });
      j.themen = j.themen.filter(x => x !== t);
      if (D.fokus.themaId === t.id) D.fokus.themaId = null;
    } else if (r.text) t.name = r.text;
    save(); render();
  },
  'fokus-pick'(el) { UI.auswahl = el.dataset.id; render(); },
  hinweis(el) { const t = thema(el.dataset.id); t.hinweise[el.dataset.k] = !t.hinweise[el.dataset.k]; save(); render(); },
  async 'fokus-setzen'() {
    const sel = UI.auswahl ?? D.fokus.themaId; if (!sel) return;
    if (sel === D.fokus.themaId) return go('ziel');
    const alt = fokusThema();
    if (alt) {
      const ok = await askChoice({ title: 'Fokus wechseln?', intro: `„${alt.name}“ ist noch nicht erreicht. Ein Fokusthema bleibt, bis es erreicht ist. Es wird pausiert, nicht gelöscht.`,
        options: [{ label: 'Ja, Fokus wechseln', value: 'ja' }] });
      if (ok !== 'ja') return;
    }
    jahr().themen.forEach(t => { if (t.status !== 'erreicht') t.status = t.id === sel ? 'fokus' : 'pausiert'; });
    D.fokus.themaId = sel; D.fokus.seit = heute(); D.fokus.naechsterCheck = plusTage(heute(), CHECK_TAGE);
    save(); toast('Fokus gesetzt.'); go('ziel');
  },
  'kr-add'() { ziel(fokusThema()).keyResults.push({ id: uid(), text: '' }); save(); UI.focus = '[data-bind$="keyResults.' + (ziel(fokusThema()).keyResults.length - 1) + '.text"]'; render(); },
  'kr-del'(el) { ziel(fokusThema()).keyResults.splice(+el.dataset.i, 1); save(); render(); },
  'schritt-add'() { const z = ziel(fokusThema()); z.schritte.push({ id: uid(), text: '', erledigt: false }); save(); UI.focus = '[data-bind$="schritte.' + (z.schritte.length - 1) + '.text"]'; render(); },
  'schritt-del'(el) { ziel(fokusThema()).schritte.splice(+el.dataset.i, 1); save(); render(); },
  'schritt-toggle'(el) { const s = ziel(fokusThema()).schritte[+el.dataset.i]; s.erledigt = !s.erledigt; save(); render(); },
  'schritt-hoch'(el) { const a = ziel(fokusThema()).schritte, i = +el.dataset.i; a.unshift(a.splice(i, 1)[0]); save(); render(); },
  'schritt-fertig'(el) { const s = ziel(fokusThema()).schritte.find(x => x.id === el.dataset.id); if (s) { s.erledigt = true; save(); toast('Schritt erledigt.'); render(); } },
  'ziel-fertig'() { save(); toast('Gespeichert.'); go('start'); },
  async erreicht() {
    const t = fokusThema();
    const ok = await askChoice({ title: 'Thema erreicht?', intro: `„${t.name}“ wandert in „Meine Jahre“. Dein Gefühlssatz bleibt dort erhalten. Danach wählst du das nächste Fokusthema.`,
      options: [{ label: 'Ja, erreicht', value: 'ja' }] });
    if (ok !== 'ja') return;
    t.status = 'erreicht'; t.erreicht = heute(); D.fokus.themaId = null; D.fokus.naechsterCheck = null;
    save(); toast('Stark. Geschafft.'); go('fokus');
  },
  'vision-edit': async () => {
    const r = await askText({ title: 'Große Vision', value: D.vision.text, multiline: true });
    if (r?.text) { D.vision.text = r.text; }
    else return;
    const r2 = await askText({ title: 'Dein Satz dazu', value: D.vision.satz, multiline: true });
    if (r2?.text) D.vision.satz = r2.text;
    save(); render();
  },
  'k-thema'(el) { UI.kThema = el.dataset.name; render(); $('#punkt-input')?.focus(); },
  async 'k-thema-neu'() { const r = await askText({ title: 'Anderes Thema', okLabel: 'Übernehmen' }); if (r?.text) { UI.kThema = r.text; render(); $('#punkt-input')?.focus(); } },
  'k-add'() {
    const inp = $('#punkt-input'), text = inp.value.trim(); if (!text) return inp.focus();
    kassen().punkte.push({ id: uid(), thema: UI.kThema || KASSEN_THEMEN[0], text, status: null });
    save(); UI.focus = '#punkt-input'; render();
  },
  'k-status'(el) { const p = kassen().punkte.find(x => x.id === el.dataset.id); p.status = p.status === el.dataset.v ? null : el.dataset.v; save(); render(); },
  async 'k-edit'(el) {
    const k = kassen(), p = k.punkte.find(x => x.id === el.dataset.id);
    const r = await askText({ title: 'Punkt', value: p.text, deleteLabel: 'Punkt löschen' });
    if (!r) return;
    if (r.del) k.punkte = k.punkte.filter(x => x !== p); else if (r.text) p.text = r.text;
    save(); render();
  },
  sparring() {
    const text = sparringText();
    sheet(`<h2>Sparring mit Claude</h2><p class="sub">So sieht dein Stand aus. Du kannst ihn teilen und dort Claude wählen, oder nur kopieren. Ergänze unten, wobei du Hilfe brauchst.</p>
      <pre id="sp-text" contenteditable="true">${esc(text)}</pre>
      <button class="btn" data-act="sp-teilen">Teilen (Claude-App wählen)</button>
      <button class="btn ghost" data-act="sp-kopieren">Nur kopieren</button>
      <button class="btn quiet" data-sh="cancel">Schließen</button>`);
    SH = { res: () => { }, kind: 'plain' };
  },
  'sp-teilen'() { teilen($('#sp-text').innerText); },
  'sp-kopieren'() { kopieren($('#sp-text').innerText); },
  check() {
    sheet(`<h2>Fokus-Check</h2><p class="sub">Alle 4 Wochen ein ehrlicher Blick auf dein Fokusthema „${esc(fokusThema().name)}“.</p>
      <ul style="margin:0;padding-left:20px;line-height:1.7"><li>Zieht dieses Thema die anderen noch mit?</li><li>Wo ist gerade mein Feuer?</li><li>Ist mein nächster Schritt noch der richtige?</li></ul>
      <label class="lbl" for="chk-note">Was fällt dir auf? (optional)</label><textarea id="chk-note"></textarea>
      <button class="btn" data-act="check-bleibt">Der Fokus bleibt</button>
      <button class="btn ghost" data-act="check-denken">Fokus überdenken</button>
      <button class="btn quiet" data-sh="cancel">Später</button>`);
    SH = { res: () => { }, kind: 'plain' };
  },
  'check-bleibt'() {
    D.fokus.checks.push({ datum: heute(), notiz: $('#chk-note').value.trim() });
    D.fokus.naechsterCheck = plusTage(heute(), CHECK_TAGE);
    save(); closeSheet(); toast('Check gespeichert. Der nächste ist in 4 Wochen.'); render();
  },
  'check-denken'() { closeSheet(); go('fokus'); },
  'sync-tap'() {
    if (Sync.status === 'ok') return toast('Alles ist in Drive gespeichert.');
    if (Sync.status === 'verbinden') return;
    Sync.sync(true);
  },
  'sync-jetzt'() { Sync.synced = false; Sync.sync(true); },
  async 'sync-trennen'() {
    const ok = await askChoice({ title: 'Drive trennen?', intro: 'Deine Daten bleiben auf diesem Handy und in der Drive-Datei. Es wird nur nicht mehr abgeglichen.', options: [{ label: 'Trennen', value: 'ja' }] });
    if (ok === 'ja') { Sync.trennen(); render(); }
  },
  export() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(D, null, 2)], { type: 'application/json' }));
    a.download = `ziele-daten-${heute()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
  import() { $('#imp').click(); }
};

document.addEventListener('click', e => {
  const sh = e.target.closest('[data-sh]');
  if (sh && SH) {
    const k = sh.dataset.sh;
    if (k === 'cancel') return closeSheet();
    if (SH.kind === 'text') return endSheet(k === 'del' ? { del: true } : { text: $('#sh-in').value.trim() });
    if (SH.kind === 'choice' && k === 'opt') return endSheet(SH.options[+sh.dataset.i].value);
  }
  if (e.target.id === 'sheet') return closeSheet();
  const g = e.target.closest('[data-go]'); if (g) return go(g.dataset.go);
  const a = e.target.closest('[data-act]'); if (a && ACT[a.dataset.act]) ACT[a.dataset.act](a);
});
document.addEventListener('input', e => {
  const path = e.target.dataset?.bind; if (!path) return;
  const t = fokusThema(); if (!t) return;
  const parts = path.split('.'); let o = { z: ziel(t), g: t.gefuehl }[parts.shift()];
  while (parts.length > 1) o = o[parts.shift()];
  o[parts[0]] = e.target.value;
  save();
  // Das Gefühlsfeld erscheint, sobald Ziel und erster Schritt stehen: dann neu aufbauen, Cursor bleibt.
  if (CUR === 'ziel' && zielSteht(t) !== UI.offen) {
    const sel = `[data-bind="${path}"]`, pos = e.target.selectionStart;
    render();
    const n = $(sel); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch { /* kein Textfeld */ } }
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('#sheet').hidden) return closeSheet();
  if (e.key !== 'Enter' || e.isComposing) return;
  if (e.target.id === 'wish-input') { e.preventDefault(); ACT['wish-add'](); }
  else if (e.target.id === 'punkt-input') { e.preventDefault(); ACT['k-add'](); }
  else if (e.target.id === 'sh-in' && e.target.tagName === 'INPUT') { e.preventDefault(); $('[data-sh="ok"]')?.click(); }
});
document.addEventListener('change', e => {
  if (e.target.id !== 'imp') return;
  const f = e.target.files[0]; if (!f) return;
  f.text().then(async txt => {
    let d; try { d = JSON.parse(txt); } catch { return toast('Das ist keine gültige Datei.'); }
    if (d.schemaVersion !== 1) return toast('Diese Datei passt nicht zur Ziele-App.');
    const ok = await askChoice({ title: 'Sicherung einspielen?', intro: 'Dein aktueller Stand auf diesem Handy wird ersetzt.', options: [{ label: 'Ja, einspielen', value: 'ja' }] });
    if (ok === 'ja') { D = migrate(d); save(); render(); toast('Sicherung eingespielt.'); }
  });
  e.target.value = '';
});
addEventListener('hashchange', route);

/* ───────── 7 Start ───────── */
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
route();
if (Sync.linked()) {
  // Beim ersten Tippen leise neu anmelden (der Google-Zugang läuft nach 60 Minuten ab).
  const arm = () => document.addEventListener('pointerup', () => Sync.sync(true), { once: true });
  window.google?.accounts ? arm() : addEventListener('gsi-ready', arm, { once: true });
}
