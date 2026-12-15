'use strict';

window.fvInitFoundingFlock = () => {
  const element = id => document.getElementById(id);
  const panel = element('fvFoundingFlock');
  const signup = element('fvFoundingSignup');
  const resend = element('fvFoundingResend');
  const fields = signup.elements;
  const resendEmail = resend.elements.namedItem('email');
  const resendButton = resend.querySelector('button');
  const resendToggle = element('fvFoundingResendOpen');
  const confirmation = document.documentElement.dataset.foundingConfirmation;
  const emailRedirectTo = 'https://clicksons26.github.io/FlockVault-Testing/?founding-flock=confirm';

  // TESTING permits legacy engineering-only invitations with no founding code.
  // A real founding invite MUST have its server-issued code; BETA will require it.
  const codeLabel = document.createElement('label');
  codeLabel.textContent = 'Founding invitation code (if provided)';
  const codeInput = document.createElement('input');
  codeInput.name = 'founding_code';
  codeInput.type = 'password';
  codeInput.autocomplete = 'off';
  codeInput.maxLength = 64;
  codeInput.pattern = '[a-f0-9]{64}';
  codeInput.placeholder = 'Your private single-use code';
  codeLabel.append(codeInput);
  fields.namedItem('password').closest('label').before(codeLabel);

  function showForm(confirming = false) {
    panel.classList.remove('hidden');
    element('fvAccountFormSlot').classList.add('hidden');
    element('fvFoundingOpen').classList.add('hidden');
    signup.classList.toggle('hidden', confirming);
    element('fvFoundingIntro').classList.toggle('hidden', confirming);
    element('fvFoundingTitle').focus();
  }

  function showResend(open) {
    resend.classList.toggle('hidden', !open);
    resendToggle.setAttribute('aria-expanded', String(open));
  }

  function showSignIn() {
    panel.classList.add('hidden');
    element('fvAccountFormSlot').classList.remove('hidden');
    element('fvFoundingOpen').classList.remove('hidden');
    element('email').focus();
  }

  function message(id, value, error = false) {
    const status = element(id);
    status.textContent = value;
    status.style.color = error ? '#a22525' : '';
  }

  // Keep signup/resend separate from the signed-in farm session. Even if email
  // confirmation is disabled server-side, this client cannot persist a session.
  function auth() {
    return window.fvTestingClient(element('url').defaultValue, element('key').defaultValue, {
      auth: { persistSession: false, autoRefreshToken: false }
    }).auth;
  }

  function retryMessage(error) {
    if (error?.status === 429) return 'Too many attempts. Wait a few minutes and try again.';
    // Signup trigger failures can return 500 and need the neutral response.
    if (error?.name === 'AuthRetryableFetchError' || [502, 503, 504].includes(error?.status)) {
      return 'The service is temporarily unavailable. Check your connection and try again.';
    }
    return '';
  }

  function validateSignup() {
    for (const name of ['display_name', 'farm_name']) {
      const field = fields.namedItem(name);
      field.setCustomValidity(field.value.trim() ? '' : 'Enter a name.');
    }
    const password = fields.namedItem('password');
    const confirm = fields.namedItem('confirmPassword');
    password.setCustomValidity(password.value.length >= 12 ? '' : 'Use at least 12 characters.');
    confirm.setCustomValidity(confirm.value === password.value ? '' : 'Passwords must match.');
    return signup.reportValidity();
  }

  element('fvFoundingOpen').onclick = () => {
    showForm();
    message('fvFoundingStatus', '');
  };
  function clearPasswords() {
    for (const name of ['password', 'confirmPassword', 'founding_code']) {
      const field = fields.namedItem(name);
      field.value = '';
      field.setCustomValidity('');
    }
  }

  element('fvFoundingBack').onclick = () => {
    clearPasswords();
    showSignIn();
  };
  element('fvAccountClose').addEventListener('click', clearPasswords);
  element('fvAccountToggle').addEventListener('click', () => {
    if (element('fvAccountDrawer').classList.contains('hidden')) clearPasswords();
  });
  resendToggle.onclick = () => {
    const open = resend.classList.contains('hidden');
    showResend(open);
    if (open) resendEmail.focus();
  };

  signup.addEventListener('input', () => {
    for (const name of ['display_name', 'farm_name', 'password', 'confirmPassword', 'founding_code']) {
      fields.namedItem(name).setCustomValidity('');
    }
  });
  signup.addEventListener('submit', async event => {
    event.preventDefault();
    const fieldset = element('fvFoundingFields');
    if (fieldset.disabled || !validateSignup()) return;

    const email = fields.namedItem('email').value.trim();
    const password = fields.namedItem('password');
    fieldset.disabled = true;
    message('fvFoundingStatus', 'Submitting registration…');
    try {
      const { error } = await auth().signUp({
        email,
        password: password.value,
        options: {
          emailRedirectTo,
          data: {
            display_name: fields.namedItem('display_name').value.trim(),
            farm_name: fields.namedItem('farm_name').value.trim(),
            ...(codeInput.value.trim() ? { founding_code: codeInput.value.trim() } : {})
          }
        }
      });
      const retry = retryMessage(error);
      if (retry || error?.code === 'weak_password') {
        message('fvFoundingStatus', retry || 'Choose a stronger password and try again.', true);
        return;
      }

      // Use the same response for successful, duplicate, and rejected signups.
      signup.reset();
      resendEmail.value = email;
      showResend(true);
      message('fvFoundingStatus', 'If registration can be completed, you’ll receive a confirmation email. Open the link, then sign in. Check your spam folder or resend the email if it doesn’t arrive. If you still need help, contact the person who invited you.');
    } catch {
      message('fvFoundingStatus', 'Registration is temporarily unavailable. Please try again.', true);
    } finally {
      clearPasswords();
      fieldset.disabled = false;
    }
  });

  resend.addEventListener('submit', async event => {
    event.preventDefault();
    if (resendButton.disabled || !resend.reportValidity()) return;
    resendButton.disabled = true;
    message('fvFoundingResendStatus', 'Requesting confirmation email…');
    try {
      const { error } = await auth().resend({
        type: 'signup',
        email: resendEmail.value.trim(),
        options: { emailRedirectTo }
      });
      const retry = retryMessage(error);
      message('fvFoundingResendStatus',
        retry || 'If the address can receive a confirmation email, it will arrive shortly. Check your spam folder.',
        Boolean(retry));
    } catch {
      message('fvFoundingResendStatus', 'Unable to request an email right now. Please try again.', true);
    } finally {
      resendButton.disabled = false;
    }
  });

  signup.inert = false;
  resend.inert = false;

  if (confirmation) {
    element('fvAccountDrawer').classList.remove('hidden');
    element('fvAccountToggle').setAttribute('aria-expanded', 'true');
    if (confirmation === 'sign-in') {
      message('status', 'You can now sign in with your Founding Flock email and password.');
      showSignIn();
    } else {
      showForm(true);
      showResend(true);
      message('fvFoundingStatus', 'This confirmation link could not be completed. If you already confirmed your email, sign in. You can also request a new link.', true);
    }
  }
  return Boolean(confirmation);
};

window.fvInitFounderBadge = readAccount => {
  const parent = document.querySelector('#fvAccountBar .fvAccountName');
  if (!parent) return () => {};
  const badge = document.createElement('small');
  badge.style.cssText = 'display:none;font-size:11px;color:#deedca;margin-top:2px;font-weight:700';
  badge.textContent = '🌿 Founding Flock · Lifetime free';
  parent.append(badge);
  let seq = 0;
  let last = '';
  function sync() {
    const a = readAccount();
    const eligible = a?.api?.supabaseUrl === 'https://tyvyujedkecxdqdbuoii.supabase.co' && a?.ctx?.farm_id && a?.me?.id;
    const key = eligible ? a.me.id + ':' + a.ctx.farm_id : '';
    if (key === last) return;
    last = key;
    const request=++seq;
    badge.style.display = 'none';
    if (!eligible) return;
    a.api.from('fv_founder_entitlements').select('slot_no,lifetime_free').eq('user_id',a.me.id).maybeSingle().then(({data,error})=>{
      const current=readAccount();
      if (request!==seq || current?.me?.id!==a.me.id || current?.api!==a.api || error || data?.lifetime_free!==true) return;
      badge.style.display='block';
    }).catch(()=>{});
  }
  sync();
  return sync;
};
