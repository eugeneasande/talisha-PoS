/**
 * @OnlyCurrentDoc
 * ASAX CLOUD - IMEI Management Suite Backend  v2.0
 * ---------------------------------------------------------------
 *  - Username/password login (users live in the "Users" sheet)
 *  - Session tokens, brute-force lockout, audit log
 *  - Shared report links (public, read-only, snapshot + live)
 *  - All system sheets are created AUTOMATICALLY
 *
 *  SYSTEM SHEETS (auto-created):
 *    Users          -> you add rows manually: Username | Password | Full Name | Role | Status
 *    Sessions       -> active login tokens
 *    SharedReports  -> one row per shared link (what was shared, by whom, views, expiry)
 *    SharedData     -> the saved snapshot of each shared report
 *    AuditLog       -> logins, shares, sales changes
 *
 *  DEPLOY: Deploy > Manage deployments > Edit > New version > Deploy
 *          (Execute as: Me, Who has access: Anyone)
 */

const SYS = { USERS: 'Users', SESSIONS: 'Sessions', SHARES: 'SharedReports', DATA: 'SharedData', AUDIT: 'AuditLog' };
const SYS_HEADERS = {
  Users:         ['Username', 'Password', 'Full Name', 'Role', 'Status'],
  Sessions:      ['Token', 'Username', 'Full Name', 'Role', 'Created', 'Expires'],
  SharedReports: ['ShareID', 'Title', 'Created', 'CreatedBy', 'Ledgers', 'Filter', 'Note', 'PreparedFor', 'Expires', 'Status', 'Views', 'LastViewed', 'Total', 'Sold', 'Unsold', 'HideNames'],
  SharedData:    ['ShareID', 'Part', 'Data'],
  AuditLog:      ['Time', 'User', 'Action', 'Details']
};
const SYS_COLORS = { Users: '#4f46e5', Sessions: '#64748b', SharedReports: '#0d9488', SharedData: '#94a3b8', AuditLog: '#f59e0b' };
const SESSION_HOURS = 12;
const SESSION_HOURS_REMEMBER = 24 * 7;
const MAX_FAILS = 5;
const LOCK_SECONDS = 600;
const CHUNK_SIZE = 40000;

/* ============================== SETUP ============================== */

/** Run once from the editor (optional) – also runs automatically on first request. */
function setup() { ensureSystemSheets(true); }

function ensureSystemSheets(force) {
  const cache = CacheService.getScriptCache();
  if (!force && cache.get('sys_ok') === '1') return;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SYS_HEADERS).forEach(name => {
    let sh = ss.getSheetByName(name);
    const headers = SYS_HEADERS[name];
    if (!sh) {
      sh = ss.insertSheet(name);
      sh.getRange(1, 1, 1, headers.length).setValues([headers])
        .setFontWeight('bold').setBackground(SYS_COLORS[name]).setFontColor('#ffffff');
      sh.setFrozenRows(1);
      sh.setTabColor(SYS_COLORS[name]);
      if (name === SYS.USERS) {
        sh.getRange('A:C').setNumberFormat('@'); // keep numeric passwords as text
        sh.getRange('A1').setNote('Add one user per row.\nRole: Admin or User.\nStatus: Active or Disabled.\nPassword may be plain text (or a SHA-256 hex hash).');
        sh.setColumnWidths(1, 5, 160);
      }
      if (name === SYS.SESSIONS || name === SYS.DATA) { try { sh.hideSheet(); } catch (e) {} }
    } else {
      // repair header row if someone altered it
      const cur = sh.getRange(1, 1, 1, headers.length).getValues()[0];
      if (cur.join('|') !== headers.join('|')) sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    }
  });
  cache.put('sys_ok', '1', 21600);
}

function isSystemSheet(name) {
  const n = String(name || '').trim().toLowerCase();
  return Object.keys(SYS).some(k => SYS[k].toLowerCase() === n);
}
function getDataSheets() {
  return SpreadsheetApp.getActiveSpreadsheet().getSheets().filter(s => !isSystemSheet(s.getName()));
}
function getSys(name) { return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name); }

/* ============================== ROUTERS ============================== */

function doGet(e) {
  try {
    const imei = e.parameter.imei;
    if (!imei) return statusPage();
    ensureSystemSheets();
    if (!validateToken(e.parameter.token)) {
      return createJsonResponse({ status: 'error', code: 'AUTH', message: 'Session expired. Please sign in again.' });
    }
    return createJsonResponse({ results: performSearch([imei]) });
  } catch (error) {
    return createJsonResponse({ status: 'error', message: error.toString() });
  }
}

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents);
    const action = payload.action;
    ensureSystemSheets();

    // ---- Public actions ----
    if (action === 'login') return handleLogin(payload);
    if (action === 'getSharedReport') return handleGetSharedReport(payload);

    // ---- Everything else needs a valid session ----
    const session = validateToken(payload.token);
    if (!session) return createJsonResponse({ status: 'error', code: 'AUTH', message: 'Session expired. Please sign in again.' });

    switch (action) {
      case 'session':      return createJsonResponse({ status: 'success', user: { username: session.username, name: session.name, role: session.role } });
      case 'logout':       return handleLogout(payload, session);
      case 'createShare':  return handleCreateShare(payload, session);
      case 'listShares':   return handleListShares(session);
      case 'revokeShare':  return handleRevokeShare(payload, session);
      case 'addImeis':     audit(session.username, 'addImeis', (payload.sheetName || '') + ' / ' + (payload.imeis ? payload.imeis.length : 0)); return addImeisToSheet(payload);
      case 'searchImeis':
        if (!payload.imeis || !Array.isArray(payload.imeis)) return createJsonResponse({ status: 'error', message: 'Invalid IMEIs array' });
        return createJsonResponse({ results: performSearch(payload.imeis) });
      case 'generateReport': return generateInventoryReport(payload);
      case 'toggleSoldStatus':
        audit(session.username, 'toggleSoldStatus', payload.imei + ' -> ' + payload.targetStatus);
        return toggleImeiSoldStatus(payload);
      default:
        audit(session.username, 'assign', (payload.sheetName || 'all') + ' / ' + (payload.imeis ? payload.imeis.length : 1));
        return assignImeisToName(payload);
    }
  } catch (error) {
    return createJsonResponse({ status: 'error', message: 'POST Error: ' + error.toString() });
  }
}

function statusPage() {
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>ASAX CLOUD | Secure Endpoint</title>
  <style>body{margin:0;font-family:'Segoe UI',Roboto,Arial,sans-serif;background:#07090f;color:#00ffcc;display:flex;justify-content:center;align-items:center;height:100vh}
  .c{text-align:center;max-width:560px;padding:40px;background:rgba(15,20,30,.9);border:1px solid #1a2a3a;border-radius:12px}
  h1{font-size:3rem;margin:0 0 5px;font-weight:300;letter-spacing:5px;color:#fff}.s{color:#64748b;margin-bottom:30px;text-transform:uppercase;letter-spacing:3px}
  .e{background:rgba(239,68,68,.1);border-left:4px solid #ef4444;padding:16px 22px;text-align:left;margin-bottom:30px;font-family:monospace;color:#fca5a5;font-size:.9rem}
  .o{display:inline-block;padding:10px 20px;background:rgba(16,185,129,.1);border-radius:30px;border:1px solid rgba(16,185,129,.3);color:#34d399}</style></head>
  <body><div class="c"><h1>ASAX CLOUD</h1><div class="s">Enterprise Server Architecture</div>
  <div class="e"><strong>ERR_RESTRICTED_ACCESS:</strong><br>Direct browser access is prohibited. Please use the application.</div>
  <div class="o">SYSTEM ONLINE &amp; SECURE</div></div></body></html>`;
  return HtmlService.createHtmlOutput(html).setTitle('ASAX CLOUD - System Status').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ============================== AUTH ============================== */

function sha256Hex(text) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8)
    .map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
}

function readUsers() {
  const sh = getSys(SYS.USERS);
  const last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, 5).getValues()
    .map(r => ({
      username: String(r[0]).trim(), password: String(r[1]).trim(), name: String(r[2]).trim(),
      role: String(r[3]).trim().toLowerCase() === 'admin' ? 'admin' : 'user',
      status: (String(r[4]).trim().toLowerCase() || 'active')
    }))
    .filter(u => u.username);
}
function findUser(username) {
  const u = String(username || '').trim().toLowerCase();
  return readUsers().find(x => x.username.toLowerCase() === u) || null;
}

function handleLogin(p) {
  const username = String(p.username || '').trim();
  const password = String(p.password || '');
  if (!username || !password) return createJsonResponse({ status: 'error', message: 'Enter your username and password.' });

  const cache = CacheService.getScriptCache();
  const failKey = 'fail_' + username.toLowerCase();
  const fails = parseInt(cache.get(failKey) || '0', 10);
  if (fails >= MAX_FAILS) {
    return createJsonResponse({ status: 'error', code: 'LOCKED', message: 'Too many failed attempts. Try again in 10 minutes.' });
  }

  const users = readUsers();
  if (users.length === 0) {
    return createJsonResponse({ status: 'error', message: 'No users configured yet. Add a user in the "Users" sheet.' });
  }
  const user = users.find(x => x.username.toLowerCase() === username.toLowerCase());
  let ok = false;
  if (user) {
    const stored = user.password;
    ok = /^[a-f0-9]{64}$/i.test(stored) ? (sha256Hex(password) === stored.toLowerCase()) : (stored === password);
  }
  if (!ok) {
    cache.put(failKey, String(fails + 1), LOCK_SECONDS);
    audit(username, 'login_failed', '');
    Utilities.sleep(500);
    return createJsonResponse({ status: 'error', message: 'Incorrect username or password.' });
  }
  if (user.status !== 'active') {
    audit(username, 'login_blocked', 'account ' + user.status);
    return createJsonResponse({ status: 'error', message: 'This account is disabled. Contact the administrator.' });
  }

  cache.remove(failKey);
  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  const hours = p.remember ? SESSION_HOURS_REMEMBER : SESSION_HOURS;
  const now = new Date();
  const expires = new Date(now.getTime() + hours * 3600 * 1000);
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    getSys(SYS.SESSIONS).appendRow([token, user.username, user.name || user.username, user.role, now, expires]);
  } finally { lock.releaseLock(); }
  audit(user.username, 'login', p.remember ? 'remembered' : '');
  return createJsonResponse({
    status: 'success', token: token, expiresAt: expires.toISOString(),
    user: { username: user.username, name: user.name || user.username, role: user.role }
  });
}

function validateToken(token) {
  token = String(token || '');
  if (token.length < 32) return null;
  const cache = CacheService.getScriptCache();
  const hit = cache.get('tok_' + token);
  if (hit) {
    const s = JSON.parse(hit);
    if (s.exp > Date.now()) return s;
  }
  const sh = getSys(SYS.SESSIONS);
  const cell = sh.createTextFinder(token).matchEntireCell(true).matchCase(true).findNext();
  if (!cell || cell.getColumn() !== 1) return null;
  const r = sh.getRange(cell.getRow(), 1, 1, 6).getValues()[0];
  const exp = new Date(r[5]).getTime();
  if (!(exp > Date.now())) return null;
  const u = findUser(r[1]);
  if (!u || u.status !== 'active') return null;
  const s = { username: u.username, name: u.name || u.username, role: u.role, exp: exp };
  cache.put('tok_' + token, JSON.stringify(s), 300);
  return s;
}

function handleLogout(p, session) {
  const token = String(p.token || '');
  CacheService.getScriptCache().remove('tok_' + token);
  const sh = getSys(SYS.SESSIONS);
  const cell = sh.createTextFinder(token).matchEntireCell(true).matchCase(true).findNext();
  if (cell) sh.getRange(cell.getRow(), 6).setValue(new Date(0));
  audit(session.username, 'logout', '');
  return createJsonResponse({ status: 'success' });
}

function audit(user, action, details) {
  try { getSys(SYS.AUDIT).appendRow([new Date(), user, action, String(details || '').substring(0, 400)]); } catch (e) {}
}

/* ============================== REPORT ENGINE ============================== */

/** Cleans "Name,Sold" -> "Name" */
function cleanCustomer(v) {
  const s = String(v || '').trim();
  if (!s || s.toLowerCase() === 'available') return '';
  return s.replace(/,?\s*sold/gi, '').replace(/^[,\s]+|[,\s]+$/g, '').trim();
}

/**
 * Builds the full sold + unsold dataset for the given ledgers (sheets) and batch filter terms.
 * Row format (compact): [imei, customer, batch, ledger, state]  state: S=sold, A=allocated (unsold), V=available (unsold)
 */
function buildDataset(ledgers, terms, hideNames) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const rows = [];
  const lowTerms = (terms || []).map(t => String(t).trim().toLowerCase()).filter(Boolean);
  (ledgers || []).forEach(name => {
    if (isSystemSheet(name)) return;
    const sheet = ss.getSheetByName(name);
    if (!sheet) return;
    const lastRow = sheet.getLastRow(), lastCol = sheet.getLastColumn();
    if (lastRow < 2 || lastCol < 1) return;
    const data = sheet.getRange(1, 1, lastRow, lastCol).getValues();
    for (let c = 0; c < lastCol; c += 2) {
      const header = data[0][c] ? String(data[0][c]) : 'Unknown Batch';
      if (lowTerms.length && !lowTerms.some(t => header.toLowerCase().includes(t))) continue;
      for (let r = 1; r < data.length; r++) {
        const imei = data[r][c];
        if (imei === '' || imei === null || String(imei).trim() === '') continue;
        const assigned = data[r][c + 1] ? String(data[r][c + 1]).trim() : '';
        const sold = assigned.toLowerCase().includes('sold');
        const customer = cleanCustomer(assigned);
        rows.push([String(imei).trim(), hideNames ? '' : customer, header, name, sold ? 'S' : (customer || (hideNames && assigned && assigned.toLowerCase() !== 'available') ? 'A' : 'V')]);
      }
    }
  });
  return rows;
}

function summarize(rows) {
  let sold = 0;
  rows.forEach(r => { if (r[4] === 'S') sold++; });
  return { total: rows.length, sold: sold, unsold: rows.length - sold };
}

/* ============================== SHARED REPORTS ============================== */

function newShareId() { return Utilities.getUuid().replace(/-/g, '').substring(0, 20); }

function handleCreateShare(p, session) {
  const ledgers = (p.sheets || []).filter(s => s && !isSystemSheet(s));
  if (!ledgers.length) return createJsonResponse({ status: 'error', message: 'Select at least one month/ledger.' });
  const terms = String(p.filterText || '').split(',').map(t => t.trim()).filter(Boolean);
  const hideNames = !!p.hideNames;
  const rows = buildDataset(ledgers, terms, hideNames);
  const sum = summarize(rows);
  const id = newShareId();
  const now = new Date();
  const days = parseInt(p.expiryDays, 10) || 0;
  const expires = days > 0 ? new Date(now.getTime() + days * 86400000) : '';
  const title = String(p.title || '').trim() || ('Inventory Status Report - ' + ledgers.join(', '));

  const json = JSON.stringify(rows);
  const parts = [];
  for (let i = 0; i < json.length; i += CHUNK_SIZE) parts.push([id, parts.length, json.substring(i, i + CHUNK_SIZE)]);
  if (!parts.length) parts.push([id, 0, '[]']);

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const dsh = getSys(SYS.DATA);
    dsh.getRange(dsh.getLastRow() + 1, 1, parts.length, 3).setNumberFormat('@').setValues(parts);
    getSys(SYS.SHARES).appendRow([id, title, now, session.name, ledgers.join(', '), terms.join(', '),
      String(p.note || '').substring(0, 600), String(p.preparedFor || '').substring(0, 120), expires, 'Active', 0, '',
      sum.total, sum.sold, sum.unsold, hideNames ? 'Yes' : 'No']);
  } finally { lock.releaseLock(); }
  audit(session.username, 'createShare', id + ' / ' + ledgers.join(',') + ' / ' + sum.total + ' assets');
  return createJsonResponse({ status: 'success', id: id, total: sum.total, sold: sum.sold, unsold: sum.unsold, expires: expires ? expires.toISOString() : null, title: title });
}

function shareRecord(id) {
  const sh = getSys(SYS.SHARES);
  const cell = sh.createTextFinder(String(id || '')).matchEntireCell(true).matchCase(true).findNext();
  if (!cell || cell.getColumn() !== 1) return null;
  const row = cell.getRow();
  const v = sh.getRange(row, 1, 1, SYS_HEADERS.SharedReports.length).getValues()[0];
  return {
    row: row, id: v[0], title: v[1], created: v[2], createdBy: v[3], ledgers: String(v[4]).split(',').map(s => s.trim()).filter(Boolean),
    filter: String(v[5] || ''), note: v[6], preparedFor: v[7], expires: v[8], status: v[9], views: Number(v[10]) || 0,
    lastViewed: v[11], total: v[12], sold: v[13], unsold: v[14], hideNames: v[15] === 'Yes'
  };
}

function readSnapshot(id) {
  const sh = getSys(SYS.DATA);
  const finder = sh.createTextFinder(id).matchEntireCell(true).matchCase(true).findAll();
  const parts = finder.filter(c => c.getColumn() === 1).map(c => sh.getRange(c.getRow(), 2, 1, 2).getValues()[0]);
  parts.sort((a, b) => Number(a[0]) - Number(b[0]));
  return JSON.parse(parts.map(x => x[1]).join('') || '[]');
}

function isoOrNull(d) { return d instanceof Date ? d.toISOString() : (d ? new Date(d).toISOString() : null); }

function handleGetSharedReport(p) {
  const id = String(p.id || '').replace(/[^a-zA-Z0-9]/g, '');
  const rec = id ? shareRecord(id) : null;
  if (!rec) return createJsonResponse({ status: 'error', code: 'NOT_FOUND', message: 'This report link is not valid.' });
  if (rec.status !== 'Active') return createJsonResponse({ status: 'error', code: 'REVOKED', message: 'This report link has been withdrawn by the sender.' });
  if (rec.expires && new Date(rec.expires).getTime() < Date.now()) return createJsonResponse({ status: 'error', code: 'EXPIRED', message: 'This report link has expired.' });

  const sh = getSys(SYS.SHARES);
  if (!p.poll) {
    try { sh.getRange(rec.row, 11, 1, 2).setValues([[rec.views + 1, new Date()]]); } catch (e) {}
  }
  let rows, mode, generatedAt;
  if (p.live) {
    const cache = CacheService.getScriptCache();
    const ck = 'live_' + id;
    const hit = cache.get(ck);
    if (hit) { const o = JSON.parse(hit); rows = o.rows; generatedAt = o.at; }
    else {
      rows = buildDataset(rec.ledgers, rec.filter.split(',').map(t => t.trim()).filter(Boolean), rec.hideNames);
      generatedAt = new Date().toISOString();
      const s = JSON.stringify({ rows: rows, at: generatedAt });
      if (s.length < 90000) cache.put(ck, s, 30);
    }
    mode = 'live';
  } else {
    rows = readSnapshot(id);
    generatedAt = isoOrNull(rec.created);
    mode = 'snapshot';
  }
  return createJsonResponse({
    status: 'success', mode: mode, generatedAt: generatedAt, rows: rows,
    meta: {
      id: rec.id, title: rec.title, createdAt: isoOrNull(rec.created), createdBy: rec.createdBy, ledgers: rec.ledgers,
      filter: rec.filter, note: rec.note, preparedFor: rec.preparedFor, expires: isoOrNull(rec.expires), hideNames: rec.hideNames,
      snapshotTotals: { total: rec.total, sold: rec.sold, unsold: rec.unsold }
    }
  });
}

function handleListShares(session) {
  const sh = getSys(SYS.SHARES);
  const last = sh.getLastRow();
  if (last < 2) return createJsonResponse({ status: 'success', shares: [] });
  const vals = sh.getRange(2, 1, last - 1, SYS_HEADERS.SharedReports.length).getValues();
  const shares = vals.map(v => ({
    id: v[0], title: v[1], created: isoOrNull(v[2]), createdBy: v[3], ledgers: v[4], filter: v[5], expires: isoOrNull(v[8]),
    status: (v[9] === 'Active' && v[8] && new Date(v[8]).getTime() < Date.now()) ? 'Expired' : v[9],
    views: Number(v[10]) || 0, lastViewed: isoOrNull(v[11]), total: v[12], sold: v[13], unsold: v[14]
  })).reverse().slice(0, 100);
  return createJsonResponse({ status: 'success', shares: shares, isAdmin: session.role === 'admin' });
}

function handleRevokeShare(p, session) {
  const rec = shareRecord(p.id);
  if (!rec) return createJsonResponse({ status: 'error', message: 'Share not found.' });
  if (session.role !== 'admin' && rec.createdBy !== session.name) return createJsonResponse({ status: 'error', message: 'Only the creator or an admin can withdraw this link.' });
  getSys(SYS.SHARES).getRange(rec.row, 10).setValue(p.restore ? 'Active' : 'Revoked');
  audit(session.username, p.restore ? 'restoreShare' : 'revokeShare', rec.id);
  return createJsonResponse({ status: 'success' });
}

/* ============================== LEGACY INVENTORY FUNCTIONS (unchanged behaviour) ============================== */

/**
 * Generates report of items based on their sold/unsold status.
 */
function generateInventoryReport(payload) {
    const { sheetName, filterText, reportType } = payload; 
    if (!sheetName) return createJsonResponse({ status: 'error', message: 'Sheet Name required' });

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (isSystemSheet(sheetName)) return createJsonResponse({ status: 'error', message: 'Reserved sheet name' });
    const sheet = ss.getSheetByName(sheetName);
    
    if (!sheet) return createJsonResponse({ status: 'error', message: `Sheet "${sheetName}" not found` });

    const lastRow = sheet.getLastRow();
    const lastCol = sheet.getLastColumn();
    
    if (lastRow < 2 || lastCol < 1) return createJsonResponse({ results: [] });

    const data = sheet.getRange(1, 1, lastRow, lastCol).getValues();
    const reportData = [];
    
    const isSoldReport = (reportType === 'sold');

    // Iterate columns in pairs
    for (let c = 0; c < lastCol; c += 2) {
        const header = data[0][c] ? String(data[0][c]) : "Unknown Batch";
        
        if (filterText && !header.toLowerCase().includes(filterText.toLowerCase())) {
            continue;
        }

        for (let r = 1; r < data.length; r++) {
            const imei = data[r][c];
            if (!imei || String(imei).trim() === "") continue;

            const assignedToCell = data[r][c + 1];
            const assignedTo = assignedToCell ? String(assignedToCell).trim() : "";
            const isItemSold = assignedTo.toLowerCase().includes("sold");

            // Filter logic based on report type
            if (isSoldReport && !isItemSold) {
                continue; 
            } else if (!isSoldReport && isItemSold) {
                continue; 
            }

            reportData.push({
                imei: imei,
                assignedTo: assignedTo || "Available", 
                batch: header
            });
        }
    }

    return createJsonResponse({ results: reportData });
}

/**
 * Searches for IMEIs across ALL sheets.
 */
function performSearch(imeisToSearch) {
    const uniqueImeis = [...new Set(imeisToSearch)];
    const results = [];
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const allSheets = getDataSheets();

    const sheetData = allSheets.map(sheet => {
        const lastCol = sheet.getLastColumn();
        const lastRow = sheet.getLastRow();
        if (lastCol === 0 || lastRow === 0) return null;
        return {
            name: sheet.getName(),
            data: sheet.getRange(1, 1, lastRow, lastCol).getValues()
        };
    }).filter(Boolean);

    for (const imei of uniqueImeis) {
        const searchResult = { imei: imei, status: 'not_found', locations: [] };
        const targetImei = String(imei).trim();

        for (const sheet of sheetData) {
            for (let r = 0; r < sheet.data.length; r++) {
                for (let c = 0; c < sheet.data[r].length; c += 2) {
                    const cellVal = sheet.data[r][c] ? String(sheet.data[r][c]).trim() : "";
                    if (cellVal === targetImei) {
                        searchResult.status = 'found';
                        searchResult.locations.push({
                            name: sheet.data[r][c + 1] || 'N/A',
                            sheet: sheet.name
                        });
                    }
                }
            }
        }
        results.push(searchResult);
    }
    return results;
}

/**
 * Assigns IMEIs to a name.
 */
function assignImeisToName(data) {
  const { imeis, sheetName, overwrite, imei, name } = data;
  
  let itemsToProcess = [];
  if (imeis && Array.isArray(imeis)) itemsToProcess = imeis;
  else if (imei && name) itemsToProcess = [{ imei, name }];
  else return createJsonResponse({ status: 'error', message: 'Missing IMEI data' });

  const results = [];
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const allSheets = getDataSheets();
  
  const sheetMap = {};
  allSheets.forEach(s => sheetMap[s.getName()] = s);

  const sheetsToSearch = sheetName && sheetMap[sheetName] ? [sheetMap[sheetName]] : allSheets;

  for (const item of itemsToProcess) {
    const currentImei = String(item.imei).trim();
    const currentName = item.name;
    
    if (!currentImei) continue;

    let resultStatus = 'not_found';
    let found = false;
    
    for (const sheet of sheetsToSearch) {
      const lastRow = sheet.getLastRow();
      const lastCol = sheet.getLastColumn();
      if (lastRow === 0 || lastCol === 0) continue;

      const textFinder = sheet.createTextFinder(currentImei);
      const cell = textFinder.findNext();

      if (cell) {
        const row = cell.getRow();
        const col = cell.getColumn();

        if (col % 2 !== 0) {
            const nameCell = sheet.getRange(row, col + 1);
            const existingName = nameCell.getValue();

            if (existingName && !overwrite) {
                 resultStatus = `skipped: Already assigned to ${existingName}`;
            } else {
                 let nameToSet = currentName;
                 let retainedSold = false;
                 
                 // UPGRADE: Preserve "Sold" status if it existed previously
                 if (existingName && String(existingName).toLowerCase().includes('sold') && !String(currentName).toLowerCase().includes('sold')) {
                     nameToSet = currentName + ',Sold';
                     retainedSold = true;
                 }
                 
                 nameCell.setValue(nameToSet);
                 resultStatus = existingName ? `overwritten: Was ${existingName}${retainedSold ? ' [Retained Sold Status]' : ''}` : 'assigned';
            }
            found = true;
            break; 
        }
      }
    }
    results.push({ imei: currentImei, name: currentName, status: found ? resultStatus : 'not_found' });
  }
  return createJsonResponse({ results: results });
}

/**
 * Adds new stock columns.
 */
function addImeisToSheet(payload) {
    const { sheetName, imeis, header } = payload;
    if (!sheetName || !imeis || !header) return ContentService.createTextOutput('Missing data');
    if (isSystemSheet(sheetName)) return ContentService.createTextOutput('Error: "' + sheetName + '" is a reserved system sheet name.');

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(sheetName);

    const newYearMatch = header.match(/\d{4}/);
    const newYear = newYearMatch ? parseInt(newYearMatch[0]) : new Date().getFullYear();

    if (sheet) {
        const lastCol = sheet.getLastColumn();
        if (lastCol > 0) {
            const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
            let maxSheetYear = 0;
            
            headers.forEach(h => {
                if (typeof h === 'string') {
                    const m = h.match(/\d{4}/);
                    if (m) {
                        const y = parseInt(m[0]);
                        if (y > maxSheetYear) maxSheetYear = y;
                    }
                }
            });

            if (maxSheetYear > 0 && maxSheetYear < newYear) {
                 const archiveName = `${sheetName} ${maxSheetYear}`; 
                 if (!ss.getSheetByName(archiveName)) {
                     sheet.setName(archiveName);
                 } else {
                     sheet.setName(`${archiveName}_${Math.floor(Math.random() * 1000)}`);
                 }
                 sheet = ss.insertSheet(sheetName);
            }
        }
    } else {
        sheet = ss.insertSheet(sheetName);
    }

    const lastCol = sheet.getLastColumn();
    let targetCol = 1;

    for (let col = 1; col <= lastCol + 2; col += 2) {
        if (!sheet.getRange(1, col).getValue()) {
            targetCol = col;
            break;
        }
    }

    sheet.getRange(1, targetCol).setValue(header).setFontWeight('bold');
    sheet.getRange(1, targetCol + 1).setValue('Assigned To').setFontWeight('bold');

    if (imeis.length > 0) {
        const rows = imeis.map(i => [i]);
        sheet.getRange(2, targetCol, rows.length, 1).setValues(rows);
    }

    return ContentService.createTextOutput(`Added ${imeis.length} IMEIs to ${sheet.getName()}`);
}

function createJsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * NEW: Point of Sale handler. Toggles sold status on a specific IMEI.
 */
function toggleImeiSoldStatus(payload) {
    const { imei, targetStatus } = payload;
    if (!imei) return createJsonResponse({ status: 'error', message: 'No IMEI provided' });

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const allSheets = getDataSheets();
    const targetImei = String(imei).trim();
    let found = false;
    let finalName = "";
    let sheetUpdated = "";

    try {
        for (let s = 0; s < allSheets.length; s++) {
            const sheet = allSheets[s];
            const textFinder = sheet.createTextFinder(targetImei).matchEntireCell(true);
            const cell = textFinder.findNext();
            
            if (cell) {
                const row = cell.getRow();
                const col = cell.getColumn();
                
                if (col % 2 !== 0) { // Verify it's an IMEI column (odd columns)
                    const assignedToCell = sheet.getRange(row, col + 1);
                    let currentVal = assignedToCell.getValue() ? String(assignedToCell.getValue()).trim() : "";
                    let baseName = currentVal === "Available" ? "" : currentVal;

                    if (targetStatus === 'sold') {
                        if (!baseName.toLowerCase().includes('sold')) {
                            // If baseName has content (like "Lameck"), append ",Sold". Otherwise, just "Sold"
                            finalName = baseName === "" ? "Sold" : baseName + ",Sold";
                            assignedToCell.setValue(finalName);
                        } else {
                            finalName = baseName;
                        }
                    } else if (targetStatus === 'available') {
                        if (baseName.toLowerCase().includes('sold')) {
                            // Strip variations of "Sold", ",Sold", or ", Sold" using regex
                            finalName = baseName.replace(/,?s?sold/gi, '').trim();
                            finalName = finalName.replace(/^,|,$/g, '').trim(); // Clear hanging commas
                            assignedToCell.setValue(finalName);
                        } else {
                            finalName = baseName;
                        }
                    }
                    found = true;
                    sheetUpdated = sheet.getName();
                    break; // Exit early once found
                }
            }
        }

        if (found) {
            return createJsonResponse({ status: 'success', message: 'Update successful', newStatus: finalName || "Available" });
        } else {
            return createJsonResponse({ status: 'error', message: 'IMEI not found in active database.' });
        }
    } catch (e) {
        return createJsonResponse({ status: 'error', message: e.toString() });
    }
}