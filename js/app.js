import { db } from './config.js';
import { showScreen, setError, toast, openM, closeM, confirm2, greetText } from './utils.js';
import { onSignedIn, signOut, handleSignup, handleSignin,
         handleGoogleLogin, handleForgot, handleSetNewPassword,
         handleSendOtpLogin, handleVerifyOtp, handleResendOtp, toggleSigninMode } from './auth.js';
import { loadDash, openNCModal, createCourse, renderHist } from './dashboard.js';
import {
  openCourse, closeCourse, addPg, delPg, navPg, saveAll,
  setPageMode, setTool, pickC, setCC, setSz, setOpac,
  setZoom, adjZ, toggleInputMode, toggleRibbon, toggleThumbs,
  fontProp, fontStyle, setAlign, toggleMenu, clip, mdo,
  undoA, redoA, clearPage, togglePalmReject
} from './editor.js';
// ── Auth state listener — single source of truth for routing ──
db.auth.onAuthStateChange((event, session) => {
  const loading = document.getElementById('auth-loading');
  console.log('[Auth]', event, session?.user?.email);

  if (event === 'INITIAL_SESSION') {
    loading?.classList.add('hidden');
    if (session) {
      onSignedIn(session.user);
    } else {
      showScreen('landing');
    }
    return;
  }

  // Fresh sign-in (email/password or OAuth redirect)
  if (event === 'SIGNED_IN') {
    loading?.classList.add('hidden');
    if (session) onSignedIn(session.user);
    return;
  }

  if (event === 'SIGNED_OUT') {
    showScreen('landing');
    return;
  }
});

// ── Expose all handlers to window (for inline HTML onclick) ──
Object.assign(window, {
  // Auth
  showScreen,
  handleSignup,
  handleSignin,
  handleGoogleLogin,
  handleForgot,
  handleSetNewPassword,
  signOut,
  handleSendOtpLogin,
  handleVerifyOtp,
  handleResendOtp,
  toggleSigninMode,
  // Dashboard
  openNCModal,
  createCourse,
  openCourse,
  // Modals
  openM, closeM,
  renderHist,
  // Editor
  setPageMode, setTool, pickC, setCC, setSz, setOpac,
  setZoom, adjZ, toggleInputMode, toggleRibbon, toggleThumbs,
  fontProp, fontStyle, setAlign, toggleMenu, clip, mdo,
  undoA, redoA, clearPage, togglePalmReject,
  addPg, delPg,
  navPg: (d) => navPg(d),
});

// ── Keyboard shortcuts ────────────────────────────────────────
document.addEventListener('keydown', e => {
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
  const ctrl     = e.ctrlKey || e.metaKey;
  const edActive = document.getElementById('screen-editor').classList.contains('active');

  if (ctrl) {
    if (e.key === 's')          { e.preventDefault(); if (edActive) saveAll(); return; }
    if (e.key === 'z')          { e.preventDefault(); if (edActive) { e.shiftKey ? redoA() : undoA(); } return; }
    if (e.key === 'y')          { e.preventDefault(); if (edActive) redoA(); return; }
    if (e.key === 'p' && edActive) { e.preventDefault(); saveAll().then(() => window.print()); return; }
    if (e.key === 'ArrowRight' && edActive) { e.preventDefault(); navPg(1); return; }
    if (e.key === 'ArrowLeft'  && edActive) { e.preventDefault(); navPg(-1); return; }
    if ((e.key === '+' || e.key === '=') && edActive) { e.preventDefault(); adjZ(.25); return; }
    if (e.key === '-' && edActive) { e.preventDefault(); adjZ(-.25); return; }
  } else if (edActive) {
    switch (e.key) {
      case 'p': case 'P': setTool('pen');      break;
      case 'b': case 'B': setTool('ball');     break;
      case 'f': case 'F': setTool('fountain'); break;
      case 'h': case 'H': setTool('hl');       break;
      case 'e': case 'E': setTool('eraser');   break;
      case 't': case 'T': setTool('text');     break;
      case 'l': case 'L': setTool('line');     break;
    }
  }
});

// ── Close menus on outside click ─────────────────────────────
document.addEventListener('click', e => {
  if (!e.target.closest('.mitem'))
    document.querySelectorAll('.mitem.open').forEach(m => m.classList.remove('open'));
});
