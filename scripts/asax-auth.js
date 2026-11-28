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
        let linking = false;
        try { linking = sessionStorage.getItem(LINK_FLAG) === '1'; sessionStorage.removeItem(LINK_FLAG); } catch (e) {}
        if (linking && readSession()) {
            (async function () {
                let msg = null;
                try {
                    const r = await api({ action: 'linkAsaxAccount', token: window.ASAX_AUTH.token(), ticket: ticket, origin: location.origin });
                    msg = r.status === 'success' ? { ok: true, text: 'ASAX ACCOUNT connected (' + r.email + ').' } : { ok: false, text: r.message || 'Could not connect ASAX ACCOUNT.' };
                } catch (err) { msg = { ok: false, text: 'Network error while connecting ASAX ACCOUNT.' }; }
                await enterApp();
                openSettings(msg);
            })();
            return true;
        }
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

    /* ---------------- Settings: ASAX ACCOUNT connection toggle ---------------- */
    const LINK_FLAG = 'asax_link_pending';
    let asaxLinked = false;

    function paintToggle(linked, email) {
        asaxLinked = !!linked;
        const tg = $('asaxToggle');
        tg.setAttribute('aria-checked', asaxLinked ? 'true' : 'false');
        tg.style.background = asaxLinked ? '#10b981' : '#d1d5db';
        $('asaxKnob').style.transform = asaxLinked ? 'translateX(20px)' : 'translateX(0)';
        $('asaxStatusText').textContent = asaxLinked ? 'Connected' : 'Not connected';
        $('asaxEmailText').textContent = asaxLinked && email ? email : '';
    }
    function settingsMsg(m) {
        const box = $('asaxSettingsMsg');
        if (!m) { box.classList.add('hidden'); return; }
        box.className = 'p-3 rounded-lg text-sm ' + (m.ok ? 'bg-emerald-50 border border-emerald-200 text-emerald-800' : 'bg-red-50 border border-red-200 text-red-700');
        box.textContent = m.text;
    }
    async function refreshAsaxStatus() {
        $('asaxStatusText').textContent = 'Checking…';
        try {
            const r = await api({ action: 'getAsaxLink', token: window.ASAX_AUTH.token() });
            if (r.status === 'success') paintToggle(r.linked, r.email);
            else if (r.code === 'AUTH') window.ASAX_AUTH.expired();
            else throw new Error(r.message || 'failed');
        } catch (e) { $('asaxStatusText').textContent = 'Could not check status'; }
    }
    function openSettings(msg) {
        $('settingsModal').style.display = 'flex';
        settingsMsg(msg || null);
        refreshAsaxStatus();
    }
    function closeSettings() { $('settingsModal').style.display = 'none'; }

    $('settingsBtn').addEventListener('click', () => openSettings());
    $('settingsClose').addEventListener('click', closeSettings);
    $('settingsModal').addEventListener('click', e => { if (e.target === $('settingsModal')) closeSettings(); });

    $('asaxToggle').addEventListener('click', async () => {
        const tg = $('asaxToggle');
        if (tg.disabled) return;
        settingsMsg(null);
        if (!asaxLinked) {
            // turn ON: go to ASAX, come back, and the ticket links the account
            try { sessionStorage.setItem(LINK_FLAG, '1'); } catch (e) {}
            location.href = ASAX.accounts + '/?service=' + ASAX.service + '&return=' + encodeURIComponent(location.origin + location.pathname);
            return;
        }
        // turn OFF
        if (!confirm('Disconnect your ASAX ACCOUNT? You will still be able to sign in with your password.')) return;
        tg.disabled = true;
        try {
            const r = await api({ action: 'unlinkAsaxAccount', token: window.ASAX_AUTH.token() });
            if (r.status === 'success') { paintToggle(false, ''); settingsMsg({ ok: true, text: 'ASAX ACCOUNT disconnected.' }); }
            else settingsMsg({ ok: false, text: r.message || 'Could not disconnect.' });
        } catch (e) { settingsMsg({ ok: false, text: 'Network error.' }); }
        tg.disabled = false;
    });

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
