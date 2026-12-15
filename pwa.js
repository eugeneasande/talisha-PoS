/* ASAX CLOUD - PWA: service worker registration + install button */
(function () {
    'use strict';
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', function () {
            navigator.serviceWorker.register('sw.js').then(function (reg) {
                reg.addEventListener('updatefound', function () {
                    var w = reg.installing;
                    if (!w) return;
                    w.addEventListener('statechange', function () {
                        if (w.state === 'installed' && navigator.serviceWorker.controller) w.postMessage('SKIP_WAITING');
                    });
                });
            }).catch(function (e) { console.warn('SW registration failed', e); });
            var reloaded = false;
            navigator.serviceWorker.addEventListener('controllerchange', function () {
                if (reloaded || !navigator.serviceWorker.controller) return;
                reloaded = true;
            });
        });
    }

    var deferred = null;
    var standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;

    function makeBtn() {
        if (document.getElementById('pwaInstallBtn') || standalone) return;
        var b = document.createElement('button');
        b.id = 'pwaInstallBtn';
        b.type = 'button';
        b.innerHTML = '<i class="fas fa-download" style="margin-right:8px"></i>Install app';
        b.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:150;background:#4f46e5;color:#fff;border:0;border-radius:999px;padding:12px 22px;font:600 14px Inter,-apple-system,Segoe UI,Roboto,sans-serif;box-shadow:0 10px 25px rgba(79,70,229,.4);cursor:pointer';
        b.addEventListener('click', function () {
            if (!deferred) return;
            deferred.prompt();
            deferred.userChoice.finally(function () { deferred = null; b.remove(); });
        });
        document.body.appendChild(b);
    }

    window.addEventListener('beforeinstallprompt', function (e) {
        e.preventDefault();
        deferred = e;
        if (document.body) makeBtn(); else document.addEventListener('DOMContentLoaded', makeBtn);
    });
    window.addEventListener('appinstalled', function () {
        deferred = null;
        var b = document.getElementById('pwaInstallBtn'); if (b) b.remove();
    });
})();
