// ICE public website: shared layout, animations and the page modules (events, gallery, giving, forms).
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const naira = (n) => `₦${Number(n).toLocaleString('en-NG')}`;
const page = document.body.dataset.page;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const NAV = [['home', 'index.html', 'Home'], ['about', 'about.html', 'About'], ['ministries', 'ministries.html', 'Ministries'],
  ['events', 'events.html', 'Events'], ['gallery', 'gallery.html', 'Gallery'], ['contact', 'contact.html', 'Contact']];

const http = {
  async get(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Request failed');
    return res.json();
  },
  async send(url, options) {
    const res = await fetch(url, options);
    let data = null;
    try { data = await res.json(); } catch { /* no body */ }
    if (!res.ok) {
      const d = data?.detail;
      throw new Error(typeof d === 'string' ? d : 'Something went wrong. Please check your details and try again.');
    }
    return data;
  },
  post(url, body) { return this.send(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); },
  postForm(url, form) { return this.send(url, { method: 'POST', body: form }); },
};

// Cloudinary: smaller, faster copies of the uploaded files
const thumb = (url, w) => (url && url.includes('res.cloudinary.com') && url.includes('/image/upload/') ? url.replace('/upload/', `/upload/w_${w},q_auto,f_auto/`) : url);
const poster = (url) => url.replace('/video/upload/', '/video/upload/so_1,w_700,q_auto,f_jpg/').replace(/\.\w+$/, '.jpg');

// ---------- shared layout ----------
$('#site-header').innerHTML = `
<header class="nav" id="nav"><div class="wrap nav-in">
  <a href="index.html" class="brand"><img src="assets/logo.jpeg" alt="ICE logo"><span>International Center<br>of Evangelism</span></a>
  <button class="burger" id="burger" aria-label="Menu" aria-expanded="false">&#9776;</button>
  <nav id="menu">${NAV.map(([id, href, text]) => `<a href="${href}" class="${id === page ? 'on' : ''}">${text}</a>`).join('')}<a href="give.html" class="btn small pulse">Give</a></nav>
</div></header>`;

$('#site-footer').innerHTML = `
<footer class="foot"><div class="wrap foot-in">
  <div class="brand light"><img src="assets/logo.jpeg" alt="ICE logo"><span>International Center<br>of Evangelism</span></div>
  <div><p>A ministry of Evangelism Resources<br>GILGAL, Dong Kasa, Miango Road, Jos, Nigeria</p>
    <div class="foot-links">${NAV.map(([, href, text]) => `<a href="${href}">${text}</a>`).join('')}<a href="give.html">Give</a></div></div>
  <p>&copy; ${new Date().getFullYear()} International Center of Evangelism<br><a href="/admin/">Staff login</a></p>
</div></footer>`;

const menu = $('#menu'); const burger = $('#burger');
burger.addEventListener('click', () => burger.setAttribute('aria-expanded', menu.classList.toggle('open')));
menu.addEventListener('click', (e) => { if (e.target.tagName === 'A') menu.classList.remove('open'); });

// scroll progress bar, sticky-nav shadow, back-to-top
const bar = document.createElement('div'); bar.className = 'progress';
const totop = document.createElement('button'); totop.className = 'totop'; totop.setAttribute('aria-label', 'Back to top'); totop.innerHTML = '&uarr;';
totop.onclick = () => scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
document.body.append(bar, totop);
let ticking = false;
function onScroll() {
  const max = document.documentElement.scrollHeight - innerHeight;
  bar.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
  $('#nav').classList.toggle('scrolled', scrollY > 10);
  totop.classList.toggle('show', scrollY > 600);
  ticking = false;
}
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
onScroll();

// reveal on scroll, staggered among siblings
const revealIO = new IntersectionObserver((entries) => entries.forEach((en) => {
  if (en.isIntersecting) { en.target.classList.add('in'); revealIO.unobserve(en.target); }
}), { threshold: 0.12 });
function observeReveals(root = document) {
  $$('.reveal:not(.seen)', root).forEach((el) => {
    el.classList.add('seen');
    const sibs = [...(el.parentElement?.children || [])].filter((c) => c.classList.contains('reveal'));
    el.style.setProperty('--d', `${(sibs.indexOf(el) % 6) * 90}ms`);
    revealIO.observe(el);
  });
}
observeReveals();

// hero headline: words fly in one by one
$$('[data-split]').forEach((h) => {
  h.innerHTML = h.textContent.trim().split(/\s+/).map((w, i) => `<span class="word" style="--i:${i}">${esc(w)}</span>`).join(' ');
});

// count-up numbers
const countIO = new IntersectionObserver((entries) => entries.forEach((en) => {
  if (!en.isIntersecting) return;
  countIO.unobserve(en.target);
  const el = en.target; const to = Number(el.dataset.count); const t0 = performance.now();
  const step = (t) => {
    const p = Math.min((t - t0) / 1600, 1);
    el.textContent = Math.round(to * (1 - Math.pow(1 - p, 4)));
    if (p < 1) requestAnimationFrame(step);
  };
  reduceMotion ? (el.textContent = to) : requestAnimationFrame(step);
}), { threshold: 0.6 });
$$('[data-count]').forEach((el) => countIO.observe(el));

// cards glow where the cursor is; hero logo drifts with the pointer
document.addEventListener('pointermove', (e) => {
  const card = e.target.closest?.('.card');
  if (card) { const r = card.getBoundingClientRect(); card.style.setProperty('--mx', `${e.clientX - r.left}px`); card.style.setProperty('--my', `${e.clientY - r.top}px`); }
});
const hero = $('.hero'); const stage = $('.stage');
if (hero && stage && !reduceMotion) {
  hero.addEventListener('pointermove', (e) => {
    const x = (e.clientX / innerWidth - 0.5) * 24; const y = (e.clientY / innerHeight - 0.5) * 24;
    stage.style.transform = `translate(${x}px, ${y}px)`;
  });
}

// ---------- helpers ----------
function eventCard(ev, withButton) {
  const d = new Date(`${ev.event_date}T00:00:00`);
  const cat = [d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }), ev.location].filter(Boolean).map(esc).join(' | ');
  const img = ev.image_url ? `<img src="${esc(thumb(ev.image_url, 800))}" alt="${esc(ev.title)}" loading="lazy">` : '<span>&#10013;</span>';
  return `<article class="event reveal">
    <div class="ev-img ${ev.image_url ? '' : 'none'}">${img}</div>
    <div class="ev-body"><span class="cat">${cat}</span><h3>${esc(ev.title)}</h3>${ev.event_time ? `<p class="meta">${esc(ev.event_time)}</p>` : ''}${ev.description ? `<p>${esc(ev.description)}</p>` : ''}
    ${withButton ? `<button class="btn small" data-reg="${ev.id}" data-title="${esc(ev.title)}">Register</button>` : '<a class="more" href="events.html">View event</a>'}</div>
  </article>`;
}

function bindForm(form, note, url, extra = () => ({}), okMessage = 'Thank you! We have received your message.', onOk = () => {}) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('button[type=submit]', form);
    note.className = 'note'; note.textContent = 'Sending...'; btn.disabled = true;
    try {
      await http.post(url, { ...Object.fromEntries(new FormData(form)), ...extra() });
      note.textContent = okMessage; form.reset(); onOk();
    } catch (err) { note.className = 'note bad'; note.textContent = err.message; }
    btn.disabled = false;
  });
}

function confetti() {
  if (reduceMotion) return;
  const c = document.createElement('canvas'); c.id = 'confetti'; document.body.appendChild(c);
  const ctx = c.getContext('2d'); c.width = innerWidth; c.height = innerHeight;
  const colors = ['#a3182f', '#d4ac4f', '#0b2a5b', '#f0d58a', '#1a4797'];
  const bits = Array.from({ length: 140 }, () => ({
    x: innerWidth / 2, y: innerHeight * 0.45, vx: (Math.random() - 0.5) * 16, vy: Math.random() * -15 - 4,
    s: Math.random() * 8 + 4, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: colors[Math.floor(Math.random() * colors.length)],
  }));
  const t0 = performance.now();
  (function frame(t) {
    ctx.clearRect(0, 0, c.width, c.height);
    bits.forEach((b) => { b.vy += 0.35; b.x += b.vx; b.y += b.vy; b.r += b.vr; ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.fillStyle = b.c; ctx.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); ctx.restore(); });
    if (t - t0 < 3200) requestAnimationFrame(frame); else c.remove();
  })(t0);
}

// ---------- pages ----------
async function initHome() {
  const box = $('#home-events');
  try {
    const all = await http.get('/public/events');
    const list = all.slice(0, 3);
    box.innerHTML = list.length ? list.map((ev) => eventCard(ev, false)).join('') : '<p class="empty-state">New events will be announced here soon.</p>';
    observeReveals(box);
    const ev = all[0];
    if (ev) { // the floating card shows the next event
      const d = new Date(`${ev.event_date}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long' });
      $('#feat-kicker').textContent = 'Next event';
      $('#feat-title').textContent = ev.title;
      $('#feat-meta').textContent = [d, ev.event_time, ev.location].filter(Boolean).join(' | ');
      if (ev.image_url) $('#feat-img').src = thumb(ev.image_url, 500);
      $('#feat-btn').textContent = 'Register'; $('#feat-btn').href = 'events.html';
    }
  } catch { box.innerHTML = ''; }
}

async function initEvents() {
  const box = $('#events'); const dialog = $('#reg-dialog'); const form = $('#reg-form'); const note = $('#reg-note');
  try {
    const list = await http.get('/public/events');
    box.innerHTML = list.length ? list.map((ev) => eventCard(ev, true)).join('') : '<p class="empty-state">There are no upcoming events right now. Please check back soon.</p>';
    observeReveals(box);
  } catch { box.innerHTML = '<p class="empty-state">Events could not be loaded. Please try again later.</p>'; }
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-reg]'); if (!b) return;
    $('#reg-event-id').value = b.dataset.reg; $('#reg-title').textContent = b.dataset.title; note.textContent = ''; dialog.showModal();
  });
  $('#reg-cancel').onclick = () => dialog.close();
  bindForm(form, note, '/registrations/', () => ({ event_id: Number($('#reg-event-id').value) }),
    'You are registered. God bless you!', () => setTimeout(() => dialog.close(), 1800));
}

async function initGallery() {
  const box = $('#gallery'); let items = []; let filter = 'all';
  const visible = () => items.filter((i) => filter === 'all' || (filter === 'video' ? i.video_url : !i.video_url));
  function draw() {
    const list = visible();
    box.innerHTML = list.length ? list.map((i, n) => {
      const cap = i.description ? `<div class="ov">${esc(i.description)}</div>` : '';
      if (i.video_url) return `<figure class="reveal" data-anim="zoom" data-i="${n}"><img src="${esc(poster(i.video_url))}" alt="${esc(i.description || 'ICE video')}" loading="lazy"><span class="play">&#9654;</span>${cap}</figure>`;
      return `<figure class="reveal" data-anim="zoom" data-i="${n}"><img src="${esc(thumb(i.image_url, 700))}" alt="${esc(i.description || 'ICE gallery photo')}" loading="lazy">${cap}</figure>`;
    }).join('') : '<p class="empty-state">Nothing here yet. Photos and videos will be added soon.</p>';
    observeReveals(box);
  }
  try { items = (await http.get('/public/gallery?limit=50')).filter((i) => i.image_url || i.video_url); draw(); }
  catch { box.innerHTML = '<p class="empty-state">The gallery could not be loaded.</p>'; }
  $$('.filters .chip').forEach((b) => b.addEventListener('click', () => {
    filter = b.dataset.f; $$('.filters .chip').forEach((x) => x.classList.toggle('on', x === b)); draw();
  }));
  box.addEventListener('click', (e) => { const f = e.target.closest('figure[data-i]'); if (f) openLightbox(visible(), Number(f.dataset.i)); });
}

function openLightbox(list, start) {
  let i = start;
  const lb = document.createElement('div'); lb.className = 'lightbox'; lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-modal', 'true');
  lb.innerHTML = `<button class="lb-btn lb-x" aria-label="Close">&times;</button>
    ${list.length > 1 ? '<button class="lb-btn lb-prev" aria-label="Previous">&lsaquo;</button><button class="lb-btn lb-next" aria-label="Next">&rsaquo;</button>' : ''}<div class="box"></div>`;
  const show = () => {
    const it = list[i];
    $('.box', lb).innerHTML = `${it.video_url ? `<video src="${esc(it.video_url)}" controls autoplay playsinline></video>` : `<img src="${esc(thumb(it.image_url, 1600))}" alt="${esc(it.description || '')}">`}${it.description ? `<p>${esc(it.description)}</p>` : ''}`;
  };
  const move = (d) => { i = (i + d + list.length) % list.length; show(); };
  const close = () => { lb.remove(); document.body.style.overflow = ''; removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') move(1); else if (e.key === 'ArrowLeft') move(-1); };
  lb.addEventListener('click', (e) => {
    if (e.target === lb || e.target.closest('.lb-x')) close();
    else if (e.target.closest('.lb-next')) move(1);
    else if (e.target.closest('.lb-prev')) move(-1);
  });
  addEventListener('keydown', onKey);
  document.body.style.overflow = 'hidden'; document.body.appendChild(lb); show();
}

function initContact() { bindForm($('#contact-form'), $('#form-note'), '/contact/'); }

function initGive() {
  const form = $('#give-form'); const amount = $('#amount'); const note = $('#give-note');
  const chips = $$('.chip');
  const setStep = (n) => {
    $$('[data-panel]').forEach((p) => p.classList.toggle('on', Number(p.dataset.panel) === n));
    $$('#steps li').forEach((li, k) => { li.classList.toggle('on', k === n - 1); li.classList.toggle('done', k < n - 1); });
  };
  chips.forEach((c) => c.addEventListener('click', () => { amount.value = c.dataset.amt; chips.forEach((x) => x.classList.toggle('on', x === c)); }));
  amount.addEventListener('input', () => chips.forEach((x) => x.classList.toggle('on', x.dataset.amt === amount.value)));

  let gift = null;
  const store = (v) => { try { v ? sessionStorage.setItem('ice_gift', JSON.stringify(v)) : sessionStorage.removeItem('ice_gift'); } catch { /* private mode */ } };
  function showTransfer(g) {
    gift = g; const a = g.account_details;
    $('#t-amount').textContent = naira(g.amount); $('#t-bank').textContent = a.bank_name;
    $('#t-acct-num').textContent = a.account_number; $('#t-name').textContent = a.account_name; $('#t-ref').textContent = g.reference;
    setStep(2);
  }
  try { const saved = JSON.parse(sessionStorage.getItem('ice_gift') || 'null'); if (saved?.reference) showTransfer(saved); } catch { /* ignore */ }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('button[type=submit]', form); note.className = 'note'; note.textContent = '';
    const value = Number(amount.value);
    if (!(value >= 100)) { note.className = 'note bad'; note.textContent = 'The minimum gift is ₦100.'; return; }
    btn.disabled = true;
    try {
      const d = await http.post('/give/initialize', { name: form.name.value, email: form.email.value, amount: value, purpose: form.purpose.value || null });
      store(d); showTransfer(d);
      scrollTo({ top: $('#give-card').offsetTop - 110, behavior: reduceMotion ? 'auto' : 'smooth' });
    } catch (err) { note.className = 'note bad'; note.textContent = err.message; }
    btn.disabled = false;
  });

  $$('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
    const text = $(b.dataset.copy).textContent.trim();
    try { await navigator.clipboard.writeText(text); }
    catch { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); }
    const old = b.textContent; b.textContent = 'Copied ✓'; b.classList.add('ok');
    setTimeout(() => { b.textContent = old; b.classList.remove('ok'); }, 1600);
  }));

  const file = $('#receipt'); const prev = $('#receipt-prev');
  file.addEventListener('change', () => {
    const f = file.files[0];
    if (f) { prev.src = URL.createObjectURL(f); prev.hidden = false; } else prev.hidden = true;
  });

  $('#paid-btn').addEventListener('click', async (e) => {
    const btn = e.currentTarget; const msg = $('#paid-note'); msg.className = 'note'; msg.textContent = 'Sending...'; btn.disabled = true;
    const fd = new FormData();
    if (file.files[0]) fd.append('file', file.files[0]);
    if ($('#receipt-note').value.trim()) fd.append('note', $('#receipt-note').value.trim());
    try {
      await http.postForm(`/give/${encodeURIComponent(gift.reference)}/receipt`, fd);
      $('#done-ref').textContent = gift.reference; store(null); setStep(3); confetti();
      scrollTo({ top: $('#give-card').offsetTop - 110, behavior: reduceMotion ? 'auto' : 'smooth' });
      msg.textContent = '';
    } catch (err) { msg.className = 'note bad'; msg.textContent = err.message; }
    btn.disabled = false;
  });

  const reset = () => { gift = null; store(null); form.reset(); chips.forEach((x) => x.classList.remove('on')); file.value = ''; prev.hidden = true; $('#receipt-note').value = ''; setStep(1); };
  $('#start-over').addEventListener('click', reset);
  $('#give-again').addEventListener('click', reset);
}

({ home: initHome, events: initEvents, gallery: initGallery, contact: initContact, give: initGive })[page]?.();
