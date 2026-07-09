// ============================================================
//  auth.js — Supabase Auth: sign up, sign in, Google OAuth,
//            forgot password, set new password, sign out
// ============================================================
import { db } from './config.js';
import { showScreen, setError, toast } from './utils.js';
import { loadDash } from './dashboard.js';

let otpEmail = '';
let otpType = 'signup'; // 'signup' or 'email' (login)

// ── Show/hide the full-page loading overlay ──────────────────
export function setLoading(on) {
  document.getElementById('auth-loading').classList.toggle('hidden', !on);
}

// ── Route user to dashboard after successful auth ────────────
export function onSignedIn(user) {
  setLoading(false);
  ['signup','signin','forgot','newpass','otp'].forEach(s => {
    const el = document.getElementById('screen-'+s);
    if (el) el.classList.add('hidden');
  });
  loadDash(user);
}

// ── Sign Up ──────────────────────────────────────────────────
export async function handleSignup() {
  const first = document.getElementById('su-first').value.trim();
  const last  = document.getElementById('su-last').value.trim();
  const email = document.getElementById('su-email').value.trim().toLowerCase();
  const pass  = document.getElementById('su-pass').value;
  const pass2 = document.getElementById('su-pass2').value;

  setError('signup-error', '');
  if (!first || !last || !email || !pass || !pass2) {
    setError('signup-error', 'Please fill in every field.'); return;
  }
  if (pass !== pass2) { setError('signup-error', 'Passwords do not match.'); return; }
  if (pass.length < 8) { setError('signup-error', 'Password must be at least 8 characters.'); return; }

  setLoading(true);
  const { error } = await db.auth.signUp({
    email, password: pass,
    options: {
      data: { first_name: first, last_name: last },
    }
  });
  setLoading(false);

  if (error) { setError('signup-error', error.message); console.error('[handleSignup]', error); return; }

  // Redirect to OTP Screen for verification
  otpEmail = email;
  otpType = 'signup';
  document.getElementById('otp-email-display').textContent = email;
  document.getElementById('otp-code').value = '';
  setError('otp-error', '');
  showScreen('otp');
  toast('Confirmation OTP sent! Check your inbox.');
}

// ── Sign In ───────────────────────────────────────────────────────────────────
export async function handleSignin() {
  const email = document.getElementById('si-email').value.trim().toLowerCase();
  const pass  = document.getElementById('si-pass').value;

  setError('signin-error', '');
  if (!email || !pass) { setError('signin-error', 'Enter your email and password.'); return; }

  setLoading(true);
  const { data, error } = await db.auth.signInWithPassword({ email, password: pass });
  // Routing handled by onAuthStateChange SIGNED_IN event in app.js
  // Only hide loader and show error here — never route manually
  if (error) {
    setLoading(false);
    setError('signin-error', error.message);
    console.error('[handleSignin]', error);
    return;
  }
  // Loading will be hidden by the SIGNED_IN event handler
}

// ── Google OAuth ───────────────────────────────────────────────────────────────────
export async function handleGoogleLogin() {
  setLoading(true);
  const { error } = await db.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${window.location.origin}/auth/callback.html` }
  });
  // On success the browser navigates to Google — routing handled by callback.html
  // then SIGNED_IN event fires when returning to app
  if (error) { setLoading(false); toast(error.message, 'err'); console.error('[handleGoogleLogin]', error); }
}

// ── Forgot Password ──────────────────────────────────────────
export async function handleForgot() {
  const email = document.getElementById('fp-contact').value.trim().toLowerCase();
  setError('forgot-error', '');
  if (!email) { setError('forgot-error', 'Enter your registered email address.'); return; }

  setLoading(true);
  const { error } = await db.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/auth/reset.html`
  });
  setLoading(false);

  if (error) { setError('forgot-error', error.message); return; }
  document.getElementById('forgot-error').innerHTML =
    `<div class="info-msg">✉️ Password reset link sent to <strong>${email}</strong>. Check your inbox.</div>`;
}

// ── Set New Password (on auth/reset.html after email link) ───
export async function handleSetNewPassword() {
  const p1 = document.getElementById('np-pass').value;
  const p2 = document.getElementById('np-pass2').value;
  setError('newpass-error', '');
  if (p1.length < 8) { setError('newpass-error', 'Password must be at least 8 characters.'); return; }
  if (p1 !== p2) { setError('newpass-error', 'Passwords do not match.'); return; }

  setLoading(true);
  const { error } = await db.auth.updateUser({ password: p1 });
  setLoading(false);

  if (error) { setError('newpass-error', error.message); return; }
  toast('Password updated — please sign in.');
  showScreen('signin');
}

// ── Sign Out ─────────────────────────────────────────────────
export async function signOut() {
  await db.auth.signOut();
  document.getElementById('screen-dashboard').classList.remove('active');
  document.getElementById('screen-editor').classList.remove('active');
  showScreen('signin');
}

// ── OTP Helpers ──────────────────────────────────────────────
export function toggleSigninMode(useOtp) {
  const passField = document.getElementById('si-pass-field');
  const forgotLink = document.getElementById('si-forgot-link');
  const submitBtn = document.getElementById('si-submit-btn');
  const otpBtn = document.getElementById('si-otp-btn');
  const toggleMode = document.getElementById('si-toggle-mode');
  const toggleModeBack = document.getElementById('si-toggle-mode-back');

  setError('signin-error', '');

  if (useOtp) {
    passField.classList.add('hidden');
    forgotLink.classList.add('hidden');
    submitBtn.classList.add('hidden');
    otpBtn.classList.remove('hidden');
    toggleMode.classList.add('hidden');
    toggleModeBack.classList.remove('hidden');
  } else {
    passField.classList.remove('hidden');
    forgotLink.classList.remove('hidden');
    submitBtn.classList.remove('hidden');
    otpBtn.classList.add('hidden');
    toggleMode.classList.remove('hidden');
    toggleModeBack.classList.add('hidden');
  }
}

export async function handleSendOtpLogin() {
  const email = document.getElementById('si-email').value.trim().toLowerCase();
  setError('signin-error', '');
  if (!email) { setError('signin-error', 'Please enter your email first.'); return; }

  setLoading(true);
  const { error } = await db.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true
    }
  });
  setLoading(false);

  if (error) {
    setError('signin-error', error.message);
    return;
  }

  otpEmail = email;
  otpType = 'email';
  document.getElementById('otp-email-display').textContent = email;
  document.getElementById('otp-code').value = '';
  setError('otp-error', '');
  showScreen('otp');
  toast('Verification OTP sent! Check your inbox.');
}

export async function handleVerifyOtp() {
  const code = document.getElementById('otp-code').value.trim();
  setError('otp-error', '');
  if (code.length !== 6 || isNaN(code)) {
    setError('otp-error', 'Please enter a valid 6-digit code.');
    return;
  }

  setLoading(true);
  const { data, error } = await db.auth.verifyOtp({
    email: otpEmail,
    token: code,
    type: otpType
  });

  if (error) {
    setLoading(false);
    setError('otp-error', error.message);
    return;
  }
}

export async function handleResendOtp() {
  setError('otp-error', '');
  setLoading(true);
  let error;
  if (otpType === 'signup') {
    const { error: err } = await db.auth.resend({
      type: 'signup',
      email: otpEmail
    });
    error = err;
  } else {
    const { error: err } = await db.auth.signInWithOtp({
      email: otpEmail
    });
    error = err;
  }
  setLoading(false);

  if (error) {
    setError('otp-error', error.message);
  } else {
    toast('Code resent successfully!');
  }
}

