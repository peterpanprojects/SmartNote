// ============================================================
//  utils.js — Shared UI utilities
//  NO imports from other project modules — zero circular deps
// ============================================================

export function toast(msg, type = '') {
  const t = document.createElement('div');
  t.className   = 'toast ' + type;
  t.textContent = msg;
  const box = document.getElementById('toasts');
  if (box) box.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}

export function openM(id)  { document.getElementById(id)?.classList.add('open'); }
export function closeM(id) { document.getElementById(id)?.classList.remove('open'); }

export function confirm2(title, body, cb) {
  const t = document.getElementById('cf-t');
  const b = document.getElementById('cf-b');
  const ok = document.getElementById('cf-ok');
  if (t) t.textContent = title;
  if (b) b.textContent = body;
  openM('cfm');
  if (ok) ok.onclick = () => { closeM('cfm'); cb(); };
}

export function greetText() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export function showScreen(name) {
  ['signup','signin','forgot','newpass','otp','landing'].forEach(s => {
    document.getElementById('screen-' + s)?.classList.toggle('hidden', s !== name);
  });
}

export function setError(id, msg) {
  const el = document.getElementById(id);
  if (el) el.innerHTML = msg ? `<div class="error-msg">${msg}</div>` : '';
}
