/* ASAX ACCOUNT sign-in for the IMEI Management Suite.
 * Load AFTER scripts/config.js and scripts/asax-auth.js:
 *   <script src="scripts/asax-sso.js?v=1"></script>
 */
(function () {
  var ASAX = { service: 'talisha', accounts: 'https://accounts.asax.co.ke' };

  // ⚠ GUESS #1: the backend URL key inside config.js. Adjust if yours differs.
  function backendUrl() {
    var c = window.ASAX_CONFIG || {};
    return c.BACKEND_URL || c.API_URL || c.SCRIPT_URL || c.APPS_SCRIPT_URL || c.URL;
  }

  function returnUrl() { return encodeURIComponent(location.origin + location.pathname); }
  function signIn() {
    location.href = ASAX.accounts + '/?service=' + ASAX.service + '&return=' + returnUrl();
  }

  document.addEventListener('DOMContentLoaded', function () {
    var btn = document.getElementById('asaxBtn');
    if (btn) btn.addEventListener('click', signIn);
  });

  // Did ASAX just send us back with a one-time ticket?
  var m = /asax_ticket=([a-f0-9]+)/i.exec(location.hash);
  if (!m) return;
  history.replaceState(null, '', location.pathname + location.search);

  function fail(msg) { alert(msg); }

  fetch(backendUrl(), {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'asaxLogin', ticket: m[1], origin: location.origin, remember: true })
  })
  .then(function (r) { return r.json(); })
  .then(function (d) {
    if (d.status !== 'success') return fail(d.message || 'ASAX sign-in failed');

    // ⚠ GUESS #2: store the session exactly the way asax-auth.js does after a password login.
    localStorage.setItem('asax_session_token', d.token);
    localStorage.setItem('asax_session_expiry', String(new Date(d.expiresAt).getTime()));
    localStorage.setItem('asax_session_user', JSON.stringify(d.user));

    location.reload(); // asax-auth.js now finds a valid session and opens the app
  })
  .catch(function () { fail('Network error during ASAX sign-in'); });
})();
