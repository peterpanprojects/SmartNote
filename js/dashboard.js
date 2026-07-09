// ============================================================
//  dashboard.js — Course CRUD via Supabase DB + UI rendering
// ============================================================
import { db } from './config.js';
import { toast, openM, closeM, confirm2, greetText } from './utils.js';
import { signOut } from './auth.js';
import { openCourse } from './editor.js';

const COLORS  = ['#2F6F62','#E8A33D','#2563EB','#9333EA','#C0392B','#0891B2','#EA580C'];
const EMOJIS  = ['📘','📗','📙','📕','📔','📓','🔬','⚗️','🔭','📐','✏️','🎨','💡','🌍','💻','📊','🧮','🧪'];
let selEmoji  = '📘';
let CURR_USER = null;

// Expose signOut to window so the inline onclick in HTML can call it
window.signOut = signOut;

// ── Load dashboard ────────────────────────────────────────────
export async function loadDash(user) {
  CURR_USER = user;
  console.log('[loadDash] user:', user?.email);

  // Show dashboard frame immediately — before any async DB work
  document.getElementById('screen-editor').classList.remove('active');
  document.getElementById('screen-dashboard').classList.add('active');

  // Hide any remaining auth screens
  ['signup','signin','forgot','newpass','otp','landing'].forEach(s => {
    document.getElementById('screen-' + s)?.classList.add('hidden');
  });

  // User metadata from Supabase Auth
  const meta  = user.user_metadata || {};
  const first = meta.first_name || meta.full_name?.split(' ')[0] || user.email?.split('@')[0] || 'User';
  const last  = meta.last_name  || meta.full_name?.split(' ').slice(1).join(' ') || '';
  const ini   = ((first[0] || '') + (last[0] || '')).toUpperCase() || '?';

  document.getElementById('av').textContent    = ini;
  document.getElementById('uname').textContent = first + (last ? ' ' + last : '');
  document.getElementById('greet').textContent = greetText() + ', ' + first + '!';

  try {
    await renderCourseGrid();
  } catch (err) {
    console.error('[renderCourseGrid] unexpected error:', err);
    toast('Failed to load courses. Check the browser console for details.', 'err');
  }
}


// ── Fetch + render courses ────────────────────────────────────
export async function renderCourseGrid() {
  const g = document.getElementById('course-grid');
  g.innerHTML = '<div class="empty"><div class="ei">⏳</div><p>Loading courses…</p></div>';

  const { data: courses, error } = await db
    .from('courses')
    .select('*,pages:pages!pages_course_id_fkey(*)')
    .order('time_created', { ascending: false });

  if (error) { toast('Failed to load courses: ' + error.message, 'err'); return; }

  // Stats
  const totalPages = courses.reduce((s, c) => s + (c.pages?.[0]?.count || 0), 0);
  document.getElementById('st-c').textContent = courses.length;
  document.getElementById('st-p').textContent = totalPages;

  if (!courses.length) {
    g.innerHTML = '<div class="empty"><div class="ei">📂</div><p>No courses yet — click "+ New Course" to get started!</p></div>';
    return;
  }

  g.innerHTML = courses.map((c, i) => `
    <div class="ccard" id="cc-${c.id}" onclick="window._openCourse('${c.id}')">
      <div class="ccard-bar" style="background:${COLORS[i % COLORS.length]}"></div>
      <button class="cdel" onclick="window._delCourse(event,'${c.id}')">✕</button>
      <span class="cci">${c.icon || '📘'}</span>
      <div class="ccn">${esc(c.name)}</div>
      <div class="ccl">${esc(c.level || '')}</div>
      <div class="ccm">${c.date_created || ''}</div>
    </div>
  `).join('');
}

// expose to window so inline onclick can reach them
window._openCourse = (id) => openCourse(id);
window._delCourse  = (ev, id) => delCourse(ev, id);

// ── New Course Modal ──────────────────────────────────────────
export function openNCModal() {
  selEmoji = '📘';
  document.getElementById('nc-emoji').innerHTML = EMOJIS.map(e =>
    `<button class="eopt${e===selEmoji?' sel':''}" onclick="window._selE(this,'${e}')" type="button">${e}</button>`
  ).join('');
  const now = new Date();
  document.getElementById('nc-date').value  = now.toISOString().slice(0, 10);
  document.getElementById('nc-time').value  = now.toTimeString().slice(0, 5);
  document.getElementById('nc-name').value  = '';
  document.getElementById('nc-level').value = '';
  openM('ncm');
}
window._selE = (el, e) => {
  selEmoji = e;
  document.querySelectorAll('#nc-emoji .eopt').forEach(b => b.classList.remove('sel'));
  el.classList.add('sel');
};

// ── Create Course ─────────────────────────────────────────────
export async function createCourse() {
  const name  = document.getElementById('nc-name').value.trim();
  const date  = document.getElementById('nc-date').value;
  const time  = document.getElementById('nc-time').value;
  const level = document.getElementById('nc-level').value.trim();
  const mode  = document.getElementById('nc-mode').value;
  if (!name) { toast('Give the course a name first.', 'err'); return; }

  const { data: course, error } = await db
    .from('courses')
    .insert({
      user_id:      CURR_USER.id,
      name,
      icon:         selEmoji,
      level,
      date_created: date,
      time_created: time ? `${date}T${time}:00` : new Date().toISOString(),
      default_mode: mode,
    })
    .select()
    .single();

  if (error) { toast('Error: ' + error.message, 'err'); return; }

  // Create first blank page record
  await db.from('pages').insert({ course_id: course.id, page_index: 0, mode });

  closeM('ncm');
  toast(selEmoji + ' "' + name + '" created!');
  await renderCourseGrid();
  openCourse(course.id);
}

// ── Delete Course ─────────────────────────────────────────────
export async function delCourse(ev, id) {
  ev.stopPropagation();
  const card = document.getElementById('cc-' + id);
  const name = card?.querySelector('.ccn')?.textContent || 'this course';
  confirm2('Delete "' + name + '"?', 'All pages will be permanently deleted.', async () => {
    // Delete storage files for this course first
    await _deleteStorageForCourse(id);
    const { error } = await db.from('courses').delete().eq('id', id);
    if (error) { toast('Delete failed: ' + error.message, 'err'); return; }
    toast('Deleted "' + name + '"');
    await renderCourseGrid();
  });
}

async function _deleteStorageForCourse(courseId) {
  // List and remove all files under {user_id}/{courseId}/
  const { data: files } = await db.storage
    .from('canvas-pages')
    .list(`${CURR_USER.id}/${courseId}`);
  if (files?.length) {
    const paths = files.map(f => `${CURR_USER.id}/${courseId}/${f.name}`);
    await db.storage.from('canvas-pages').remove(paths);
  }
}

// ── History modal ─────────────────────────────────────────────
export async function renderHist() {
  const list = document.getElementById('hlist');
  list.innerHTML = '<p style="color:var(--t3);text-align:center;padding:16px">Loading…</p>';

  const { data: courses } = await db
    .from('courses')
    .select('id,name,icon,level,date_created')
    .order('time_created', { ascending: false })
    .limit(12);

  if (!courses?.length) {
    list.innerHTML = '<p style="color:var(--t3);text-align:center;padding:16px">No courses yet.</p>';
    return;
  }
  list.innerHTML = courses.map(c => `
    <div style="padding:11px;background:var(--paper-dark);border-radius:8px;cursor:pointer;display:flex;align-items:center;gap:12px"
         onclick="closeM('hm');window._openCourse('${c.id}')">
      <span style="font-size:22px">${c.icon}</span>
      <div>
        <div style="font-weight:700;font-size:13px">${esc(c.name)}</div>
        <div style="font-size:11px;color:var(--t3)">${esc(c.level||'')} · ${c.date_created||''}</div>
      </div>
    </div>
  `).join('');
}

export function getCurrentUser() { return CURR_USER; }

function esc(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
