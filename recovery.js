'use strict';
(() => {
  // Old emailed links are no longer accepted. Remove any obsolete credential
  // parameters before rendering. Recovery now uses an explicitly typed OTP.
  const url = new URL(location.href);
  const oldLink = !!(url.search || url.hash);
  if (oldLink) history.replaceState(null, '', url.pathname);
  const key = 'fv-beta-recovery-otp-v1';
  const endpoint = 'https://tyvyujedkecxdqdbuoii.supabase.co';
  const anon = 'sb_publishable_WOe7hd0LVbJ1jOg4XqpsxA_GjIa4-zP';
  // The recovery session is not persisted and is unrelated to the farm session.
  const memory = new Map();
  const storage = { getItem:k=>memory.get(k)??null, setItem:(k,v)=>{memory.set(k,v)}, removeItem:k=>{memory.delete(k)} };
  document.addEventListener('DOMContentLoaded', () => {
    const el = id=>document.getElementById(id);
    const request=el('request'), verify=el('verify'), change=el('change');
    const say=(message,error=false)=>{el('status').textContent=message;el('status').classList.toggle('error',error)};
    const show=form=>{for(const f of [request,verify,change])f.hidden=f!==form};
    let email='', verified=false, busy=false, client;
    try {
      client=window.supabase.createClient(endpoint,anon,{auth:{storageKey:key,storage,flowType:'implicit',persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
    } catch {say('Password recovery is unavailable. Reload the page and try again.',true);return}
    const next=message=>{
      el('verifyEmail').textContent=email;
      el('code').value='';
      show(verify);say(message);el('code').focus();
    };
    async function clearSession(){
      verified=false;
      // A failed sign-out is not allowed to retain a session in browser storage.
      try{await client.auth.signOut({scope:'local'})}catch{}
      memory.clear();
    }
    request.addEventListener('submit',async event=>{
      event.preventDefault();if(busy||!request.reportValidity())return;
      busy=true;const btn=request.querySelector('button[type="submit"]');btn.disabled=true;
      el('haveCode').disabled=true;
      try{
        email=el('email').value.trim().toLowerCase();say('Requesting your reset code…');
        const {error}=await client.auth.resetPasswordForEmail(email);
        if(error?.status===429){next('Please wait before requesting another code. If you received one, enter the newest code now.');return}
        // Identical result for registered/nonregistered addresses.
        next('If this address can receive a reset code, check your inbox and spam folder.');
      }catch{say('Could not request a code. Check your connection and try again.',true)}
      finally{busy=false;btn.disabled=false;el('haveCode').disabled=false}
    });
    el('haveCode').addEventListener('click',()=>{if(busy||!request.reportValidity())return;email=el('email').value.trim().toLowerCase();next('Enter the newest code you received.')});
    el('back').addEventListener('click',()=>{if(busy)return;el('code').value='';email='';show(request);say('You can enter your email again and request a fresh code.')});
    verify.addEventListener('submit',async event=>{
      event.preventDefault();if(busy||!email||!verify.reportValidity())return;
      const token=el('code').value.trim();
      if(!/^[0-9]{6,10}$/.test(token)){say('Enter the numeric code from your email.',true);return}
      busy=true;const btn=verify.querySelector('button[type="submit"]');btn.disabled=true;el('back').disabled=true;
      say('Verifying code…');
      try{
        const {data,error}=await client.auth.verifyOtp({email,token,type:'recovery'});
        if(error||!data?.session||!data.user||data.user.email?.toLowerCase()!==email){
          if(data?.session)await clearSession();
          say(error?.status===429?'Too many attempts. Wait before trying again.':'This code is incorrect or expired. Use the newest code or request another.',true);return;
        }
        const {data:checked,error:checkError}=await client.auth.getUser();
        if(checkError||checked?.user?.id!==data.user.id){await clearSession();say('Could not verify your account. Request a fresh code.',true);return}
        verified=true;el('code').value='';show(change);say('Email verified. Choose your new password.');el('password').focus();
      }catch{await clearSession();say('Could not verify the code. Check your connection or request another code.',true)}
      finally{busy=false;btn.disabled=false;el('back').disabled=false}
    });
    change.addEventListener('submit',async event=>{
      event.preventDefault();
      if(!verified||busy)return;
      const password=el('password'),confirmation=el('confirm');
      confirmation.setCustomValidity(password.value===confirmation.value?'':'Passwords must match.');
      if(!change.reportValidity())return;
      busy=true;const btn=change.querySelector('button[type="submit"]');btn.disabled=true;say('Updating password…');
      try{
        const {error}=await client.auth.updateUser({password:password.value});
        if(error){say('Unable to update your password. Choose a strong, different password, or return to sign-in to request a new code.',true);return}
        await clearSession();change.reset();email='';show(null);say('Password updated! Return to FlockVault and sign in with your new password.');
      }catch{say('Could not update password. Check your connection and try again.',true)}
      finally{busy=false;btn.disabled=false}
    });
    el('confirm').addEventListener('input',()=>el('confirm').setCustomValidity(''));
    el('password').addEventListener('input',()=>el('confirm').setCustomValidity(''));
    show(request);say(oldLink?'Old reset links are no longer used. Request a new reset code here.':'');
  });
})();
