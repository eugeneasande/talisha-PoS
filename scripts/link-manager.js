/**
 * ASAX CLOUD - Share management (signed-in users)
 * Creates saved, view-only report links and manages previously shared links.
 */
(function () {
    'use strict';
    const A = window.ASAX_AUTH, CFG = window.ASAX_CONFIG;
    const $ = id => document.getElementById(id);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fmt = iso => iso ? new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

    function linkFor(id) {
        const base = (CFG.PUBLIC_BASE_URL || (location.origin + location.pathname)).replace(/[?#].*$/, '');
        return base + '?share=' + encodeURIComponent(id);
    }
    const open = el => el.classList.remove('hidden');
    const close = el => el.classList.add('hidden');
    const ledgers = () => (typeof selectedSheets !== 'undefined' ? selectedSheets : []).slice();

    /* ---------------- Create share ---------------- */
    $('shareReportBtn').addEventListener('click', () => {
        const sheets = ledgers();
        if (!sheets.length) { alert('Add at least one month (Step 1) before sharing.'); return; }
        const filter = $('reportFilterText').value.trim();
        $('shareLedgers').textContent = sheets.join(', ');
        $('shareFilter').textContent = filter || 'None — entire ledger';
        $('shareTitle').value = 'Inventory Status Report — ' + sheets.join(', ');
        $('shareError').classList.add('hidden');
        $('shareFormBody').classList.remove('hidden');
        $('shareResultBody').classList.add('hidden');
        open($('shareModal'));
    });
    $('shareClose').addEventListener('click', () => close($('shareModal')));
    $('shareDone').addEventListener('click', () => close($('shareModal')));

    $('shareCreateBtn').addEventListener('click', async () => {
        const btn = $('shareCreateBtn');
        btn.disabled = true; $('shareLoader').classList.remove('hidden'); $('shareCreateText').textContent = 'Saving report to backend…';
        $('shareError').classList.add('hidden');
        try {
            const r = await A.api({
                action: 'createShare', token: A.token(),
                sheets: ledgers(), filterText: $('reportFilterText').value.trim(),
                title: $('shareTitle').value.trim(), preparedFor: $('sharePrepared').value.trim(),
                note: $('shareNote').value.trim(), expiryDays: $('shareExpiry').value, hideNames: $('shareHideNames').checked
            });
            if (r.code === 'AUTH') { A.expired(); return; }
            if (r.status !== 'success') throw new Error(r.message || 'Could not create the link.');
            const link = linkFor(r.id);
            $('shareLinkInput').value = link;
            $('shareResultInfo').textContent = r.total + ' assets saved — ' + r.sold + ' sold · ' + r.unsold + ' unsold' + (r.expires ? ' · expires ' + fmt(r.expires) : ' · no expiry');
            const text = r.title + '\n' + link;
            $('shareWhatsApp').href = 'https://wa.me/?text=' + encodeURIComponent(text);
            $('shareEmail').href = 'mailto:?subject=' + encodeURIComponent(r.title) + '&body=' + encodeURIComponent('Please find the report here (view-only, no login required):\n\n' + link);
            $('shareOpen').href = link;
            if (navigator.share) { $('shareNative').classList.remove('hidden'); $('shareNative').onclick = () => navigator.share({ title: r.title, text: r.title, url: link }).catch(() => {}); }
            $('shareFormBody').classList.add('hidden');
            $('shareResultBody').classList.remove('hidden');
        } catch (e) {
            $('shareError').textContent = e.message; $('shareError').classList.remove('hidden');
        } finally {
            btn.disabled = false; $('shareLoader').classList.add('hidden'); $('shareCreateText').textContent = 'Create secure link';
        }
    });

    async function copy(text, btn) {
        try { await navigator.clipboard.writeText(text); }
        catch (e) { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); }
        if (btn) { const old = btn.innerHTML; btn.innerHTML = '<i class="fas fa-check mr-1"></i>Copied'; setTimeout(() => btn.innerHTML = old, 1500); }
    }
    $('shareCopyBtn').addEventListener('click', e => copy($('shareLinkInput').value, e.currentTarget));

    /* ---------------- Manage shared links ---------------- */
    async function loadShares() {
        const body = $('sharesBody');
        body.innerHTML = '<div class="text-center text-gray-500 py-12"><div class="loader mx-auto mb-3"></div>Loading shared reports…</div>';
        try {
            const r = await A.api({ action: 'listShares', token: A.token() });
            if (r.code === 'AUTH') { close($('sharesModal')); A.expired(); return; }
            if (r.status !== 'success') throw new Error(r.message);
            if (!r.shares.length) { body.innerHTML = '<div class="text-center text-gray-500 py-12"><i class="fas fa-inbox text-3xl opacity-40 mb-3 block"></i>Nothing shared yet. Use “Share Report Link” in the Reports tab.</div>'; return; }
            const badge = s => ({ Active: 'bg-emerald-100 text-emerald-700', Revoked: 'bg-red-100 text-red-700', Expired: 'bg-amber-100 text-amber-700' }[s] || 'bg-gray-100 text-gray-700');
            const actions = (s, c) => `<button data-copy="${esc(s.id)}" class="${c} border rounded hover:bg-gray-100" title="Copy link"><i class="fas fa-copy"></i><span class="sm:hidden ml-1">Copy</span></button>
                    <a href="${linkFor(s.id)}" target="_blank" rel="noopener" class="${c} border rounded hover:bg-gray-100 inline-block text-center" title="Open"><i class="fas fa-up-right-from-square"></i><span class="sm:hidden ml-1">Open</span></a>
                    ${s.status === 'Revoked'
                        ? `<button data-restore="${esc(s.id)}" class="${c} border border-emerald-300 text-emerald-700 rounded hover:bg-emerald-50">Restore</button>`
                        : `<button data-revoke="${esc(s.id)}" class="${c} border border-red-300 text-red-600 rounded hover:bg-red-50">Withdraw</button>`}`;
            const table = '<div class="hidden sm:block overflow-x-auto"><table class="w-full text-left text-sm"><thead class="text-[11px] uppercase text-gray-500 bg-gray-50"><tr><th class="p-2">Report</th><th class="p-2">Shared</th><th class="p-2 text-center">Assets</th><th class="p-2 text-center">Views</th><th class="p-2">Status</th><th class="p-2 text-right">Actions</th></tr></thead><tbody>' +
                r.shares.map(s => `<tr class="border-b hover:bg-gray-50">
                    <td class="p-2"><div class="font-semibold text-gray-900">${esc(s.title)}</div><div class="text-xs text-gray-500">${esc(s.ledgers)}${s.filter ? ' · ' + esc(s.filter) : ''}</div></td>
                    <td class="p-2 text-xs text-gray-600 whitespace-nowrap">${fmt(s.created)}<div class="text-gray-400">by ${esc(s.createdBy)}</div></td>
                    <td class="p-2 text-center text-xs"><b>${esc(s.total)}</b><div class="text-gray-400">${esc(s.sold)} sold</div></td>
                    <td class="p-2 text-center text-xs"><b>${esc(s.views)}</b><div class="text-gray-400">${s.lastViewed ? fmt(s.lastViewed) : 'never'}</div></td>
                    <td class="p-2"><span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${badge(s.status)}">${esc(s.status)}</span></td>
                    <td class="p-2 text-right whitespace-nowrap">${actions(s, 'px-2 py-1 text-xs')}</td></tr>`).join('') + '</tbody></table></div>';
            const cards = '<div class="sm:hidden">' + r.shares.map(s => `<div class="border rounded-xl p-3 mb-3">
                    <div class="flex items-start justify-between gap-2"><div class="font-semibold text-gray-900 text-sm leading-snug">${esc(s.title)}</div><span class="px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${badge(s.status)}">${esc(s.status)}</span></div>
                    <div class="text-xs text-gray-500 mt-1">${esc(s.ledgers)}${s.filter ? ' · ' + esc(s.filter) : ''}</div>
                    <div class="grid grid-cols-3 gap-2 text-center text-xs my-3 bg-gray-50 rounded-lg py-2"><div><b class="text-sm">${esc(s.total)}</b><div class="text-gray-400">assets</div></div><div><b class="text-sm">${esc(s.sold)}</b><div class="text-gray-400">sold</div></div><div><b class="text-sm">${esc(s.views)}</b><div class="text-gray-400">views</div></div></div>
                    <div class="text-[11px] text-gray-400 mb-3">${fmt(s.created)} · by ${esc(s.createdBy)}</div>
                    <div class="grid grid-cols-3 gap-2">${actions(s, 'py-2.5 text-xs font-semibold')}</div></div>`).join('') + '</div>';
            body.innerHTML = table + cards;
        } catch (e) { body.innerHTML = '<p class="text-red-600 text-center py-10">' + esc(e.message) + '</p>'; }
    }
    $('sharedLinksBtn').addEventListener('click', () => { open($('sharesModal')); loadShares(); });
    $('sharesClose').addEventListener('click', () => close($('sharesModal')));
    $('sharesBody').addEventListener('click', async e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.copy) return copy(linkFor(b.dataset.copy), b);
        const id = b.dataset.revoke || b.dataset.restore; if (!id) return;
        if (b.dataset.revoke && !confirm('Withdraw this link? Anyone opening it will see that it is no longer available.')) return;
        b.disabled = true;
        const r = await A.api({ action: 'revokeShare', token: A.token(), id: id, restore: !!b.dataset.restore });
        if (r.status !== 'success') alert(r.message || 'Failed');
        loadShares();
    });
    [$('shareModal'), $('sharesModal')].forEach(m => m.addEventListener('mousedown', e => { if (e.target === m) close(m); }));
})();
