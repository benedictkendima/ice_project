// ICE Management System - vanilla JS frontend (no build step)
let token = localStorage.getItem('ice_token');
let me = null;
let registerMode = false;

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const label = (s) => (s ? String(s).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '');
const money = (v, cur = 'NGN') => {
  try { return Number(v).toLocaleString('en-NG', { style: 'currency', currency: cur }); }
  catch { return `${cur} ${Number(v).toLocaleString()}`; }
};
const money0 = (v, cur = 'NGN') => { try { return Number(v).toLocaleString('en-NG', { style: 'currency', currency: cur, maximumFractionDigits: 0 }); } catch { return `${cur} ${Math.round(v)}`; } };
const day = (s) => (s || '').slice(0, 10);

function toast(msg, isErr = false) {
  const t = $('#toast');
  t.textContent = msg; t.className = isErr ? 'err' : ''; t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.hidden = true), 3500);
}

async function api(path, { method = 'GET', json, form, blob } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let body;
  if (json) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
  if (form) body = form;
  const res = await fetch(path, { method, headers, body });
  if (res.status === 401 && token) { logout(); throw new Error('Session expired. Please sign in again.'); }
  if (!res.ok) {
    let msg = 'Request failed';
    try {
      const j = await res.json();
      msg = typeof j.detail === 'string' ? j.detail : (j.detail || []).map((e) => `${(e.loc || []).slice(1).join('.')}: ${e.msg}`).join('; ');
    } catch { /* ignore */ }
    throw new Error(msg);
  }
  if (res.status === 204) return null;
  return blob ? res.blob() : res.json();
}

// ---------- Options ----------
const OPT = {
  gender: ['male', 'female'],
  department: ['executive', 'school_of_evangelism', 'operations', 'ministry_team', 'kitchen', 'grounds', 'security'],
  staffStatus: ['active', 'on_leave', 'resigned', 'retired'],
  donorType: ['individual', 'church', 'organization'],
  memberType: ['member', 'partner', 'volunteer'],
  payment: ['cash', 'bank_transfer', 'cheque', 'online'],
  giftStatus: ['pending', 'submitted', 'success', 'rejected'],
};

// ---------- Navigation ----------
const ico = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const VIEWS = [
  ['dashboard', 'Dashboard', 'M3 13h8V3H3zM13 21h8V11h-8zM13 3v6h8V3zM3 21h8v-6H3z'],
  ['gifts', 'Online Gifts', 'M12 21s-7-4.5-9.5-9A5.5 5.5 0 0112 6a5.5 5.5 0 019.5 6c-2.5 4.5-9.5 9-9.5 9z'],
  ['donations', 'Donations', 'M12 1v22M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6'],
  ['donors', 'Donors', 'M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zM23 21v-2a4 4 0 00-3-3.9M16 3.1a4 4 0 010 7.8'],
  ['members', 'Members & Partners', 'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z'],
  ['staffs', 'Staff', 'M3 7h18v13H3zM8 7V4h8v3'],
  ['events', 'Events', 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4'],
  ['registrations', 'Registrations', 'M9 4h6v3H9zM6 5H5v16h14V5h-1M9 12h6M9 16h6'],
  ['gallery', 'Gallery', 'M3 4h18v16H3zM3 16l5-5 4 4 3-3 6 6'],
  ['messages', 'Messages', 'M3 5h18v14H3zM3 6l9 7 9-7'],
  ['reports', 'Reports & Backup', 'M4 20V10M10 20V4M16 20v-8M22 20H2'],
  ['users', 'Users', 'M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z', true],
];

function buildNav() {
  $('#nav').innerHTML = VIEWS.filter((v) => !v[3] || me?.is_admin)
    .map(([id, text, d]) => `<button data-view="${id}">${ico(d)}<span>${text}</span>${id === 'gifts' ? '<b class="pill" id="gift-pill" hidden></b>' : ''}</button>`).join('');
  $('#who').textContent = me ? `${me.username}${me.is_admin ? ' (admin)' : ''}` : '';
}

async function refreshBadge() {
  try {
    const n = (await api('/give/?status=submitted&limit=1000')).length;
    const pill = $('#gift-pill'); if (!pill) return;
    pill.textContent = n; pill.hidden = !n;
  } catch { /* ignore */ }
}

// ---------- Entity config ----------
let donorMap = {};
const ENT = {
  staffs: {
    title: 'Staff', single: 'Staff Member', path: '/staffs/', search: true,
    filter: { param: 'department', label: 'All departments', options: OPT.department },
    cols: [
      { h: 'Name', v: (r) => `${r.first_name} ${r.last_name}` },
      { h: 'Department', v: (r) => label(r.department) },
      { h: 'Position', v: (r) => r.position },
      { h: 'Phone', v: (r) => r.phone },
      { h: 'Email', v: (r) => r.email },
      { h: 'Joined', v: (r) => r.date_joined },
      { h: 'Status', v: (r) => r.status, badge: true },
    ],
    fields: [
      { n: 'first_name', l: 'First name', req: true },
      { n: 'last_name', l: 'Last name', req: true },
      { n: 'gender', l: 'Gender', t: 'select', o: OPT.gender },
      { n: 'phone', l: 'Phone' },
      { n: 'email', l: 'Email', t: 'email' },
      { n: 'department', l: 'Department', t: 'select', o: OPT.department, req: true },
      { n: 'position', l: 'Position' },
      { n: 'date_joined', l: 'Date joined', t: 'date' },
      { n: 'status', l: 'Status', t: 'select', o: OPT.staffStatus, req: true, d: 'active' },
      { n: 'address', l: 'Address', full: true },
      { n: 'job_description', l: 'Job description', t: 'textarea', full: true },
    ],
  },
  members: {
    title: 'Members & Partners', single: 'Member', path: '/members/', search: true,
    filter: { param: 'member_type', label: 'All types', options: OPT.memberType },
    cols: [
      { h: 'Name', v: (r) => r.name },
      { h: 'Type', v: (r) => r.member_type, badge: true },
      { h: 'Phone', v: (r) => r.phone },
      { h: 'Email', v: (r) => r.email },
      { h: 'Address', v: (r) => r.address },
    ],
    fields: [
      { n: 'name', l: 'Name', req: true, full: true },
      { n: 'member_type', l: 'Type', t: 'select', o: OPT.memberType, req: true, d: 'member' },
      { n: 'phone', l: 'Phone' },
      { n: 'email', l: 'Email', t: 'email', full: true },
      { n: 'address', l: 'Address', full: true },
      { n: 'notes', l: 'Notes', t: 'textarea', full: true },
    ],
  },
  donors: {
    title: 'Donors', single: 'Donor', path: '/donors/', search: true,
    filter: { param: 'donor_type', label: 'All types', options: OPT.donorType },
    cols: [
      { h: 'Name', v: (r) => r.name },
      { h: 'Type', v: (r) => label(r.donor_type) },
      { h: 'Phone', v: (r) => r.phone },
      { h: 'Email', v: (r) => r.email },
      { h: 'Address', v: (r) => r.address },
    ],
    fields: [
      { n: 'name', l: 'Name', req: true, full: true },
      { n: 'donor_type', l: 'Type', t: 'select', o: OPT.donorType, req: true, d: 'individual' },
      { n: 'phone', l: 'Phone' },
      { n: 'email', l: 'Email', t: 'email', full: true },
      { n: 'address', l: 'Address', full: true },
      { n: 'notes', l: 'Notes', t: 'textarea', full: true },
    ],
  },
  events: {
    title: 'Events', single: 'Event', path: '/events/', search: true,
    cols: [
      { h: 'Photo', v: (r) => r.image_url, img: true },
      { h: 'Date', v: (r) => r.event_date },
      { h: 'Title', v: (r) => r.title },
      { h: 'Time', v: (r) => r.event_time },
      { h: 'Location', v: (r) => r.location },
    ],
    fields: [
      { n: 'title', l: 'Title', req: true, full: true },
      { n: 'event_date', l: 'Date', t: 'date', req: true },
      { n: 'event_time', l: 'Time' },
      { n: 'location', l: 'Location', full: true },
      { n: 'description', l: 'Description', t: 'textarea', full: true },
      { n: 'image_url', l: 'Event image', t: 'image', full: true },
    ],
  },
  registrations: {
    title: 'Event Registrations', single: 'Registration', path: '/registrations/', search: true, noAdd: true, noEdit: true,
    cols: [
      { h: 'Date', v: (r) => day(r.created_at) },
      { h: 'Name', v: (r) => r.name },
      { h: 'Event', v: (r) => r.event_title },
      { h: 'Email', v: (r) => r.email },
      { h: 'Phone', v: (r) => r.phone },
      { h: 'Church', v: (r) => r.church },
    ],
    fields: [],
  },
  gallery: {
    title: 'Gallery', single: 'Media', path: '/gallery/', search: false,
    filter: { param: 'resource_type', label: 'All types', options: ['image', 'video'], client: true },
    cols: [
      { h: 'Preview', media: true },
      { h: 'Type', v: (r) => label(r.resource_type) },
      { h: 'Description', v: (r) => r.description },
      { h: 'Added', v: (r) => day(r.created_at) },
    ],
    fields: [
      { n: 'image_url', l: 'Photo', t: 'image', full: true },
      { n: 'video_url', l: 'Video (MP4, MOV or AVI, up to 50 MB)', t: 'video', full: true },
      { n: 'description', l: 'Description', full: true, max: 150 },
    ],
  },
  messages: {
    title: 'Messages', single: 'Message', path: '/contact/', search: true, noAdd: true, noEdit: true, viewer: true,
    cols: [
      { h: 'Date', v: (r) => day(r.created_at) },
      { h: 'From', v: (r) => r.name },
      { h: 'Email', v: (r) => r.email },
      { h: 'Subject', v: (r) => r.subject || '(none)' },
      { h: 'Status', v: (r) => (r.is_read ? 'read' : 'unread'), badge: true },
    ],
    fields: [],
  },
  donations: {
    title: 'Donations', single: 'Donation', path: '/donations/', noEdit: true,
    cols: [
      { h: 'Date', v: (r) => r.date_received },
      { h: 'Donor', v: (r) => donorMap[r.donor_id] || `#${r.donor_id}` },
      { h: 'Amount', v: (r) => money(r.amount, r.currency) },
      { h: 'Purpose', v: (r) => r.purpose },
      { h: 'Method', v: (r) => label(r.payment_method) },
    ],
    fields: [
      { n: 'donor_id', l: 'Donor', t: 'donor', req: true, full: true },
      { n: 'amount', l: 'Amount', t: 'number', req: true },
      { n: 'currency', l: 'Currency', req: true, d: 'NGN' },
      { n: 'payment_method', l: 'Payment method', t: 'select', o: OPT.payment, req: true, d: 'cash' },
      { n: 'date_received', l: 'Date received', t: 'date', req: true, d: new Date().toISOString().slice(0, 10) },
      { n: 'purpose', l: 'Purpose', full: true },
    ],
  },
  gifts: {
    title: 'Online Gifts', single: 'Gift', path: '/give/', search: true, noAdd: true, noEdit: true,
    filter: { param: 'status', label: 'All statuses', options: OPT.giftStatus },
    cols: [
      { h: 'Date', v: (r) => day(r.created_at) },
      { h: 'Donor', v: (r) => r.name },
      { h: 'Amount', v: (r) => money(r.amount, r.currency) },
      { h: 'Purpose', v: (r) => r.purpose },
      { h: 'Reference', v: (r) => r.reference },
      { h: 'Receipt', v: (r) => (r.receipt ? 'Yes' : '-') },
      { h: 'Status', v: (r) => r.status, badge: true },
    ],
    fields: [],
    actions: (r) => `<button class="btn sm" data-act="view">View</button>
      ${r.status !== 'success' ? '<button class="btn sm ok" data-act="confirm">Confirm</button>' : ''}
      ${r.status === 'pending' || r.status === 'submitted' ? '<button class="btn sm danger" data-act="reject">Reject</button>' : ''}`,
    onAct: (act, r) => giftAction(act, r),
  },
  users: {
    title: 'Users', single: 'User', path: '/auth/users', noEdit: true,
    cols: [
      { h: 'Username', v: (r) => r.username },
      { h: 'Role', v: (r) => (r.is_admin ? 'Admin' : 'Staff user') },
      { h: 'Created', v: (r) => day(r.created_at) },
    ],
    fields: [
      { n: 'username', l: 'Username', req: true, full: true, min: 3 },
      { n: 'password', l: 'Password (at least 6 characters)', t: 'password', req: true, full: true },
      { n: 'is_admin', l: 'Administrator (can manage users)', t: 'check', full: true },
    ],
  },
};
const itemPath = (e, id) => (e.path.endsWith('/') ? `${e.path}${id}` : `${e.path}/${id}`);

// ---------- Auth ----------
async function showLogin() {
  $('#login-view').hidden = false; $('#app-view').hidden = true;
  try {
    const { needs_setup } = await api('/auth/setup-status');
    registerMode = needs_setup;
    $('#setup-hint').hidden = !needs_setup;
    $('#login-btn').textContent = needs_setup ? 'Create admin account' : 'Sign in';
  } catch { /* server not reachable: keep the sign-in form */ }
}
async function showApp() {
  me = await api('/auth/me');
  $('#login-view').hidden = true; $('#app-view').hidden = false;
  buildNav(); refreshBadge(); go('dashboard');
}
function logout() { token = null; me = null; localStorage.removeItem('ice_token'); showLogin(); }

$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target); const btn = $('#login-btn');
  $('#login-error').textContent = ''; btn.disabled = true;
  try {
    if (registerMode) await api('/auth/register', { method: 'POST', json: { username: fd.get('username'), password: fd.get('password') } });
    const data = await api('/auth/login', { method: 'POST', form: new URLSearchParams({ username: fd.get('username'), password: fd.get('password') }) });
    token = data.access_token;
    localStorage.setItem('ice_token', token);
    e.target.reset();
    await showApp();
  } catch (err) { $('#login-error').textContent = err.message; }
  btn.disabled = false;
});

$('#logout').addEventListener('click', logout);
$('#menu-btn').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
$('#account').addEventListener('click', () => {
  const m = $('#modal');
  m.innerHTML = `<form id="pw-form"><h2>Change password</h2><div class="form-grid">
    <label class="full">Current password<input name="old_password" type="password" required autocomplete="current-password"></label>
    <label class="full">New password (at least 6 characters)<input name="new_password" type="password" required minlength="6" autocomplete="new-password"></label></div>
    <div class="form-actions"><button type="button" class="btn" id="cancel">Cancel</button><button class="btn primary" type="submit">Save</button></div></form>`;
  $('#cancel').onclick = () => m.close();
  $('#pw-form').onsubmit = async (ev) => {
    ev.preventDefault(); const fd = new FormData(ev.target);
    try { await api('/auth/change-password', { method: 'POST', json: { old_password: fd.get('old_password'), new_password: fd.get('new_password') } }); m.close(); toast('Password changed'); }
    catch (err) { toast(err.message, true); }
  };
  m.showModal();
});

$('#nav').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { go(b.dataset.view); $('#sidebar').classList.remove('open'); } });

function go(view) {
  document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  $('#page-title').textContent = { dashboard: 'Dashboard', reports: 'Reports & Backup' }[view] || ENT[view].title;
  $('#content').style.animation = 'none'; void $('#content').offsetWidth; $('#content').style.animation = '';
  const run = view === 'dashboard' ? renderDashboard() : view === 'reports' ? renderReports() : renderList(view);
  run.catch((err) => toast(err.message, true));
}

// ---------- Animated numbers ----------
function countUp() {
  document.querySelectorAll('[data-to]').forEach((el) => {
    const to = Number(el.dataset.to); const isMoney = el.dataset.money === '1'; const t0 = performance.now();
    const step = (t) => {
      const p = Math.min((t - t0) / 1100, 1); const v = to * (1 - Math.pow(1 - p, 3));
      el.textContent = isMoney ? money0(v) : Math.round(v);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

// ---------- Dashboard ----------
async function renderDashboard() {
  $('#content').innerHTML = '<div class="skeleton"></div>';
  const [sum, staffs, donations, , unread, pending, rep] = await Promise.all([
    api('/donations/summary'), api('/staffs/?limit=1000'), api('/donations/?limit=5'),
    loadDonors(), api('/contact/?is_read=false&limit=1000'), api('/give/?status=submitted&limit=1000'), api('/reports/summary'),
  ]);
  const active = staffs.filter((s) => s.status === 'active').length;
  const byDept = {};
  staffs.forEach((s) => { byDept[s.department] = (byDept[s.department] || 0) + 1; });
  const months = rep.donations_by_month.slice(0, 6).reverse();
  const max = Math.max(1, ...months.map((m) => m.total));
  const stat = (t, n, i, extra = '', money_ = false) => `<div class="card ${extra}" style="--i:${i}"><div class="muted">${t}</div><div class="num" data-to="${n}" ${money_ ? 'data-money="1"' : ''}>0</div></div>`;
  $('#content').innerHTML = `
    ${pending.length ? `<div class="alert"><span><b>${pending.length}</b> online gift${pending.length > 1 ? 's' : ''} waiting for you to check the bank and confirm.</span><button class="btn sm primary" id="goto-gifts">Review gifts</button></div>` : ''}
    <div class="cards">
      ${stat('Total staff', staffs.length, 0)}${stat('Active staff', active, 1)}${stat('Donors', sum.donor_count, 2)}
      ${stat('Total donations', sum.total_donations, 3, '', true)}${stat('Unread messages', unread.length, 4)}${stat('Gifts to confirm', pending.length, 5, pending.length ? 'hot' : '')}
    </div>
    <div class="panel"><h2>Donations, last months</h2>
      ${months.length ? `<div class="bars">${months.map((m, i) => `<div class="bar"><b>${esc(money0(m.total))}</b><i style="height:${Math.max(4, (m.total / max) * 100)}%;--i:${i}"></i><span>${esc(m.month)}</span></div>`).join('')}</div>` : '<div class="empty">No donations yet</div>'}
    </div>
    <div class="two">
      <div class="panel"><h2>Staff by department</h2>
        ${Object.keys(byDept).length ? Object.entries(byDept).map(([d, n]) => `<div class="row2"><div><span>${esc(label(d))}</span><b>${n}</b></div><div class="meter"><i style="width:${(n / staffs.length) * 100}%"></i></div></div>`).join('') : '<div class="empty">No staff yet</div>'}
      </div>
      <div class="panel"><h2>Recent donations</h2>
        ${donations.length ? `<table>${donations.map((d) => `<tr><td>${esc(d.date_received)}</td><td>${esc(donorMap[d.donor_id] || '#' + d.donor_id)}</td><td><b>${esc(money(d.amount, d.currency))}</b></td></tr>`).join('')}</table>` : '<div class="empty">No donations yet</div>'}
      </div>
    </div>`;
  $('#goto-gifts')?.addEventListener('click', () => go('gifts'));
  countUp();
}

async function loadDonors() {
  const donors = await api('/donors/?limit=1000');
  donorMap = Object.fromEntries(donors.map((d) => [d.id, d.name]));
  return donors;
}

// ---------- Reports ----------
async function renderReports() {
  $('#content').innerHTML = '<div class="skeleton"></div>';
  const r = await api('/reports/summary');
  const table = (rows, a, b, fmt = (x) => x) => (rows.length ? `<table>${rows.map((x) => `<tr><td>${esc(label(x[a]))}</td><td><b>${esc(fmt(x[b]))}</b></td></tr>`).join('')}</table>` : '<div class="empty">No data yet</div>');
  $('#content').innerHTML = `
    <div class="toolbar no-print"><span class="spacer"></span>
      <button class="btn" id="print">Print</button><button class="btn primary" id="backup">Download backup (JSON)</button></div>
    <div class="two">
      <div class="panel"><h2>Donations by month</h2>${table(r.donations_by_month.map((m) => ({ ...m, label: `${m.month} (${m.count})` })), 'label', 'total', (v) => money(v))}</div>
      <div class="panel"><h2>Top donors</h2>${table(r.top_donors, 'name', 'total', (v) => money(v))}</div>
      <div class="panel"><h2>Staff by department</h2>${table(r.staff_by_department, 'department', 'count')}</div>
      <div class="panel"><h2>Members by type</h2>${table(r.members_by_type, 'member_type', 'count')}</div>
    </div>
    <p class="muted small no-print">The backup contains every table except user accounts. Download it regularly and keep copies somewhere other than this server.</p>`;
  $('#print').onclick = () => print();
  $('#backup').onclick = async () => {
    try {
      const blob = await api('/reports/backup', { blob: true });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `ice-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(a.href);
      toast('Backup downloaded');
    } catch (err) { toast(err.message, true); }
  };
}

// ---------- Generic list ----------
let current = { key: null, rows: [] };

async function renderList(key) {
  const e = ENT[key];
  current.key = key;
  $('#content').innerHTML = `
    <div class="toolbar">
      ${e.search ? '<input id="q" type="search" placeholder="Search...">' : ''}
      ${e.filter ? `<select id="flt"><option value="">${e.filter.label}</option>${e.filter.options.map((o) => `<option value="${o}">${esc(label(o))}</option>`).join('')}</select>` : ''}
      <span class="spacer"></span>
      <button class="btn" id="export">Export CSV</button>
      ${e.noAdd ? '' : `<button class="btn primary" id="add">+ Add ${e.single}</button>`}
    </div>
    <div class="table-wrap" id="table"><div class="skeleton"></div></div>`;
  if ($('#add')) $('#add').onclick = () => openForm(key);
  $('#export').onclick = exportCsv;
  if ($('#q')) $('#q').oninput = debounce(refresh, 300);
  if ($('#flt')) $('#flt').onchange = refresh;
  await refresh();
}

async function refresh() {
  const key = current.key; const e = ENT[key];
  const params = new URLSearchParams({ limit: 1000 });
  const q = $('#q')?.value.trim(); if (q) params.set('q', q);
  const f = $('#flt')?.value;
  if (f && !e.filter.client) params.set(e.filter.param, f);
  if (key === 'donations') await loadDonors();
  let rows = await api(`${e.path}?${params}`);
  if (f && e.filter.client) rows = rows.filter((r) => r[e.filter.param] === f);
  current.rows = rows;
  drawTable();
  if (key === 'gifts') refreshBadge();
}

function drawTable() {
  const e = ENT[current.key]; const rows = current.rows;
  if (!rows.length) { $('#table').innerHTML = '<div class="empty">Nothing here yet.</div>'; return; }
  $('#table').innerHTML = `<table><thead><tr>${e.cols.map((c) => `<th>${c.h}</th>`).join('')}<th></th></tr></thead><tbody>
    ${rows.map((r, n) => `<tr style="--n:${Math.min(n, 20)}">${e.cols.map((c) => {
      if (c.media) return `<td>${r.video_url ? '<span class="vid">&#9654;</span>' : (r.image_url ? `<img class="thumb-sm" src="${esc(r.image_url)}" alt="">` : '')}</td>`;
      const v = c.v(r);
      if (c.img) return `<td>${v ? `<img class="thumb-sm" src="${esc(v)}" alt="">` : ''}</td>`;
      return `<td>${c.badge ? `<span class="badge ${esc(v)}">${esc(label(v))}</span>` : esc(v)}</td>`;
    }).join('')}<td class="actions"><div>
      ${e.actions ? e.actions(r) : ''}
      ${e.viewer ? `<button class="btn sm" data-view="${r.id}">View</button>` : ''}
      ${e.noEdit ? '' : `<button class="btn sm" data-edit="${r.id}">Edit</button>`}
      <button class="btn sm danger" data-del="${r.id}">Delete</button></div></td></tr>`).join('')}
  </tbody></table>`;
  $('#table').onclick = (ev) => {
    const row = (id) => current.rows.find((r) => r.id == id);
    const id = ev.target.closest('tr')?.querySelector('[data-del]')?.dataset.del;
    const act = ev.target.closest('[data-act]'); const ed = ev.target.closest('[data-edit]');
    const del = ev.target.closest('[data-del]'); const vw = ev.target.closest('[data-view]');
    if (act) e.onAct(act.dataset.act, row(id));
    if (vw) openMessage(row(vw.dataset.view));
    if (ed) openForm(current.key, row(ed.dataset.edit));
    if (del) removeRow(Number(del.dataset.del));
  };
}

async function removeRow(id) {
  if (!confirm('Delete this record? This cannot be undone.')) return;
  try { await api(itemPath(ENT[current.key], id), { method: 'DELETE' }); toast('Deleted'); await refresh(); }
  catch (err) { toast(err.message, true); }
}

// ---------- Online gifts ----------
function giftAction(act, r) {
  if (act === 'view') return openGift(r);
  const text = act === 'confirm'
    ? `Confirm that ${money(r.amount, r.currency)} from ${r.name} has reached the bank account? This records a donation.`
    : `Reject this gift from ${r.name}?`;
  if (!confirm(text)) return;
  api(`/give/${r.id}/${act}`, { method: 'POST' })
    .then(() => { toast(act === 'confirm' ? 'Gift confirmed and recorded as a donation' : 'Gift rejected'); $('#modal').open && $('#modal').close(); return refresh(); })
    .catch((err) => toast(err.message, true));
}

function openGift(r) {
  const m = $('#modal');
  m.innerHTML = `<h2>Gift ${esc(r.reference)}</h2>
    ${r.receipt ? `<a href="${esc(r.receipt)}" target="_blank" rel="noopener"><img class="receipt" src="${esc(r.receipt)}" alt="Transfer receipt"></a>` : '<p class="muted">No receipt photo was uploaded.</p>'}
    <dl class="kv"><dt>Status</dt><dd><span class="badge ${esc(r.status)}">${esc(label(r.status))}</span></dd>
      <dt>Amount</dt><dd><b>${esc(money(r.amount, r.currency))}</b></dd><dt>Donor</dt><dd>${esc(r.name)}</dd><dt>Email</dt><dd>${esc(r.email)}</dd>
      <dt>Purpose</dt><dd>${esc(r.purpose || '-')}</dd><dt>Message</dt><dd>${esc(r.note || '-')}</dd>
      <dt>Started</dt><dd>${esc((r.created_at || '').slice(0, 16).replace('T', ' '))}</dd>
      <dt>Said paid</dt><dd>${esc((r.submitted_at || '-').slice(0, 16).replace('T', ' '))}</dd></dl>
    <div class="form-actions"><button class="btn" id="close-g">Close</button>
      ${r.status === 'pending' || r.status === 'submitted' ? '<button class="btn danger" id="rej-g">Reject</button>' : ''}
      ${r.status !== 'success' ? '<button class="btn primary" id="ok-g">Confirm payment received</button>' : ''}</div>`;
  $('#close-g').onclick = () => m.close();
  if ($('#rej-g')) $('#rej-g').onclick = () => giftAction('reject', r);
  if ($('#ok-g')) $('#ok-g').onclick = () => giftAction('confirm', r);
  m.showModal();
}

// ---------- Message viewer ----------
async function openMessage(r) {
  const m = $('#modal');
  const when = (r.created_at || '').slice(0, 16).replace('T', ' ');
  m.innerHTML = `<h2>${esc(r.subject || '(No subject)')}</h2>
    <p class="muted small">From ${esc(r.name)} &lt;${esc(r.email)}&gt; &middot; ${esc(when)}</p>
    <p style="white-space:pre-wrap">${esc(r.message)}</p>
    <div class="form-actions"><a class="btn" href="mailto:${esc(r.email)}?subject=${encodeURIComponent('Re: ' + (r.subject || ''))}">Reply</a>
    <button class="btn primary" id="close-msg">Close</button></div>`;
  $('#close-msg').onclick = () => m.close();
  m.showModal();
  if (!r.is_read) {
    try { await api(`/contact/${r.id}/read`, { method: 'PATCH' }); r.is_read = true; drawTable(); } catch { /* ignore */ }
  }
}

// ---------- Form modal ----------
async function openForm(key, row = null) {
  const e = ENT[key];
  if (key === 'donations') await loadDonors();
  const input = (f) => {
    const val = row ? row[f.n] ?? '' : f.d ?? '';
    const req = f.req ? 'required' : '';
    if (f.t === 'select') return `<select name="${f.n}" ${req}><option value=""></option>${f.o.map((o) => `<option value="${o}" ${o === val ? 'selected' : ''}>${esc(label(o))}</option>`).join('')}</select>`;
    if (f.t === 'donor') return `<select name="${f.n}" ${req}><option value=""></option>${Object.entries(donorMap).map(([id, n]) => `<option value="${id}" ${id == val ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
    if (f.t === 'image') return `<input type="hidden" name="${f.n}" value="${esc(val)}"><input type="file" accept="image/jpeg,image/png,image/webp" data-upload="${f.n}"><img class="thumb" data-preview="${f.n}" alt="" ${val ? `src="${esc(val)}"` : 'hidden'}><span class="muted small" data-status="${f.n}"></span>`;
    if (f.t === 'video') return `<input type="hidden" name="${f.n}" value="${esc(val)}"><input type="file" accept="video/mp4,video/quicktime,video/x-msvideo" data-upload="${f.n}"><video class="thumb" data-preview="${f.n}" controls preload="metadata" ${val ? `src="${esc(val)}"` : 'hidden'}></video><span class="muted small" data-status="${f.n}"></span>`;
    if (f.t === 'textarea') return `<textarea name="${f.n}" rows="3">${esc(val)}</textarea>`;
    if (f.t === 'check') return `<input type="checkbox" name="${f.n}" ${val === true ? 'checked' : ''}>`;
    return `<input name="${f.n}" type="${f.t || 'text'}" value="${esc(val)}" ${f.max ? `maxlength="${f.max}"` : ''} ${f.min ? `minlength="${f.min}"` : ''} ${f.t === 'number' ? 'step="0.01" min="0.01"' : ''} ${f.t === 'password' ? 'minlength="6" autocomplete="new-password"' : ''} ${req}>`;
  };
  const m = $('#modal');
  m.innerHTML = `<form id="rec-form"><h2>${row ? 'Edit' : 'Add'} ${e.single}</h2>
    <div class="form-grid">${e.fields.map((f) => `<label class="${f.full ? 'full' : ''} ${f.t === 'check' ? 'check' : ''}">${f.t === 'check' ? `${input(f)}${f.l}` : `${f.l}${f.req ? ' *' : ''}${input(f)}`}</label>`).join('')}</div>
    <div class="form-actions"><button type="button" class="btn" id="cancel">Cancel</button><button class="btn primary" type="submit">Save</button></div></form>`;
  $('#cancel').onclick = () => m.close();
  m.querySelectorAll('[data-upload]').forEach((inp) => inp.addEventListener('change', async () => {
    const name = inp.dataset.upload; const file = inp.files[0];
    if (!file) return;
    const status = m.querySelector(`[data-status="${name}"]`);
    const isVideo = file.type.startsWith('video/');
    const limitMB = isVideo ? 50 : 5;
    if (file.size > limitMB * 1024 * 1024) {
      inp.value = '';
      status.textContent = '';
      toast(`This ${isVideo ? 'video' : 'photo'} is ${(file.size / 1048576).toFixed(1)} MB. The limit is ${limitMB} MB, so it cannot be uploaded. Please choose a smaller file.`, true);
      return;
    }
    status.textContent = 'Uploading... please wait';
    try {
      const fd = new FormData(); fd.append('file', file);
      const res = await api('/uploads/', { method: 'POST', form: fd });
      m.querySelector(`input[name="${name}"]`).value = res.url;
      const prev = m.querySelector(`[data-preview="${name}"]`); prev.src = res.url; prev.hidden = false;
      status.textContent = 'Uploaded. Click Save to keep it.';
    } catch (err) { status.textContent = ''; toast(err.message, true); }
  }));
  $('#rec-form').onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target); const body = {};
    e.fields.forEach((f) => {
      if (f.t === 'check') { body[f.n] = fd.get(f.n) === 'on'; return; }
      let v = fd.get(f.n); v = v === '' ? null : v;
      if (v !== null && f.t === 'number') v = Number(v);
      if (v !== null && f.t === 'donor') v = Number(v);
      body[f.n] = v;
    });
    if (e === ENT.gallery) {
      if (body.video_url) { body.resource_type = 'video'; body.image_url = null; }
      else if (body.image_url) { body.resource_type = 'image'; }
      else return toast('Please upload a photo or a video first', true);
    }
    const btn = $('button[type=submit]', ev.target); btn.disabled = true;
    try {
      await api(row ? itemPath(e, row.id) : e.path, { method: row ? 'PUT' : 'POST', json: body });
      m.close(); toast('Saved'); await refresh();
    } catch (err) { toast(err.message, true); }
    btn.disabled = false;
  };
  m.showModal();
}

// ---------- Helpers ----------
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

function exportCsv() {
  const e = ENT[current.key];
  const cols = e.cols.filter((c) => c.v);
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [cols.map((c) => q(c.h)).join(',')].concat(current.rows.map((r) => cols.map((c) => q(c.v(r))).join(',')));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
  a.download = `ice-${current.key}.csv`; a.click(); URL.revokeObjectURL(a.href);
}

// ---------- Start ----------
if (token) showApp().catch(() => showLogin()); else showLogin();

/* Show/hide password button on every password field (login, change password, new user) */
(function () {
  const EYE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17.9 17.9A10.9 10.9 0 0112 19C5 19 1 12 1 12a19 19 0 015.1-5.9M9.9 5.1A10.7 10.7 0 0112 5c7 0 11 7 11 7a19 19 0 01-2.2 3.2M1 1l22 22"/></svg>';
  function enhance(root) {
    root.querySelectorAll('input[type="password"]:not([data-eye])').forEach((inp) => {
      inp.dataset.eye = '1';
      const wrap = document.createElement('span');
      wrap.className = 'pw-wrap';
      inp.parentNode.insertBefore(wrap, inp);
      wrap.appendChild(inp);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pw-eye';
      btn.setAttribute('aria-label', 'Show password');
      btn.innerHTML = EYE;
      btn.addEventListener('click', () => {
        const show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        btn.innerHTML = show ? EYE_OFF : EYE;
        btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
        inp.focus();
      });
      wrap.appendChild(btn);
    });
  }
  enhance(document);
  new MutationObserver(() => enhance(document)).observe(document.body, { childList: true, subtree: true });
})();