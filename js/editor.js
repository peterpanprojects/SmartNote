// ============================================================
//  editor.js — Canvas engine, tools, pages, Supabase save/load
// ============================================================
import { db } from './config.js';
import { toast, confirm2 } from './utils.js';
import { loadDash, getCurrentUser } from './dashboard.js';

// ── Editor state ──────────────────────────────────────────────
export let E = {
  courseId: null, courseRecord: null, pgIdx: 0,
  tool: 'pen', mode: 'writing',
  color: '#1B2A4A', sz: 3, zoom: 1, opac: .35,
  ff: 'Kalam', fs: 18, bold: false, italic: false, under: false, align: 'center', ls: 1.2,
  drawing: false, lx: 0, ly: 0, shapeStart: null,
  thumbsOn: true, inputMode: 'pen', lastPenTime: 0,
  palmReject: false,
};

let pages    = []; // {wrapper,cv,ctx,thumbCv,thumbCtx,undoS,redoS,mode,pageId,storagePath}
let activeTa = null;
let saveTimer = null;
const PW = 760, PH = 1000;

// ── Open a course (load from Supabase) ───────────────────────
export async function openCourse(courseId) {
  E.courseId = courseId;
  E.pgIdx    = 0;

  document.getElementById('screen-dashboard').classList.remove('active');
  document.getElementById('screen-editor').classList.add('active');

  // Fetch course record
  const { data: course, error: ce } = await db
    .from('courses')
    .select('*')
    .eq('id', courseId)
    .single();
  if (ce) { toast('Failed to open course: ' + ce.message, 'err'); return; }

  E.courseRecord = course;
  E.mode         = course.default_mode || 'writing';
  document.getElementById('ed-coname').textContent = (course.icon || '') + ' ' + course.name;
  document.getElementById('sb-co').textContent     = course.name;

  await initEditor();
}

// ── Close course & return to dashboard ───────────────────────
export async function closeCourse() {
  await saveCurrentPage();
  pages = [];
  document.getElementById('cvarea').innerHTML    = '';
  document.getElementById('thumbpanel').innerHTML = '';
  E.courseId = null;
  const user = getCurrentUser();
  loadDash(user);
}

// ── Init editor: load pages from DB ─────────────────────────
async function initEditor() {
  const area = document.getElementById('cvarea');
  area.innerHTML = ''; document.getElementById('thumbpanel').innerHTML = ''; pages = [];

  const { data: pgRecords, error } = await db
    .from('pages')
    .select('*')
    .eq('course_id', E.courseId)
    .order('page_index', { ascending: true });

  if (error) { toast('Failed to load pages: ' + error.message, 'err'); return; }

  // If no pages yet (freshly created), add one
  const records = pgRecords?.length ? pgRecords : [];
  if (!records.length) {
    const { data: pg } = await db.from('pages')
      .insert({ course_id: E.courseId, page_index: 0, mode: E.mode })
      .select().single();
    if (pg) records.push(pg);
  }

  for (let i = 0; i < records.length; i++) {
    await addPageDOM(records[i], i);
  }

  E.pgIdx = 0;
  syncModeUI(); syncToolUI(); updatePgNav(); syncHl();
  setTimeout(() => scrollToPg(0), 60);
}

// ── Add a page DOM element + load image from storage ─────────
function dprScale() { return window.devicePixelRatio || 1; }

async function addPageDOM(pgRecord, idx) {
  const area = document.getElementById('cvarea');
  const d    = dprScale();
  const W    = PW * E.zoom, H = PH * E.zoom;

  const wrap = document.createElement('div');
  wrap.className = 'pgwrap'; wrap.id = 'pw' + idx;
  wrap.style.width = W + 'px'; wrap.style.height = H + 'px';

  const spiral = document.createElement('div'); spiral.className = 'spiral';
  const cv     = document.createElement('canvas');
  cv.width  = Math.round(W * d); cv.height = Math.round(H * d);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const ctx  = cv.getContext('2d'); ctx.scale(d, d);

  const lbl  = document.createElement('div');
  lbl.className = 'pglbl'; lbl.textContent = 'Page ' + (idx + 1);

  wrap.appendChild(spiral); wrap.appendChild(cv); wrap.appendChild(lbl);
  area.appendChild(wrap);

  const tw   = document.createElement('div');
  tw.className = 'thi' + (idx === 0 ? ' on' : '');
  tw.onclick   = () => jumpPg(idx);
  const tcv  = document.createElement('canvas'); tcv.width = 90; tcv.height = 118;
  const tnum = document.createElement('div'); tnum.className = 'thnum'; tnum.textContent = idx + 1;
  tw.appendChild(tcv); tw.appendChild(tnum);
  document.getElementById('thumbpanel').appendChild(tw);

  const pg = {
    wrapper:    wrap,
    cv,  ctx,
    thumbCv:    tcv,
    thumbCtx:   tcv.getContext('2d'),
    undoS: [], redoS: [],
    mode:       pgRecord.mode || E.mode,
    pageId:     pgRecord.id,
    storagePath: pgRecord.storage_path || null,
  };
  pages.push(pg);

  drawBg(idx);

  // Load saved image from Supabase Storage
  if (pgRecord.storage_path) {
    try {
      const { data, error } = await db.storage
        .from('smartnote-files')
        .createSignedUrl(pgRecord.storage_path, 3600);
      if (!error && data?.signedUrl) {
        const img = new Image();
        img.onload = () => { ctx.drawImage(img, 0, 0, W, H); updateThumb(idx); };
        img.src    = data.signedUrl;
      }
    } catch (e) { /* image not found — blank page is fine */ }
  } else {
    updateThumb(idx);
  }

  attachPointerHandlers(wrap, cv, idx);
}

// ── Background drawing ───────────────────────────────────────
function drawBg(idx) {
  const pg = pages[idx]; const ctx = pg.ctx;
  const W = PW * E.zoom, H = PH * E.zoom, m = pg.mode;
  ctx.fillStyle = '#FAF6EC'; ctx.fillRect(0, 0, W, H);
  if (m === 'writing') {
    ctx.strokeStyle = '#B9CEE2'; ctx.lineWidth = 1;
    for (let y = 48 * E.zoom; y < H; y += 28 * E.zoom) { ctx.beginPath(); ctx.moveTo(16, y); ctx.lineTo(W - 16, y); ctx.stroke(); }
    ctx.strokeStyle = '#e6a9a2'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(56 * E.zoom, 16); ctx.lineTo(56 * E.zoom, H - 16); ctx.stroke();
  } else if (m === 'graph') {
    const sq = 20 * E.zoom;
    ctx.strokeStyle = '#cfe0ea'; ctx.lineWidth = 1;
    for (let x = 16; x < W; x += sq) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 16; y < H; y += sq) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    ctx.strokeStyle = '#9fc2d6';
    for (let x = 16; x < W; x += sq * 5) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 16; y < H; y += sq * 5) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  } else {
    ctx.fillStyle = '#ded6c0';
    for (let x = 16; x < W; x += 24 * E.zoom)
      for (let y = 16; y < H; y += 24 * E.zoom) {
        ctx.beginPath(); ctx.arc(x, y, 1.1, 0, Math.PI * 2); ctx.fill();
      }
  }
}

// ── Pointer handlers ─────────────────────────────────────────
function attachPointerHandlers(wrap, cv, idx) {
  wrap.addEventListener('pointerdown', e => {
    if (E.palmReject && e.pointerType !== 'pen') return;
    if (E.inputMode === 'pen' && e.pointerType === 'touch' && Date.now() - E.lastPenTime < 800) return;
    if (e.pointerType === 'pen') E.lastPenTime = Date.now();
    E.pgIdx = idx; syncHl();
    const { x, y } = toCoords(cv, e);
    if (E.tool === 'text') { startText(x, y, idx); return; }
    if (['line','rect','circle','arrow'].includes(E.tool)) { startShape(x, y, idx); return; }
    pushU(idx);
    E.drawing = true; E.lx = x; E.ly = y;
    strokeSeg(idx, x, y, x, y, e.pressure || 0.5);
  });
  wrap.addEventListener('pointermove', e => {
    if (E.palmReject && e.pointerType !== 'pen') return;
    const { x, y } = toCoords(cv, e);
    document.getElementById('sb-xy').textContent = 'Pos: ' + Math.round(x) + ', ' + Math.round(y);
    if (!E.drawing) return;
    if (E.inputMode === 'pen' && e.pointerType === 'touch' && Date.now() - E.lastPenTime < 800) return;
    if (['line','rect','circle','arrow'].includes(E.tool)) { updateShape(x, y, idx); return; }
    strokeSeg(idx, E.lx, E.ly, x, y, e.pressure || 0.5);
    E.lx = x; E.ly = y;
  });
  ['pointerup','pointerleave','pointercancel'].forEach(evt => {
    wrap.addEventListener(evt, e => {
      if (E.palmReject && e.pointerType !== 'pen') return;
      if (!E.drawing) return;
      if (['line','rect','circle','arrow'].includes(E.tool)) {
        const { x, y } = toCoords(cv, e); finalShape(x, y, idx);
      }
      E.drawing = false;
      scheduleSave(idx); updateThumb(idx);
    });
  });
}

function toCoords(cv, e) {
  const r  = cv.getBoundingClientRect();
  const sx = cv.width  / (r.width  * dprScale());
  const sy = cv.height / (r.height * dprScale());
  return { x: (e.clientX - r.left) * sx, y: (e.clientY - r.top) * sy };
}

// ── Stroke ───────────────────────────────────────────────────
function strokeSeg(idx, x1, y1, x2, y2, pressure) {
  const ctx = pages[idx].ctx;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (E.tool === 'eraser') {
    ctx.globalCompositeOperation = 'destination-out'; ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    ctx.lineWidth = E.sz * 5;
  } else {
    ctx.globalCompositeOperation = 'source-over'; ctx.strokeStyle = E.color;
    if (E.tool === 'hl') {
      ctx.lineWidth = E.sz * 6; ctx.globalAlpha = E.opac; ctx.lineCap = 'square'; ctx.shadowBlur = 0;
    } else if (E.tool === 'brush') {
      ctx.lineWidth = E.sz * 2.5; ctx.globalAlpha = .5; ctx.shadowBlur = E.sz * 1.3; ctx.shadowColor = E.color;
    } else if (E.tool === 'fountain') {
      const spd = Math.hypot(x2 - x1, y2 - y1);
      ctx.lineWidth = Math.max(.6, E.sz - spd * .06);
      ctx.globalAlpha = Math.min(1, .6 + .4 / Math.max(1, spd * .1));
      ctx.shadowBlur = 1; ctx.shadowColor = E.color;
    } else if (E.tool === 'ball') {
      ctx.lineWidth = E.sz * .75; ctx.globalAlpha = .9; ctx.shadowBlur = 0;
    } else {
      ctx.lineWidth = E.sz * (0.6 + pressure); ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    }
  }
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.shadowBlur = 0;
}

// ── Shape tools ──────────────────────────────────────────────
function startShape(x, y, idx) {
  pushU(idx);
  const snap = pages[idx].ctx.getImageData(0, 0, pages[idx].cv.width, pages[idx].cv.height);
  E.shapeStart = { x, y, snap }; E.drawing = true;
}
function updateShape(x, y, idx) {
  if (!E.drawing || !E.shapeStart) return;
  const pg = pages[idx], ctx = pg.ctx;
  ctx.putImageData(E.shapeStart.snap, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.shadowBlur = 0;
  ctx.strokeStyle = E.color; ctx.lineWidth = E.sz; ctx.lineCap = 'round';
  const { x: sx, y: sy } = E.shapeStart;
  if (E.tool === 'line') { ctx.beginPath(); ctx.moveTo(sx,sy); ctx.lineTo(x,y); ctx.stroke(); }
  else if (E.tool === 'rect') { ctx.beginPath(); ctx.strokeRect(sx,sy,x-sx,y-sy); }
  else if (E.tool === 'circle') { const rx=Math.abs(x-sx)/2, ry=Math.abs(y-sy)/2; ctx.beginPath(); ctx.ellipse((sx+x)/2,(sy+y)/2,rx,ry,0,0,Math.PI*2); ctx.stroke(); }
  else if (E.tool === 'arrow') { drawArrow(ctx,sx,sy,x,y); }
}
function finalShape(x, y, idx) { updateShape(x, y, idx); E.shapeStart = null; }
function drawArrow(ctx, x1, y1, x2, y2) {
  const a = Math.atan2(y2-y1, x2-x1), h = 14;
  ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x2,y2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x2,y2); ctx.lineTo(x2-h*Math.cos(a-Math.PI/7), y2-h*Math.sin(a-Math.PI/7));
  ctx.moveTo(x2,y2); ctx.lineTo(x2-h*Math.cos(a+Math.PI/7), y2-h*Math.sin(a+Math.PI/7));
  ctx.stroke();
}

// ── Text tool ────────────────────────────────────────────────
function startText(x, y, idx) {
  if (activeTa) commitText();
  const rect = pages[idx].cv.getBoundingClientRect();
  const ax   = rect.left + x * (rect.width  / pages[idx].cv.width  * dprScale());
  const ay   = rect.top  + y * (rect.height / pages[idx].cv.height * dprScale());
  const ta   = document.createElement('textarea');
  ta.style.cssText = `position:fixed;left:${ax}px;top:${ay}px;min-width:140px;min-height:32px;padding:5px 8px;font-size:${E.fs}px;font-family:${E.ff};font-weight:${E.bold?'bold':'normal'};font-style:${E.italic?'italic':'normal'};color:${E.color};background:rgba(255,255,255,.94);border:1.5px dashed var(--accent-teal);border-radius:4px;outline:none;resize:none;overflow:hidden;z-index:500;line-height:${E.ls};text-align:${E.align};box-shadow:0 4px 14px rgba(0,0,0,.2);`;
  document.body.appendChild(ta); ta.focus();
  activeTa = { el: ta, x, y, idx };
  ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; });
  ta.addEventListener('keydown', ev => {
    if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); commitText(); }
    if (ev.key === 'Escape') { ta.remove(); activeTa = null; }
  });
  ta.addEventListener('blur', () => setTimeout(commitText, 100));
}
function commitText() {
  if (!activeTa) return;
  const { el, x, y, idx } = activeTa;
  const txt = el.value;
  if (txt.trim()) {
    pushU(idx);
    const ctx = pages[idx].ctx;
    let fs = ''; if (E.italic) fs += 'italic '; if (E.bold) fs += 'bold ';
    fs += E.fs + 'px ' + E.ff;
    ctx.font = fs; ctx.fillStyle = E.color; ctx.textBaseline = 'top'; ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    const lh = E.fs * E.ls;
    txt.split('\n').forEach((line, i) => {
      const ly = y + i * lh; let lx = x;
      const w  = ctx.measureText(line).width;
      if (E.align === 'center') lx = x - w/2; else if (E.align === 'right') lx = x - w;
      ctx.fillText(line, lx, ly);
      if (E.under) ctx.fillRect(lx, ly + E.fs + 1, w, 1.5);
    });
    scheduleSave(idx); updateThumb(idx);
  }
  el.remove(); activeTa = null;
}

// ── Undo / Redo ───────────────────────────────────────────────
function pushU(idx) {
  const pg = pages[idx];
  pg.undoS.push(pg.ctx.getImageData(0, 0, pg.cv.width, pg.cv.height));
  if (pg.undoS.length > 40) pg.undoS.shift();
  pg.redoS = [];
}
export function undoA() {
  const pg = pages[E.pgIdx];
  if (!pg.undoS.length) { toast('Nothing to undo', 'inf'); return; }
  pg.redoS.push(pg.ctx.getImageData(0, 0, pg.cv.width, pg.cv.height));
  pg.ctx.putImageData(pg.undoS.pop(), 0, 0);
  scheduleSave(E.pgIdx); updateThumb(E.pgIdx);
}
export function redoA() {
  const pg = pages[E.pgIdx];
  if (!pg.redoS.length) { toast('Nothing to redo', 'inf'); return; }
  pg.undoS.push(pg.ctx.getImageData(0, 0, pg.cv.width, pg.cv.height));
  pg.ctx.putImageData(pg.redoS.pop(), 0, 0);
  scheduleSave(E.pgIdx); updateThumb(E.pgIdx);
}
export function clearPage() { drawBg(E.pgIdx); scheduleSave(E.pgIdx); updateThumb(E.pgIdx); }

// ── Save to Supabase Storage (debounced 1.5s after last stroke) ─
function scheduleSave(idx) {
  setSaveIndicator('saving');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => savePageToCloud(idx), 1500);
}

async function saveCurrentPage() {
  clearTimeout(saveTimer);
  if (pages[E.pgIdx]) await savePageToCloud(E.pgIdx);
}

async function savePageToCloud(idx) {
  const pg   = pages[idx];
  if (!pg || !E.courseId) return;
  const user = getCurrentUser();
  if (!user) return;

  const blob = await new Promise(resolve => pg.cv.toBlob(resolve, 'image/png'));
  const path = `${user.id}/${E.courseId}/page_${idx}.png`;

  const { error: upErr } = await db.storage
    .from('smartnote-files')
    .upload(path, blob, { contentType: 'image/png', upsert: true });

  if (upErr) { setSaveIndicator(''); toast('Save failed: ' + upErr.message, 'err'); return; }

  // Update the storage_path in pages table
  await db.from('pages')
    .upsert(
      { course_id: E.courseId, page_index: idx, mode: pg.mode, storage_path: path },
      { onConflict: 'course_id,page_index' }
    );

  pg.storagePath = path;
  setSaveIndicator('saved');
  setTimeout(() => setSaveIndicator(''), 2000);
}

export async function saveAll() {
  clearTimeout(saveTimer);
  for (let i = 0; i < pages.length; i++) await savePageToCloud(i);
  toast('Notebook saved.');
}

function setSaveIndicator(state) {
  const el = document.getElementById('save-indicator');
  if (!el) return;
  el.className = 'si' + (state ? ' ' + state : '');
  el.textContent = state === 'saving' ? '⏳ Saving…' : state === 'saved' ? '✓ Saved' : '';
}

// ── Thumbnails ───────────────────────────────────────────────
function updateThumb(idx) {
  const pg = pages[idx]; if (!pg) return;
  const t  = pg.thumbCv; pg.thumbCtx.clearRect(0, 0, t.width, t.height);
  pg.thumbCtx.drawImage(pg.cv, 0, 0, t.width, t.height);
}

// ── Page management ──────────────────────────────────────────
export async function addPg() {
  await saveCurrentPage();
  const idx  = pages.length;
  const mode = E.mode;

  const { data: pgRec, error } = await db.from('pages')
    .insert({ course_id: E.courseId, page_index: idx, mode })
    .select().single();
  if (error) { toast('Error adding page: ' + error.message, 'err'); return; }

  await addPageDOM(pgRec, idx);
  E.pgIdx = idx; syncHl(); updatePgNav(); scrollToPg(idx);
  toast('Page ' + (idx + 1) + ' added.');
}

export async function delPg() {
  if (pages.length <= 1) { toast('Cannot delete the only page.', 'err'); return; }
  confirm2('Delete page ' + (E.pgIdx + 1) + '?', 'This page and its content will be removed.', async () => {
    const pg = pages[E.pgIdx];
    // Delete from storage
    if (pg.storagePath) await db.storage.from('smartnote-files').remove([pg.storagePath]);
    // Delete from DB
    if (pg.pageId) await db.from('pages').delete().eq('id', pg.pageId);
    // Re-index remaining pages in DB
    const remaining = pages.filter((_, i) => i !== E.pgIdx);
    for (let i = 0; i < remaining.length; i++) {
      if (remaining[i].pageId) {
        await db.from('pages').update({ page_index: i }).eq('id', remaining[i].pageId);
      }
    }
    const ni = Math.max(0, E.pgIdx - 1);
    await initEditor(); E.pgIdx = ni; syncHl(); scrollToPg(ni);
    toast('Page deleted.');
  });
}

export function navPg(d) {
  const n = E.pgIdx + d;
  if (n < 0 || n >= pages.length) return;
  jumpPg(n);
}
export function jumpPg(idx) { E.pgIdx = idx; syncHl(); scrollToPg(idx); }
function scrollToPg(idx) { pages[idx]?.wrapper.scrollIntoView({ behavior: 'smooth', block: 'center' }); }

function syncHl() {
  pages.forEach((pg, i) => pg.wrapper.classList.toggle('active-pg', i === E.pgIdx));
  document.querySelectorAll('.thi').forEach((el, i) => el.classList.toggle('on', i === E.pgIdx));
  updatePgNav();
}
function updatePgNav() {
  document.getElementById('pginfo').textContent = 'Page ' + (E.pgIdx + 1) + ' / ' + pages.length;
  document.getElementById('pgprev').disabled    = E.pgIdx === 0;
  document.getElementById('pgnext').disabled    = E.pgIdx >= pages.length - 1;
}

// ── Page mode / tool / color / size / zoom ───────────────────
export async function setPageMode(mode) {
  await saveCurrentPage();
  E.mode = mode;
  const pg = pages[E.pgIdx];
  if (pg) {
    pg.mode = mode;
    drawBg(E.pgIdx);
    updateThumb(E.pgIdx);
    if (pg.pageId) await db.from('pages').update({ mode }).eq('id', pg.pageId);
  }
  syncModeUI();
  document.getElementById('sb-md').textContent = mode.charAt(0).toUpperCase() + mode.slice(1);
}
function syncModeUI() {
  ['writing','graph','drawing'].forEach(m =>
    document.getElementById('mode-' + m).classList.toggle('on', m === E.mode));
}

export function setTool(t) {
  if (activeTa) commitText();
  E.tool = t; syncToolUI();
  pages.forEach(pg => { pg.wrapper.style.cursor = t==='text'?'text':t==='eraser'?'cell':'crosshair'; });
  document.getElementById('opacsld').style.display = t === 'hl' ? 'inline-block' : 'none';
  const names = {pen:'Pen',ball:'Ballpoint',fountain:'Fountain Pen',brush:'Brush',hl:'Marker',text:'Text',line:'Line',rect:'Rectangle',circle:'Circle',arrow:'Arrow',eraser:'Eraser'};
  document.getElementById('sb-tl').textContent = names[t] || t;
}
function syncToolUI() {
  ['pen','ball','fountain','brush','hl','text','line','rect','circle','arrow','eraser'].forEach(t => {
    const el = document.getElementById('tool-' + t); if (el) el.classList.toggle('on', t === E.tool);
  });
}

export function pickC(el) {
  E.color = el.dataset.c;
  document.querySelectorAll('.cdot').forEach(d => d.classList.remove('on'));
  el.classList.add('on');
  document.getElementById('ccolor').value = E.color;
}
export function setCC(v) { E.color = v; document.querySelectorAll('.cdot').forEach(d => d.classList.remove('on')); }
export function setSz(v) { E.sz = parseInt(v); document.getElementById('szlbl').textContent = v + 'px'; }
export function setOpac(v) { E.opac = parseInt(v) / 100; }
export function toggleInputMode() {
  E.inputMode = E.inputMode === 'pen' ? 'keyboard' : 'pen';
  document.getElementById('input-mode-label').textContent = E.inputMode === 'pen' ? 'Pen mode' : 'Keyboard mode';
  document.getElementById('status-input').textContent     = E.inputMode === 'pen' ? 'Pen/Touch' : 'Keyboard/Mouse';
}
export function setZoom(z) {
  saveCurrentPage().then(() => {
    E.zoom = Math.max(.5, Math.min(2, z));
    document.getElementById('zlbl').textContent = Math.round(E.zoom * 100) + '%';
    initEditor();
  });
}
export function adjZ(d) { setZoom(E.zoom + d); }

// ── Ribbon / menus / font ────────────────────────────────────
export function toggleRibbon() { document.getElementById('ribbon').classList.toggle('on'); }
export function fontProp() {
  E.ff = document.getElementById('rb-ff').value;
  E.fs = parseInt(document.getElementById('rb-fs').value);
  E.ls = parseFloat(document.getElementById('rb-ls').value);
}
export function fontStyle(s) {
  if (s === 'bold')   { E.bold   = !E.bold;   document.getElementById('rb-b').classList.toggle('on', E.bold); }
  if (s === 'italic') { E.italic = !E.italic; document.getElementById('rb-i').classList.toggle('on', E.italic); }
  if (s === 'under')  { E.under  = !E.under;  document.getElementById('rb-u').classList.toggle('on', E.under); }
}
export function setAlign(a) {
  E.align = a;
  ['al','ac','ar'].forEach(id => document.getElementById('rb-' + id).classList.remove('on'));
  document.getElementById('rb-a' + a[0]).classList.add('on');
}
export function toggleMenu(id) {
  const it  = document.getElementById(id);
  const was = it.classList.contains('open');
  document.querySelectorAll('.mitem.open').forEach(m => m.classList.remove('open'));
  if (!was) it.classList.add('open');
}
export function toggleThumbs() {
  E.thumbsOn = !E.thumbsOn;
  document.getElementById('thumbpanel').classList.toggle('closed', !E.thumbsOn);
}
export function clip(a) {
  pages[E.pgIdx]?.cv.toBlob(blob => {
    if (navigator.clipboard && window.ClipboardItem) {
      navigator.clipboard.write([new ClipboardItem({'image/png': blob})]);
      toast('Page ' + (a === 'cut' ? 'cut' : 'copied') + ' to clipboard.');
    } else toast('Clipboard API not available in this browser.', 'inf');
  });
}

// ── File menu dispatcher ─────────────────────────────────────
export function mdo(act) {
  document.querySelectorAll('.mitem.open').forEach(m => m.classList.remove('open'));
  // import lazily to avoid circular deps at top level
  import('./export.js').then(({ exportPDF, exportJPG, exportJSON }) => {
    switch (act) {
      case 'dash':     closeCourse(); break;
      case 'newpage':  addPg(); break;
      case 'openh':    import('./app.js').then(({openM}) => { openM('hm'); import('./dashboard.js').then(({renderHist}) => renderHist()); }); break;
      case 'save':     saveAll(); break;
      case 'savepdf':  exportPDF(pages, E); break;
      case 'savejpg':  exportJPG(pages, E); break;
      case 'savejson': exportJSON(E.courseRecord, pages); break;
      case 'hist':     import('./app.js').then(({openM}) => { openM('hm'); import('./dashboard.js').then(({renderHist}) => renderHist()); }); break;
      case 'print':    saveAll().then(() => window.print()); break;
      case 'export':   exportJSON(E.courseRecord, pages); break;
      case 'close':    closeCourse(); break;
    }
  });
}

// Expose getPages for export module
export function getPages() { return pages; }

export function togglePalmReject() {
  E.palmReject = !E.palmReject;
  const btn = document.getElementById('palm-reject-btn');
  if (btn) {
    btn.classList.toggle('on', E.palmReject);
    btn.innerHTML = E.palmReject ? '🖐️ Palm Reject: On' : '🖐️ Palm Reject: Off';
  }
  toast(E.palmReject ? 'Palm rejection enabled (Stylus only)' : 'Palm rejection disabled');
}
