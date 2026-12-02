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
  const labelsByFarm = {
    [farmA]: ['Own farm', 'Own membership', 'Own test bird', 'Farm B farm', 'Farm B memberships'],
    [farmB]: ['Own farm', 'Own membership', 'Farm A farm', 'Farm A memberships', 'Farm A test bird']
  };
  let labels = [];
  let activeAccount;
  let running = false;

  function eligible({ api, ctx, me }) {
    return api?.supabaseUrl === testingProject && [farmA, farmB].includes(ctx?.farm_id) &&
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
    const next = eligible(account) ? account : undefined;
    panel.classList.toggle('hidden', !next);
    if (activeAccount?.me.id !== next?.me.id ||
        activeAccount?.ctx.farm_id !== next?.ctx.farm_id ||
        activeAccount?.api !== next?.api) {
      labels = next ? labelsByFarm[next.ctx.farm_id] : [];
      reset();
    }
    activeAccount = next;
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
    const { api, ctx, me } = account;
    const ownFarm = ctx.farm_id;
    const isFarmA = ownFarm === farmA;
    const ownLabel = isFarmA ? 'Farm A' : 'Farm B';
    const foreignFarm = isFarmA ? farmB : farmA;
    const foreignLabel = isFarmA ? 'Farm B' : 'Farm A';
    let sessionChanged = false;
    let subscription;
    const stillActive = () => {
      const current = readAccount();
      return !sessionChanged && eligible(current) && current.api === api && current.me.id === me.id &&
        current.ctx.farm_id === ownFarm;
    };

    update();
    running = true;
    button.disabled = true;
    results.hidden = true;
    reset();
    status.textContent = `Verifying the ${ownLabel} session…`;

    try {
      const authState = api.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_OUT' || session?.user?.id !== me.id) sessionChanged = true;
      });
      subscription = authState.data.subscription;

      const { data, error } = await api.auth.getUser();
      if (!stillActive()) return;
      if (error || data?.user?.id !== me.id) {
        status.textContent = error
          ? `${ownLabel} session verification failed. ${errorCode(error, error.status)}.`
          : `${ownLabel} session could not be verified.`;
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

      const countBirdA = () => count('farm_records', 'id')
        .eq('farm_id', farmA).eq('record_type', 'bird').eq('id', birdA);

      status.textContent = `Checking ${ownLabel} access…`;
      const ownerVerified = await check(1, count('farm_members', 'farm_id')
        .eq('farm_id', ownFarm).eq('user_id', me.id).eq('role', 'owner'), 1);
      if (!stillActive()) return;

      const ownChecks = [];
      if (ownerVerified) {
        ownChecks.push(check(0, count('farms', 'id').eq('id', ownFarm), 1));
        if (isFarmA) ownChecks.push(check(2, countBirdA(), 1));
      }
      const controls = await Promise.all(ownChecks);
      if (!stillActive()) return;

      const controlsPassed = ownerVerified && controls.every(Boolean);
      if (controlsPassed) {
        status.textContent = `Checking whether ${foreignLabel} rows are visible…`;
        const offset = isFarmA ? 3 : 2;
        const foreignChecks = [
          check(offset, count('farms', 'id').eq('id', foreignFarm), 0),
          check(offset + 1, count('farm_members', 'farm_id').eq('farm_id', foreignFarm), 0)
        ];
        if (!isFarmA) foreignChecks.push(check(4, countBirdA(), 0));
        await Promise.all(foreignChecks);
        if (!stillActive()) return;
      }

      status.textContent = `Rechecking the ${ownLabel} session…`;
      const verified = await api.auth.getUser();
      if (!stillActive()) return;
      if (verified.error || verified.data?.user?.id !== me.id) {
        reset();
        status.textContent = 'Session verification failed after the checks. Results cleared.' +
          (verified.error ? ` ${errorCode(verified.error, verified.error.status)}.` : '');
        return;
      }
      status.textContent = controlsPassed
        ? 'Read-only checks finished.'
        : ownerVerified
          ? 'Cross-farm checks skipped because the own-farm controls did not pass.'
          : 'Other checks skipped because the owner membership could not be verified.';
    } catch {
      if (stillActive()) {
        reset();
        status.textContent = 'The checks could not finish. Results cleared.';
      }
    } finally {
      subscription?.unsubscribe();
      running = false;
      button.disabled = false;
      if (!stillActive()) reset();
      update();
      if (sessionChanged) status.textContent = 'Session changed during the checks. Results cleared.';
      results.hidden = false;
    }
  });

  reset();
  return update;
};
