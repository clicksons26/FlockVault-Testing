'use strict';
(() => {
  // Capture the single-use PKCE code before any third-party script loads; never
  // accept implicit bearer tokens or leave credentials in the address bar.
  const url = new URL(location.href);
  const code = url.searchParams.get('code');
  const attempt = url.searchParams.get('attempt');
  const flowId = url.searchParams.get('sb_flow_id');
  const linkError = ['error','error_code','error_description'].some(k => url.searchParams.has(k)) || !!url.hash;
  if (url.search || url.hash) history.replaceState(null, '', url.pathname);
  const key = 'fv-beta-recovery-v1';
  const marker = key + '-pending';
  const verifier = key + '-code-verifier';
  const isVerifier = k => k === verifier || (k.startsWith(key + '-flow') && k.endsWith('-code-verifier'));
  const redirect = 'https://clicksons26.github.io/FlockVault-Testing/recover.html';
  const endpoint = 'https://tyvyujedkecxdqdbuoii.supabase.co';
  const anon = 'sb_publishable_WOe7hd0LVbJ1jOg4XqpsxA_GjIa4-zP';
  const ttl = 60 * 60 * 1000;
  const memory = new Map();
  // Only the short-lived PKCE verifier persists across the email-link navigation.
  // Recovery session tokens stay in memory and never touch the farm session.
  const storage = {
    getItem: k => isVerifier(k) ? localStorage.getItem(k) : memory.get(k) ?? null,
    setItem: (k, value) => isVerifier(k) ? localStorage.setItem(k, value) : memory.set(k, value),
    removeItem: k => isVerifier(k) ? localStorage.removeItem(k) : memory.delete(k)
  };
  function clearPending() {
    localStorage.removeItem(marker);
    for (const k of Object.keys(localStorage)) if (isVerifier(k)) localStorage.removeItem(k);
  }
  document.addEventListener('DOMContentLoaded', async () => {
    const el = id => document.getElementById(id);
    const request = el('request'), change = el('change');
    const say = (message, error = false) => { el('status').textContent = message; el('status').classList.toggle('error', error); };
    const showRequest = (message, error = false) => { request.hidden = false; change.hidden = true; say(message, error); };
    let client, verified = false;
    try {
      // Detect storage restrictions before trying to send an email.
      localStorage.setItem(key + '-probe', '1'); localStorage.removeItem(key + '-probe');
      client = window.supabase.createClient(endpoint, anon, { auth: { storageKey: key, storage, flowType: 'pkce', persistSession: true, autoRefreshToken: false, detectSessionInUrl: false } });
    } catch {
      say('Password recovery is unavailable. Use a regular browser with site storage enabled and try again.', true);
      return;
    }
    request.addEventListener('submit', async event => {
      event.preventDefault();
      const btn = request.querySelector('button');
      if (btn.disabled || !request.reportValidity()) return;
      btn.disabled = true; say('Requesting your reset link…');
      try {
        const email = el('email').value.trim().toLowerCase();
        const nonce = crypto.randomUUID();
        clearPending();
        localStorage.setItem(marker, JSON.stringify({ nonce, email, at: Date.now() }));
        const {error} = await client.auth.resetPasswordForEmail(email, {redirectTo: redirect + '?attempt=' + encodeURIComponent(nonce)});
        if (error) {
          clearPending();
          // Do not expose whether the address is registered.
          if (error.status === 429) { say('Please wait before requesting another reset link.', true); return; }
          say('If the address can receive a password reset, check your email and spam folder. If nothing arrives, contact support.');
          return;
        }
        say('If the address can receive a password reset, check your email and spam folder. Open the newest link in this same browser.');
      } catch {
        clearPending(); say('Could not request a reset link. Check your connection and try again.', true);
      } finally { btn.disabled = false; }
    });
    change.addEventListener('submit', async event => {
      event.preventDefault();
      if (!verified) return;
      const btn = change.querySelector('button');
      const password = el('password'), confirmation = el('confirm');
      confirmation.setCustomValidity(password.value === confirmation.value ? '' : 'Passwords must match.');
      if (btn.disabled || !change.reportValidity()) return;
      btn.disabled = true; say('Updating password…');
      try {
        const {error} = await client.auth.updateUser({ password: password.value });
        if (error) { say('Unable to update the password. Choose a strong password or request a fresh link if this one expired.', true); return; }
        verified = false; change.reset(); change.hidden = true;
        // End only the isolated recovery session, not the separate farm session.
        try { await client.auth.signOut({scope:'local'}); } catch {}
        memory.clear(); clearPending();
        say('Password updated. Return to FlockVault and sign in with your new password.');
      } catch { say('Could not update the password. Check your connection and try again.', true); }
      finally { btn.disabled = false; }
    });
    el('confirm').addEventListener('input', () => el('confirm').setCustomValidity(''));
    el('password').addEventListener('input', () => el('confirm').setCustomValidity(''));
    let pending;
    try { pending = JSON.parse(localStorage.getItem(marker) || 'null'); } catch {}
    if (pending && (!Number.isFinite(pending.at) || Date.now() - pending.at > ttl || Date.now() < pending.at)) { clearPending(); pending = null; }
    if (linkError) { showRequest('This reset link could not be verified. Request a fresh link on this device.', true); return; }
    if (!code) { showRequest(''); return; }
    if (!pending || pending.nonce !== attempt || !localStorage.getItem(flowId ? key + '-flow-' + flowId + '-code-verifier' : verifier)) {
      showRequest('Open the newest link in the same browser where you requested it, or request a new one here.', true); return;
    }
    say('Verifying your reset link…');
    try {
      const {data,error} = await client.auth.exchangeCodeForSession(code, flowId ? {flowId} : undefined);
      if (error || !data?.session || !data?.user || data.user.email?.toLowerCase() !== pending.email || data.redirectType !== 'recovery') throw Error('Invalid reset');
      const {data:checked,error:checkError} = await client.auth.getUser();
      if (checkError || checked?.user?.id !== data.user.id) throw Error('Invalid session');
      clearPending(); verified = true; request.hidden = true; change.hidden = false;
      say('Email verified. Enter your new password.'); el('password').focus();
    } catch {
      clearPending(); try { await client.auth.signOut({scope:'local'}); } catch {}
      memory.clear(); showRequest('This reset link has expired or cannot be verified. Request a fresh link.', true);
    }
  });
})();
