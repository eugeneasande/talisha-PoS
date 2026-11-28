/**
 * ASAX CLOUD - Public, read-only shared report viewer
 * No login. Shows the saved snapshot by default and can switch to live data.
 */
(function () {
    'use strict';
    const CFG = window.ASAX_CONFIG;
    const C = { S: '#059669', A: '#4f46e5', V: '#f59e0b' };
    const LABEL = { S: 'Sold', A: 'Allocated', V: 'In stock' };
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const num = n => Number(n || 0).toLocaleString('en-US');
    const dt = iso => iso ? new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
    const tm = iso => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const pct = (a, b) => b ? Math.round((a / b) * 1000) / 10 : 0;

    const S = { id: '', root: null, meta: null, rows: [], mode: 'snapshot', at: null, snap: null, tab: 'all', ledger: 'all', q: '', limit: 100, timer: null, busy: false, loadingLive: false };

    async function api(payload) {
        const res = await fetch(CFG.SCRIPT_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), mode: 'cors' });
        if (!res.ok) throw new Error('Server error (' + res.status + ')');
        return res.json();
    }
    const toObjs = rows => rows.map(r => ({ imei: r[0], customer: r[1], batch: r[2], ledger: r[3], st: r[4] }));

    function stats(rows) {
        const t = { total: rows.length, S: 0, A: 0, V: 0, ledgers: {}, batches: {}, customers: {} };
        rows.forEach(r => {
            t[r.st]++;
            const L = t.ledgers[r.ledger] || (t.ledgers[r.ledger] = { name: r.ledger, total: 0, S: 0, A: 0, V: 0 }); L.total++; L[r.st]++;
            const bk = r.ledger + '||' + r.batch;
            const B = t.batches[bk] || (t.batches[bk] = { name: r.batch, ledger: r.ledger, total: 0, S: 0, A: 0, V: 0 }); B.total++; B[r.st]++;
            if (r.customer) { const k = r.customer; const c = t.customers[k] || (t.customers[k] = { name: k, total: 0, S: 0 }); c.total++; if (r.st === 'S') c.S++; }
        });
        t.unsold = t.A + t.V; t.rate = pct(t.S, t.total);
        return t;
    }

    /* ---------------- Loading ---------------- */
    async function fetchReport(live, poll) {
        const r = await api({ action: 'getSharedReport', id: S.id, live: !!live, poll: !!poll });
        if (r.status !== 'success') { const e = new Error(r.message || 'Unable to load this report.'); e.code = r.code; throw e; }
        return r;
    }

    async function start(id, root) {
        S.id = id; S.root = root;
        root.innerHTML = skeleton();
        try {
            const r = await fetchReport(false, false);
            S.meta = r.meta; S.rows = toObjs(r.rows); S.mode = 'snapshot'; S.at = r.generatedAt;
            S.snap = { rows: S.rows, at: r.generatedAt, st: stats(S.rows) };
            document.title = r.meta.title + ' | ASAX CLOUD';
            try { /* Live is the default view; snapshot stays available as the baseline */
                const lv = await fetchReport(true, true);
                S.mode = 'live'; S.rows = toObjs(lv.rows); S.at = lv.generatedAt;
                S.timer = setInterval(refreshLive, (CFG.LIVE_REFRESH_SECONDS || 45) * 1000);
            } catch (e) { /* fall back to snapshot */ }
            render();
        } catch (e) { root.innerHTML = errorView(e); }
    }

    async function setMode(mode) {
        if (S.mode === mode || S.busy) return;
        clearInterval(S.timer); S.timer = null;
        if (mode === 'snapshot') {
            S.mode = 'snapshot'; S.rows = S.snap.rows; S.at = S.snap.at; S.limit = 100; return render();
        }
        S.busy = true; S.loadingLive = true; render(true);
        try {
            const r = await fetchReport(true, true);
            S.mode = 'live'; S.rows = toObjs(r.rows); S.at = r.generatedAt; S.limit = 100;
            S.timer = setInterval(refreshLive, (CFG.LIVE_REFRESH_SECONDS || 45) * 1000);
        } catch (e) { alert(e.message); S.mode = 'snapshot'; }
        S.busy = false; S.loadingLive = false; render();
    }
    async function refreshLive() {
        if (document.hidden || S.mode !== 'live') return;
        try { const r = await fetchReport(true, true); S.rows = toObjs(r.rows); S.at = r.generatedAt; render(); } catch (e) { /* keep last good data */ }
    }
    async function manualRefresh() {
        if (S.busy) return; S.busy = true; render(true);
        try { const r = await fetchReport(S.mode === 'live', true); S.rows = toObjs(r.rows); S.at = r.generatedAt; if (S.mode === 'snapshot') S.snap = { rows: S.rows, at: r.generatedAt, st: stats(S.rows) }; } catch (e) { alert(e.message); }
        S.busy = false; render();
    }

    /* ---------------- Views ---------------- */
    function skeleton() {
        return `<div class="rpt"><div class="rpt-top" style="height:230px"></div><div class="rpt-wrap" style="margin-top:-80px">
            <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">${'<div class="rpt-skel" style="height:104px"></div>'.repeat(4)}</div>
            <div class="rpt-skel mt-5" style="height:300px"></div></div></div>`;
    }
    function errorView(e) {
        const icon = { EXPIRED: 'fa-clock', REVOKED: 'fa-ban', NOT_FOUND: 'fa-link-slash' }[e.code] || 'fa-triangle-exclamation';
        const title = { EXPIRED: 'This report has expired', REVOKED: 'This report is no longer available', NOT_FOUND: 'Report not found' }[e.code] || 'Unable to load report';
        return `<div class="rpt flex items-center justify-center p-6"><div class="rpt-card p-8 sm:p-10 max-w-md text-center rpt-fade">
            <div class="w-16 h-16 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center text-2xl mx-auto mb-5"><i class="fas ${icon}"></i></div>
            <h1 class="text-xl font-bold mb-2">${title}</h1><p class="text-slate-500 text-sm mb-6">${esc(e.message === 'Failed to fetch' ? 'Please check your internet connection and try again.' : e.message)}</p>
            <p class="text-xs text-slate-400">Please contact the sender for a new link.<br>Powered by ${esc(CFG.BRAND)}</p></div></div>`;
    }

    function donut(st) {
        const R = 48, Cc = 2 * Math.PI * R; let off = 0;
        const segs = ['S', 'A', 'V'].map(k => {
            const len = st.total ? (st[k] / st.total) * Cc : 0; const el = len > 0 ? `<circle cx="60" cy="60" r="${R}" fill="none" stroke="${C[k]}" stroke-width="14" stroke-dasharray="${len} ${Cc - len}" stroke-dashoffset="${-off}" transform="rotate(-90 60 60)"/>` : ''; off += len; return el;
        }).join('');
        return `<svg viewBox="0 0 120 120" class="w-44 h-44 shrink-0"><circle cx="60" cy="60" r="${R}" fill="none" stroke="#e2e8f0" stroke-width="14"/>${segs}
            <text x="60" y="58" text-anchor="middle" font-size="19" font-weight="800" fill="#0f172a">${st.rate}%</text>
            <text x="60" y="73" text-anchor="middle" font-size="7.5" fill="#64748b" letter-spacing=".6">SELL-THROUGH</text></svg>`;
    }
    const bar = o => `<div class="rpt-bar"><i style="width:${pct(o.S, o.total)}%;background:${C.S}"></i><i style="width:${pct(o.A, o.total)}%;background:${C.A}"></i><i style="width:${pct(o.V, o.total)}%;background:${C.V}"></i></div>`;

    function filtered() {
        const q = S.q.trim().toLowerCase();
        return S.rows.filter(r =>
            (S.tab === 'all' || (S.tab === 'S' && r.st === 'S') || (S.tab === 'U' && r.st !== 'S')) &&
            (S.ledger === 'all' || r.ledger === S.ledger) &&
            (!q || r.imei.toLowerCase().includes(q) || r.customer.toLowerCase().includes(q) || r.batch.toLowerCase().includes(q)));
    }

    function render(loading) {
        const m = S.meta, st = stats(S.rows), snap = S.snap.st, live = S.mode === 'live';
        const ledgers = Object.values(st.ledgers), batches = Object.values(st.batches).sort((a, b) => b.total - a.total);
        const custs = Object.values(st.customers).sort((a, b) => b.total - a.total).slice(0, 8);
        const dSold = st.S - snap.S, dUns = st.unsold - snap.unsold, dTot = st.total - snap.total;
        const chip = (n, label) => n === 0 ? '' : `<span class="rpt-pill" style="background:${n > 0 ? '#d1fae5;color:#047857' : '#fee2e2;color:#b91c1c'}">${n > 0 ? '+' : ''}${n} ${label}</span>`;
        const changes = [chip(dSold, 'sold'), chip(dUns, 'unsold'), chip(dTot, 'total')].join(' ');
        const keepScroll = window.scrollY;

        S.root.innerHTML = `<div class="rpt">
        <div class="rpt-top pb-28 no-print-bg">
            <div class="rpt-wrap pt-5">
                <div class="flex items-center justify-between gap-3 flex-wrap">
                    <div class="flex items-center gap-3"><div class="brand-mark"><i class="fas fa-cube"></i></div><div><div class="font-bold tracking-wide leading-tight">${esc(CFG.BRAND)}</div><div class="text-[10px] uppercase tracking-[0.2em] text-indigo-200">Inventory Report</div></div></div>
                    <div class="flex items-center gap-2 no-print w-full sm:w-auto justify-between sm:justify-end">
                        <div class="rpt-seg"><button class="${!live && !S.loadingLive ? 'on' : ''}" data-mode="snapshot" title="Frozen copy of the stock exactly as it was when this report was shared"><i class="fas fa-camera"></i> Snapshot</button><button class="${live || S.loadingLive ? 'on' : ''}" data-mode="live" title="Current stock right now — updates automatically"><span class="live-dot"></span> Live</button></div>
                        <button class="rpt-btn" id="rptRefresh" title="Refresh"><i class="fas fa-rotate ${loading ? 'fa-spin' : ''}"></i></button>
                        <button class="rpt-btn" id="rptPdf"><i class="fas fa-file-pdf"></i><span class="hidden sm:inline">PDF</span></button>
                        <button class="rpt-btn" id="rptPrint"><i class="fas fa-print"></i></button>
                    </div>
                </div>
                <div class="mt-9 rpt-fade">
                    <div class="text-indigo-200 text-xs uppercase tracking-[0.18em] font-semibold mb-2">${m.preparedFor ? 'Prepared for ' + esc(m.preparedFor) : 'Stock position report'}</div>
                    <h1 class="text-2xl sm:text-4xl font-extrabold leading-tight max-w-3xl">${esc(m.title)}</h1>
                    <div class="flex flex-wrap gap-x-6 gap-y-1 mt-4 text-sm text-indigo-100">
                        <span><i class="fas fa-layer-group mr-1.5 opacity-70"></i>${esc(m.ledgers.join(', '))}</span>
                        ${m.filter ? `<span><i class="fas fa-filter mr-1.5 opacity-70"></i>${esc(m.filter)}</span>` : ''}
                        <span><i class="fas fa-user-check mr-1.5 opacity-70"></i>Issued by ${esc(m.createdBy)}</span>
                        <span><i class="fas fa-calendar mr-1.5 opacity-70"></i>${dt(m.createdAt)}</span>
                        <span><i class="fas fa-hashtag mr-1.5 opacity-70"></i>REF-${esc(m.id.slice(0, 8).toUpperCase())}</span>
                    </div>
                    ${m.note ? `<div class="mt-5 max-w-3xl text-sm bg-white/10 border border-white/20 rounded-xl px-4 py-3 text-indigo-50"><i class="fas fa-quote-left mr-2 opacity-60"></i>${esc(m.note)}</div>` : ''}
                </div>
            </div>
        </div>

        <div class="rpt-wrap -mt-20 pb-12 relative">
            <div class="rpt-card px-4 py-3 mb-4 flex items-center justify-between flex-wrap gap-2 text-sm rpt-fade">
                ${S.loadingLive
                    ? `<div class="flex items-center gap-2"><div class="loader" style="width:16px;height:16px;border-width:2px"></div><b>Loading live data…</b><span class="text-slate-500">· fetching the current stock levels</span></div>`
                    : live
                    ? `<div class="flex flex-col gap-1"><div class="flex items-center gap-2"><span class="live-dot"></span><b>Live data</b><span class="text-slate-500">· updated ${tm(S.at)} · refreshes every ${CFG.LIVE_REFRESH_SECONDS || 45}s</span></div><div class="text-xs text-slate-500"><b>Live</b> shows the current stock right now. Sales made since this report was shared appear automatically. Switch to <b>Snapshot</b> to see the report as it was when shared.</div></div><div class="flex items-center gap-2 flex-wrap text-xs text-slate-500">Since shared: ${changes || '<span class="rpt-pill pill-S">No changes</span>'}</div>`
                    : `<div class="flex flex-col gap-1"><div class="flex items-center gap-2"><i class="fas fa-camera text-indigo-600"></i><b>Snapshot</b><span class="text-slate-500">· saved ${dt(S.at)}</span></div><div class="text-xs text-slate-500"><b>Snapshot</b> is a frozen copy of the stock exactly as it was when this report was shared — it never changes. Tap <b>Live</b> to see the current stock.</div></div>`}
            </div>

            <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 rpt-fade">
                <div class="rpt-card rpt-kpi" style="--c:#0f172a"><div class="lbl">Total assets</div><div class="val">${num(st.total)}</div><div class="sub">${ledgers.length} ledger${ledgers.length === 1 ? '' : 's'} · ${batches.length} batch${batches.length === 1 ? '' : 'es'}</div></div>
                <div class="rpt-card rpt-kpi" style="--c:${C.S}"><div class="lbl">Sold</div><div class="val" style="color:${C.S}">${num(st.S)}</div><div class="sub">${st.rate}% of stock</div></div>
                <div class="rpt-card rpt-kpi" style="--c:${C.A}"><div class="lbl">Unsold</div><div class="val" style="color:${C.A}">${num(st.unsold)}</div><div class="sub">${num(st.A)} allocated · ${num(st.V)} in stock</div></div>
                <div class="rpt-card rpt-kpi" style="--c:${C.V}"><div class="lbl">Sell-through</div><div class="val" style="color:#b45309">${st.rate}%</div><div class="sub">Sold ÷ total assets</div></div>
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-5 gap-4 mt-4">
                <div class="rpt-card p-5 lg:col-span-2 rpt-fade">
                    <h2 class="font-bold mb-4">Stock composition</h2>
                    <div class="flex items-center gap-5 flex-wrap justify-center sm:justify-start">${donut(st)}
                        <div class="space-y-3 text-sm flex-1 min-w-[150px]">${['S', 'A', 'V'].map(k => `<div><div class="flex justify-between"><span class="flex items-center gap-2"><i style="background:${C[k]};width:10px;height:10px;border-radius:3px;display:inline-block"></i>${LABEL[k]}</span><b>${num(st[k])}</b></div><div class="text-[11px] text-slate-400 text-right">${pct(st[k], st.total)}%</div></div>`).join('')}</div></div>
                </div>
                <div class="rpt-card p-5 lg:col-span-3 rpt-fade">
                    <h2 class="font-bold mb-4">${ledgers.length > 1 ? 'Performance by ledger' : 'Performance by batch'}</h2>
                    <div class="space-y-4 max-h-[220px] overflow-y-auto pr-1 rpt-scroll">
                        ${(ledgers.length > 1 ? ledgers : batches.slice(0, 12)).map(o => `<div><div class="flex justify-between text-sm mb-1.5"><b class="truncate pr-3">${esc(o.name)}</b><span class="text-slate-500 text-xs whitespace-nowrap">${num(o.S)} sold · ${num(o.A + o.V)} unsold · <b class="text-slate-800">${pct(o.S, o.total)}%</b></span></div>${bar(o)}</div>`).join('')}
                    </div>
                </div>
            </div>

            ${(ledgers.length > 1 || custs.length) ? `<div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
                ${ledgers.length > 1 ? `<div class="rpt-card overflow-hidden rpt-fade"><div class="p-5 pb-3"><h2 class="font-bold">Batch breakdown</h2></div><div class="overflow-auto max-h-[300px] rpt-scroll"><table><thead><tr><th>Batch</th><th class="hidden sm:table-cell">Ledger</th><th style="text-align:right">Total</th><th style="text-align:right">Sold</th><th style="text-align:right">Unsold</th></tr></thead><tbody>${batches.map(b => `<tr><td>${esc(b.name)}</td><td class="text-slate-500 hidden sm:table-cell">${esc(b.ledger)}</td><td style="text-align:right">${num(b.total)}</td><td style="text-align:right;color:${C.S};font-weight:600">${num(b.S)}</td><td style="text-align:right">${num(b.A + b.V)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}
                ${custs.length ? `<div class="rpt-card p-5 rpt-fade ${ledgers.length > 1 ? '' : 'lg:col-span-2'}"><h2 class="font-bold mb-4">Top allocations</h2><div class="space-y-3">${custs.map(c => `<div><div class="flex justify-between text-sm mb-1"><b class="truncate pr-3">${esc(c.name)}</b><span class="text-xs text-slate-500">${num(c.total)} assets · ${num(c.S)} sold</span></div><div class="rpt-bar"><i style="width:${pct(c.S, custs[0].total)}%;background:${C.S}"></i><i style="width:${pct(c.total - c.S, custs[0].total)}%;background:${C.A}"></i></div></div>`).join('')}</div></div>` : ''}
            </div>` : ''}

            <div class="rpt-card mt-4 overflow-hidden rpt-fade" id="rptDetail">
                <div class="p-4 sm:p-5 border-b flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
                    <div><h2 class="font-bold">Asset register</h2><p class="text-xs text-slate-500" id="rptCount"></p></div>
                    <div class="flex flex-wrap items-center gap-2">
                        <div class="flex gap-1 bg-slate-100 p-1 rounded-xl w-full sm:w-auto" id="rptTabs">
                            <button class="rpt-tab flex-1 sm:flex-none ${S.tab === 'all' ? 'on' : ''}" data-tab="all">All<span class="n">${num(st.total)}</span></button>
                            <button class="rpt-tab flex-1 sm:flex-none ${S.tab === 'S' ? 'on' : ''}" data-tab="S">Sold<span class="n">${num(st.S)}</span></button>
                            <button class="rpt-tab flex-1 sm:flex-none ${S.tab === 'U' ? 'on' : ''}" data-tab="U">Unsold<span class="n">${num(st.unsold)}</span></button>
                        </div>
                        ${ledgers.length > 1 ? `<select id="rptLedger" class="w-full sm:w-auto text-sm border border-slate-200 rounded-lg px-2 py-2 bg-white"><option value="all">All ledgers</option>${ledgers.map(l => `<option ${S.ledger === l.name ? 'selected' : ''} value="${esc(l.name)}">${esc(l.name)}</option>`).join('')}</select>` : ''}
                        <div class="relative w-full sm:w-auto"><i class="fas fa-search absolute left-3 top-3 text-slate-400 text-xs"></i><input id="rptSearch" value="${esc(S.q)}" placeholder="Search IMEI${m.hideNames ? '' : ' or name'}…" class="text-sm border border-slate-200 rounded-lg pl-8 pr-3 py-2 w-full sm:w-56 outline-none focus:border-indigo-400"></div>
                    </div>
                </div>
                <div class="hidden sm:block overflow-auto max-h-[560px] rpt-scroll"><table><thead><tr><th>#</th><th>IMEI</th><th>Ledger</th><th>Batch</th><th>Status</th>${m.hideNames ? '' : '<th>Customer</th>'}</tr></thead><tbody id="rptBody"></tbody></table></div>
                <div id="rptCards" class="sm:hidden max-h-[70vh] overflow-auto rpt-scroll"></div>
                <div id="rptMore" class="p-4 text-center no-print"></div>
            </div>

            <div class="text-center text-xs text-slate-400 mt-8 leading-relaxed">
                <div>View-only report · Figures reflect the stock ledger ${live ? 'at the time shown above' : 'at the time it was shared'}.</div>
                ${m.expires ? `<div>This link expires ${dt(m.expires)}.</div>` : ''}
                <div class="mt-1">Powered by <a href="https://asax.co.ke" target="_blank" rel="noopener" class="font-semibold text-indigo-600">${esc(CFG.BRAND)}</a></div>
            </div>
        </div></div>`;

        bind(); renderRows(); window.scrollTo(0, keepScroll);
    }

    function renderRows() {
        const list = filtered(), m = S.meta, shown = list.slice(0, S.limit);
        document.getElementById('rptCount').textContent = `Showing ${num(shown.length)} of ${num(list.length)} assets`;
        document.getElementById('rptBody').innerHTML = shown.length ? shown.map((r, i) => `<tr><td class="text-slate-400">${i + 1}</td><td class="mono font-semibold">${esc(r.imei)}</td><td>${esc(r.ledger)}</td><td class="text-slate-600">${esc(r.batch)}</td><td><span class="rpt-pill pill-${r.st}">${LABEL[r.st]}</span></td>${m.hideNames ? '' : `<td>${esc(r.customer) || '<span class="text-slate-300">—</span>'}</td>`}</tr>`).join('')
            : `<tr><td colspan="6" class="text-center text-slate-400 py-10">No assets match your filters.</td></tr>`;
        document.getElementById('rptCards').innerHTML = shown.length ? shown.map(r => `<div class="rpt-row"><div class="flex items-center justify-between gap-2"><span class="mono font-semibold">${esc(r.imei)}</span><span class="rpt-pill pill-${r.st} shrink-0">${LABEL[r.st]}</span></div><div class="text-xs text-slate-500 mt-1">${esc(r.ledger)} · ${esc(r.batch)}${!m.hideNames && r.customer ? ' · <b class="text-slate-700">' + esc(r.customer) + '</b>' : ''}</div></div>`).join('') : '<div class="text-center text-slate-400 py-10 text-sm">No assets match your filters.</div>';
        document.getElementById('rptMore').innerHTML = list.length > S.limit ? `<button id="rptMoreBtn" class="px-4 py-2 text-sm font-semibold border border-slate-300 rounded-lg hover:bg-slate-50">Show ${Math.min(100, list.length - S.limit)} more</button>` : '';
        const mb = document.getElementById('rptMoreBtn'); if (mb) mb.onclick = () => { S.limit += 100; renderRows(); };
    }

    function bind() {
        const q = s => S.root.querySelectorAll(s);
        q('[data-mode]').forEach(b => b.onclick = () => setMode(b.dataset.mode));
        q('[data-tab]').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; S.limit = 100; q('[data-tab]').forEach(x => x.classList.toggle('on', x === b)); renderRows(); });
        const lg = document.getElementById('rptLedger'); if (lg) lg.onchange = () => { S.ledger = lg.value; S.limit = 100; renderRows(); };
        const se = document.getElementById('rptSearch'); let t; se.oninput = () => { clearTimeout(t); t = setTimeout(() => { S.q = se.value; S.limit = 100; renderRows(); }, 150); };
        document.getElementById('rptRefresh').onclick = manualRefresh;
        document.getElementById('rptPrint').onclick = () => { S.limit = 1e9; renderRows(); setTimeout(() => window.print(), 150); };
        document.getElementById('rptPdf').onclick = exportPdf;
    }

    /* ---------------- PDF export ---------------- */
    function exportPdf() {
        const { jsPDF } = window.jspdf; const doc = new jsPDF(); const m = S.meta, st = stats(S.rows), W = doc.internal.pageSize.getWidth();
        doc.setFillColor(15, 23, 42); doc.rect(0, 0, W, 40, 'F');
        doc.setTextColor(165, 180, 252); doc.setFontSize(8); doc.text((CFG.BRAND + '  |  INVENTORY REPORT').toUpperCase(), 14, 11);
        doc.setTextColor(255); doc.setFontSize(16); doc.setFont('helvetica', 'bold'); doc.text(doc.splitTextToSize(m.title, W - 28), 14, 21);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(199, 210, 254);
        doc.text(`Ledgers: ${m.ledgers.join(', ')}${m.filter ? '   Filter: ' + m.filter : ''}`, 14, 34);
        doc.setTextColor(60); doc.setFontSize(9);
        doc.text(`Issued by ${m.createdBy}  |  ${dt(m.createdAt)}  |  REF-${m.id.slice(0, 8).toUpperCase()}  |  ${S.mode === 'live' ? 'Live data as at ' + dt(S.at) : 'Snapshot'}`, 14, 47);
        const k = [['Total assets', num(st.total), [15, 23, 42]], ['Sold', num(st.S), [5, 150, 105]], ['Unsold', num(st.unsold), [79, 70, 229]], ['Sell-through', st.rate + '%', [180, 83, 9]]];
        k.forEach((x, i) => { const X = 14 + i * 46; doc.setDrawColor(226, 232, 240); doc.setFillColor(248, 250, 252); doc.roundedRect(X, 52, 42, 20, 2, 2, 'FD'); doc.setFontSize(7.5); doc.setTextColor(100); doc.text(x[0].toUpperCase(), X + 4, 59); doc.setFontSize(14); doc.setFont('helvetica', 'bold'); doc.setTextColor(...x[2]); doc.text(x[1], X + 4, 68); doc.setFont('helvetica', 'normal'); });
        let y = 80;
        if (m.note) { doc.setFontSize(9); doc.setTextColor(80); const t = doc.splitTextToSize('Note: ' + m.note, W - 28); doc.text(t, 14, y); y += t.length * 4.5 + 3; }
        const led = Object.values(st.ledgers);
        doc.autoTable({ startY: y, head: [['Ledger', 'Total', 'Sold', 'Allocated', 'In stock', 'Sell-through']], body: led.map(l => [l.name, l.total, l.S, l.A, l.V, pct(l.S, l.total) + '%']), theme: 'grid', headStyles: { fillColor: [30, 27, 75] }, styles: { fontSize: 8.5 }, margin: { left: 14, right: 14 } });
        const list = filtered(); const head = m.hideNames ? [['#', 'IMEI', 'Ledger', 'Batch', 'Status']] : [['#', 'IMEI', 'Ledger', 'Batch', 'Status', 'Customer']];
        doc.setFontSize(10); doc.setTextColor(15, 23, 42); doc.setFont('helvetica', 'bold'); doc.text(`Asset register (${num(list.length)})`, 14, doc.lastAutoTable.finalY + 10); doc.setFont('helvetica', 'normal');
        doc.autoTable({ startY: doc.lastAutoTable.finalY + 13, head: head, body: list.map((r, i) => [i + 1, r.imei, r.ledger, r.batch, LABEL[r.st]].concat(m.hideNames ? [] : [r.customer])), theme: 'striped', headStyles: { fillColor: [79, 70, 229] }, styles: { fontSize: 7.5 }, margin: { left: 14, right: 14 },
            didParseCell: d => { if (d.section === 'body' && d.column.index === 4) { const v = d.cell.raw; d.cell.styles.textColor = v === 'Sold' ? [5, 150, 105] : v === 'Allocated' ? [79, 70, 229] : [180, 83, 9]; d.cell.styles.fontStyle = 'bold'; } } });
        const n = doc.internal.getNumberOfPages();
        for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(7.5); doc.setTextColor(130); doc.text(`Page ${i} of ${n}  |  Generated ${dt(new Date().toISOString())}  |  Powered by ${CFG.BRAND}`, 14, doc.internal.pageSize.getHeight() - 8); }
        doc.save(`ASAX_Report_${m.id.slice(0, 8).toUpperCase()}.pdf`);
    }

    window.ASAX_SHARE_VIEW = { start: start };
})();