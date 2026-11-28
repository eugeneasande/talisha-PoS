/**
 * ASAX CLOUD - Boot, Authentication & Session layer
 * Decides what to show:
 *   ?share=<id>  -> public read-only report (no login, app code is never loaded)
 *   otherwise    -> login screen (password or ASAX ACCOUNT), then the full application
 */
(function () {
    'use strict';
    const CFG = window.ASAX_CONFIG;
    const KEY = 'asax_session';
    const ASAX = { service: 'talisha', accounts: 'https://accounts.asax.co.ke' };
    const $ = id => document.getElementById(id);

    /* ---------------- API helper (shared by all modules) ---------------- */
    async function api(payload) {
        const res = await fetch(CFG.SCRIPT_URL, {
            method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(payload), mode: 'cors'
        });
        if (!res.ok) throw new Error('Server error (' + res.status + ')');
        return res.json();
    }

    /* ---------------- Session storage ---------------- */
    function readSession() {
        try {
            const raw = localStorage.getItem(KEY) || sessionStorage.getItem(KEY);
            const s = raw ? JSON.parse(raw) : null;
            if (s && s.expiresAt && new Date(s.expiresAt).getTime() > Date.now()) return s;
        } catch (e) {}
        return null;
    }
    function saveSession(s, remember) {
        clearSession();
        (remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(s));
    }
    function clearSession() { try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); } catch (e) {} }

    window.ASAX_AUTH = {
        api: api,
        token: () => { const s = readSession(); return s ? s.token : ''; },
        user: () => { const s = readSession(); return s ? s.user : null; },
        expired: function () {
            clearSession();
            showLogin('Your session has expired. Please sign in again.');
            hideEl(document.getElementById('appRoot'));
        },
        logout: async function () {
            const t = this.token();
            try { if (t) await api({ action: 'logout', token: t }); } catch (e) {}
            clearSession();
            location.href = location.pathname;
        }
    };

    function loadScript(src) {
        return new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = src; s.onload = resolve; s.onerror = () => reject(new Error('Failed to load ' + src));
            document.body.appendChild(s);
        });
    }
    /* Forced show/hide so a stylesheet rule can never keep two screens visible at once */
    function hideEl(el) { el.classList.add('hidden'); el.style.setProperty('display', 'none', 'important'); }
    function showEl(el, display) { el.classList.remove('hidden'); el.style.removeProperty('display'); if (display) el.style.setProperty('display', display, 'important'); }
    function hideSplash() { const s = $('splash'); if (s) { s.style.opacity = '0'; s.style.transition = 'opacity .3s'; setTimeout(() => s.remove(), 320); } }

    /* ---------------- Public share mode ---------------- */
    const shareId = new URLSearchParams(location.search).get('share');
    if (shareId) {
        document.title = 'Inventory Report | ASAX CLOUD';
        hideEl($('loginScreen')); hideEl($('appRoot'));
        showEl($('shareView'), 'block');
        loadScript('scripts/report-viewer.js?v=4')
            .then(() => window.ASAX_SHARE_VIEW.start(shareId, $('shareView')))
            .catch(e => { $('shareView').innerHTML = '<p style="padding:3rem;text-align:center">' + e.message + '</p>'; })
            .finally(hideSplash);
        return;
    }

    /* ---------------- Login screen ---------------- */
    function showLogin(msg) {
        hideEl($('appRoot'));
        showEl($('loginScreen'), 'block');
        $('yr').textContent = new Date().getFullYear();
        if (msg) showError(msg);
        hideSplash();
        setTimeout(() => $('loginUser').focus(), 50);
    }
    function showError(msg) {
        $('loginErrorText').textContent = msg;
        const box = $('loginError');
        box.classList.remove('hidden');
        box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake');
    }

    $('togglePass').addEventListener('click', () => {
        const p = $('loginPass'), show = p.type === 'password';
        p.type = show ? 'text' : 'password';
        $('togglePass').innerHTML = '<i class="fas fa-eye' + (show ? '-slash' : '') + '"></i>';
    });

    $('loginForm').addEventListener('submit', async e => {
        e.preventDefault();
        $('loginError').classList.add('hidden');
        const username = $('loginUser').value.trim(), password = $('loginPass').value;
        if (!username || !password) return showError('Enter your username and password.');
        $('loginBtn').disabled = true; $('loginLoader').classList.remove('hidden'); $('loginBtnText').textContent = 'Signing in…';
        try {
            const remember = $('loginRemember').checked;
            const r = await api({ action: 'login', username: username, password: password, remember: remember });
            if (r.status !== 'success') throw new Error(r.message || 'Sign-in failed.');
            saveSession({ token: r.token, user: r.user, expiresAt: r.expiresAt }, remember);
            $('loginPass').value = '';
            await enterApp();
        } catch (err) {
            showError(err.message === 'Failed to fetch' ? 'Cannot reach the server. Check your connection.' : err.message);
        } finally {
            $('loginBtn').disabled = false; $('loginLoader').classList.add('hidden'); $('loginBtnText').textContent = 'Sign in';
        }
    });

    /* ---------------- ASAX ACCOUNT sign-in ---------------- */
    const asaxBtn = $('asaxBtn');
    if (asaxBtn) asaxBtn.addEventListener('click', () => {
        asaxBtn.disabled = true; asaxBtn.style.opacity = '.7';
        location.href = ASAX.accounts + '/?service=' + ASAX.service + '&return=' + encodeURIComponent(location.origin + location.pathname);
    });
    // Back/forward cache: re-enable the button if the user returns with the browser Back button
    window.addEventListener('pageshow', e => { if (e.persisted && asaxBtn) { asaxBtn.disabled = false; asaxBtn.style.opacity = ''; } });

    // Returns true if an ASAX ticket was found in the URL (and is being processed)
    function handleAsaxReturn() {
        const m = /asax_ticket=([a-f0-9]+)/i.exec(location.hash);
        if (!m) return false;
        const ticket = m[1];
        history.replaceState(null, '', location.pathname + location.search); // remove the one-time ticket from the URL
        (async function () {
            try {
                const r = await api({ action: 'asaxLogin', ticket: ticket, origin: location.origin, remember: true });
                if (r.status !== 'success') throw new Error(r.message || 'ASAX sign-in failed.');
                saveSession({ token: r.token, user: r.user, expiresAt: r.expiresAt }, true);
                await enterApp();
            } catch (err) {
                clearSession();
                showLogin(err.message === 'Failed to fetch' ? 'Cannot reach the server. Check your connection.' : err.message);
            }
        })();
        return true;
    }

    /* ---------------- Enter the application ---------------- */
    let appLoaded = false;
    async function enterApp() {
        const u = window.ASAX_AUTH.user();
        $('userName').textContent = u.name || u.username;
        $('userRole').textContent = u.role;
        $('userAvatar').textContent = (u.name || u.username || 'U').trim().charAt(0).toUpperCase();
        hideEl($('loginScreen'));            // login disappears completely
        showEl($('appRoot'), 'flex');        // dashboard takes over the whole screen
        window.scrollTo(0, 0);
        hideSplash();
        if (appLoaded) return;
        appLoaded = true;
        await loadScript('scripts/app.js');
        if (typeof window.__ASAX_INIT === 'function') window.__ASAX_INIT();
        await loadScript('scripts/link-manager.js?v=4');
    }
    $('logoutBtn').addEventListener('click', () => window.ASAX_AUTH.logout());

    /* ---------------- Start ---------------- */
    (async function init() {
        if (handleAsaxReturn()) return;   // coming back from ASAX ACCOUNT with a ticket
        const s = readSession();
        if (!s) return showLogin();
        try {
            const r = await api({ action: 'session', token: s.token });
            if (r.status === 'success') {
                s.user = r.user; // refresh name/role
                const remembered = !!localStorage.getItem(KEY);
                saveSession(s, remembered);
                await enterApp();
            } else { clearSession(); showLogin(r.code === 'AUTH' ? 'Please sign in to continue.' : null); }
        } catch (e) {
            clearSession(); showLogin('Cannot reach the server. Please try again.');
        }
    })();
})();
