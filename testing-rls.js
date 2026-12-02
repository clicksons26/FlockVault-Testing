'use strict';

window.fvInitTestingRls = readAccount => {
  if (location.origin !== 'https://clicksons26.github.io' ||
      !['/FlockVault-Testing/', '/FlockVault-Testing/index.html'].includes(location.pathname)) return;

  const testingProject = 'https://tyvyujedkecxdqdbuoii.supabase.co';
  const farmA = '9d52f6eb-99de-4a14-91c0-0da0f8a72d03';
  const farmB = 'a8742b4c-4cc9-44de-862e-884952a5c463';
  const birdA = '9743440c-0b16-4902-a69a-3b711356a60e';
  const panel = document.getElementById('fvTestingRls');
  const button = document.getElementById('fvTestingRlsRun');
  const status = document.getElementById('fvTestingRlsStatus');
  const results = document.getElementById('fvTestingRlsResults');
  const labels = ['Own farm', 'Own membership', 'Farm A farm', 'Farm A memberships', 'Farm A test bird'];
  let activeUserId;
  let running = false;

  function eligible({ api, ctx, me }) {
    return api?.supabaseUrl === testingProject && ctx?.farm_id === farmB &&
      ctx.role === 'owner' && Boolean(me?.id);
  }

  function report(index, outcome, count = null, error = '') {
    const rows = count === null ? 'Rows unavailable' : `Rows ${count}`;
    results.children[index].textContent =
      `${labels[index]} · ${outcome} · ${rows}${error ? ` · ${error}` : ''}`;
  }

  function reset() {
    status.textContent = '';
    results.replaceChildren(...labels.map(() => document.createElement('li')));
    labels.forEach((_, index) => report(index, 'NOT TESTED'));
  }

  function update() {
    const account = readAccount();
    const userId = eligible(account) ? account.me.id : undefined;
    panel.classList.toggle('hidden', !userId);
    if (activeUserId !== userId) reset();
    activeUserId = userId;
  }

  // Display database and PostgREST codes. Auth errors can use an HTTP status.
  function errorCode(error, http) {
    if (/^(?:[0-9A-Z]{5}|PGRST\d{3})$/.test(error?.code ?? '')) {
      return `Error ${error.code}`;
    }
    return http > 0 ? `HTTP ${http}` : 'Request error';
  }

  button.addEventListener('click', async () => {
    const account = readAccount();
    if (running || !eligible(account)) return;
    const { api, me } = account;
    const stillActive = () => {
      const current = readAccount();
      return eligible(current) && current.api === api && current.me.id === me.id;
    };

    running = true;
    button.disabled = true;
    results.hidden = true;
    reset();
    status.textContent = 'Verifying the Farm B session…';

    try {
      const { data, error } = await api.auth.getUser();
      if (!stillActive()) return;
      if (error || data?.user?.id !== me.id) {
        status.textContent = error
          ? `Farm B session verification failed. ${errorCode(error, error.status)}.`
          : 'Farm B session could not be verified.';
        return;
      }

      const count = (table, column) => api.from(table).select(column, { head: true, count: 'exact' });
      async function check(index, query, expected) {
        try {
          const { count: rows, error, status: http } = await query;
          if (!stillActive()) return false;
          if (error || !(http >= 200 && http < 300) || !Number.isSafeInteger(rows) || rows < 0) {
            report(index, 'NOT TESTED', null, error || !(http >= 200 && http < 300) ? errorCode(error, http) : 'Count unavailable');
            return false;
          }
          const passed = rows === expected;
          report(index, passed ? 'PASS' : 'FAIL', rows);
          return passed;
        } catch {
          if (stillActive()) report(index, 'NOT TESTED', null, 'Request error');
          return false;
        }
      }

      status.textContent = 'Checking Farm B access…';
      const controls = await Promise.all([
        check(0, count('farms', 'id').eq('id', farmB), 1),
        check(1, count('farm_members', 'farm_id').eq('farm_id', farmB).eq('user_id', me.id).eq('role', 'owner'), 1)
      ]);
      if (!stillActive()) return;
      if (!controls.every(Boolean)) {
        status.textContent = 'Cross-farm checks skipped because the own-farm controls did not pass.';
        return;
      }

      status.textContent = 'Checking whether Farm A rows are visible…';
      await Promise.all([
        check(2, count('farms', 'id').eq('id', farmA), 0),
        check(3, count('farm_members', 'farm_id').eq('farm_id', farmA), 0),
        check(4, count('farm_records', 'id').eq('farm_id', farmA)
          .eq('record_type', 'bird').eq('id', birdA), 0)
      ]);
      if (!stillActive()) return;
      status.textContent = 'Rechecking the Farm B session…';
      const verified = await api.auth.getUser();
      if (!stillActive()) return;
      if (verified.error || verified.data?.user?.id !== me.id) {
        reset();
        status.textContent = 'Session verification failed after the checks. Results cleared.' +
          (verified.error ? ` ${errorCode(verified.error, verified.error.status)}.` : '');
        return;
      }
      status.textContent = 'Read-only checks finished.';
    } catch {
      if (stillActive()) {
        reset();
        status.textContent = 'The checks could not finish. Results cleared.';
      }
    } finally {
      running = false;
      button.disabled = false;
      if (!stillActive()) reset();
      update();
      results.hidden = false;
    }
  });

  reset();
  return update;
};
