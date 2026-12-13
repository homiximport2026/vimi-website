(() => {
  const V = window.VIMI || {};
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => (el ? [...el.querySelectorAll(s)] : []);

  /* reveal on scroll */
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' }) : null;
  $$('.reveal').forEach(el => (io ? io.observe(el) : el.classList.add('in')));

  /* header */
  const burger = $('[data-burger]'), nav = $('.main-nav');
  const hd = $('.site-header'), inner = $('.hd-inner');
  const fitNav = () => { if (!hd || !inner) return; hd.classList.remove('tight', 'compact');
    for (const c of ['tight', 'compact']) { if (inner.scrollWidth <= inner.clientWidth) break; hd.classList.add(c); } };
  fitNav(); addEventListener('resize', fitNav); document.fonts?.ready.then(fitNav);
  burger?.addEventListener('click', () => { const o = nav.classList.toggle('open'); burger.setAttribute('aria-expanded', o); });
  $('[data-open-search]')?.addEventListener('click', () => { const f = $('.search-bar'); f.hidden = !f.hidden; if (!f.hidden) f.querySelector('input').focus(); });

  /* hero slider */
  const slides = $$('.hero-slide'), dots = $$('[data-slide]');
  if (slides.length > 1) {
    let i = 0;
    const go = n => { slides[i].classList.remove('on'); dots[i]?.classList.remove('on'); i = (n + slides.length) % slides.length; slides[i].classList.add('on'); dots[i]?.classList.add('on'); };
    let timer = setInterval(() => go(i + 1), 7000);
    dots.forEach(d => d.addEventListener('click', () => { clearInterval(timer); go(+d.dataset.slide); timer = setInterval(() => go(i + 1), 7000); }));
  }

  /* gallery */
  $$('[data-g-thumb]').forEach(b => b.addEventListener('click', () => {
    $('[data-g-main]').src = b.dataset.gThumb;
    $$('[data-g-thumb]').forEach(x => x.classList.toggle('on', x === b));
  }));

  /* toast */
  const toast = msg => { const t = $('[data-toast]'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2600); };

  /* ---------- sign-in modal ---------- */
  const modal = $('#auth-modal');
  let nextUrl = location.pathname + location.search, email = '', lastFocus = null;
  const showError = code => { const e = $('[data-auth-error]'); e.textContent = code ? (V.errors[code] || code) : ''; e.hidden = !code; };
  const step = s => $$('[data-step]', modal).forEach(x => (x.hidden = x.dataset.step !== s));
  function openLogin(next, err) {
    nextUrl = next || nextUrl;
    $$('[data-oauth]', modal).forEach(a => (a.href = `${V.prefix}/auth/${a.dataset.oauth}?next=${encodeURIComponent(nextUrl)}`));
    showError(err); step('start'); lastFocus = document.activeElement;
    modal.hidden = false; document.body.style.overflow = 'hidden';
    setTimeout(() => $('#auth-email').focus(), 50);
  }
  function closeLogin() { modal.hidden = true; document.body.style.overflow = ''; lastFocus?.focus?.(); }
  $$('[data-close]', modal).forEach(b => b.addEventListener('click', closeLogin));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && modal && !modal.hidden) closeLogin(); });
  $$('[data-login]').forEach(b => b.addEventListener('click', () => openLogin()));

  // any non-2xx or network failure becomes an error code — never a silent "success"
  const post = (url, data) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) })
    .then(async r => { const body = await r.json().catch(() => ({})); if (!r.ok && !body.error) body.error = r.status === 429 ? 'rate_limited' : 'mail_failed'; return { status: r.status, body }; })
    .catch(() => ({ status: 0, body: { error: 'network' } }));

  async function sendCode(btn, resend) {
    btn && (btn.disabled = true);
    const { body } = await post('/auth/email/start', { email });
    btn && (btn.disabled = false);
    if (body.error || !body.ok) return showError(body.error || 'mail_failed');
    showError(''); step('code');
    const sent = $('[data-sent-text]');
    sent.textContent = (resend ? sent.dataset.templateResent : sent.dataset.template).replace('{email}', email);
    $('[data-dev-note]').hidden = !body.dev_mailbox;
    $('#auth-code').value = ''; $('#auth-code').focus();
  }
  $('[data-otp-start]')?.addEventListener('submit', e => {
    e.preventDefault();
    email = e.target.email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return showError('invalid_email');
    sendCode(e.target.querySelector('button'));
  });
  $('[data-otp-verify]')?.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.target.querySelector('button'); btn.disabled = true;
    const { body } = await post('/auth/email/verify', { email, code: e.target.code.value.trim(), next: nextUrl });
    btn.disabled = false;
    if (body.error) return showError(body.error);
    location.href = body.redirect || '/';
  });
  $('#auth-code')?.addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); if (e.target.value.length === 6) e.target.form.requestSubmit(); });
  $('[data-resend]')?.addEventListener('click', e => sendCode(e.target, true));
  $('[data-change]')?.addEventListener('click', () => { step('start'); showError(''); });

  // gated links open the modal instead of navigating
  const stripLang = p => p.replace(/^\/(es|pt|ar|zh)(?=\/|$)/, '') || '/';
  const isGated = p => V.gated.some(g => p === g || p.startsWith(g + '/'));
  document.addEventListener('click', e => {
    if (V.authed) return;
    const a = e.target.closest('a[href]');
    if (!a || a.target === '_blank' || e.metaKey || e.ctrlKey) return;
    const u = new URL(a.href, location.href);
    if (u.origin !== location.origin || !isGated(stripLang(u.pathname))) return;
    e.preventDefault();
    openLogin(u.pathname + u.search);
  });
  const qs = new URLSearchParams(location.search);
  if (qs.get('login') === '1' && !V.authed) {
    openLogin(qs.get('next') || '/', qs.get('error'));
    history.replaceState(null, '', location.pathname);
  }

  /* favorites & inquiry list */
  async function act(url, onOk) {
    if (!V.authed) return openLogin(location.pathname);
    const r = await fetch(url, { method: 'POST', headers: { Accept: 'application/json' } });
    if (r.status === 401) return openLogin(location.pathname);
    if (r.redirected || !r.headers.get('content-type')?.includes('json')) return (location.href = r.url);
    if (r.ok) onOk(await r.json());
  }
  document.addEventListener('click', e => {
    const fav = e.target.closest('[data-fav]');
    if (fav) {
      e.preventDefault();
      act(`/favorites/${fav.dataset.fav}`, d => {
        $$(`[data-fav="${fav.dataset.fav}"]`).forEach(b => { b.classList.toggle('on', d.favorited); b.setAttribute('aria-pressed', d.favorited); const s = b.querySelector('span'); if (s) s.textContent = d.favorited ? V.msg.saved : V.msg.save; });
      });
    }
    const add = e.target.closest('[data-add-inquiry]');
    if (add) {
      e.preventDefault();
      act(`/inquiry/add/${add.dataset.addInquiry}`, d => {
        $$(`[data-add-inquiry="${add.dataset.addInquiry}"]`).forEach(b => { b.classList.add('on'); b.textContent = V.msg.inInquiry; });
        const c = $('[data-cart-count]'); c.textContent = d.count; c.hidden = !d.count;
        toast(V.msg.added);
      });
    }
    const wa = e.target.closest('[data-wa-product]');
    if (wa) navigator.sendBeacon?.(`/t/wa/${wa.dataset.waProduct}`);
    const now = e.target.closest('[data-inquire-now]');
    if (now && V.authed) {
      e.preventDefault();
      act(`/inquiry/add/${now.dataset.inquireNow}`, () => (location.href = now.href));
    }
  });

  /* cookie consent + Google Analytics (only after consent) */
  const consent = document.cookie.match(/(?:^|; )vimi_consent=(\d)/)?.[1];
  const loadGA = () => {
    if (!V.ga) return;
    const s = document.createElement('script'); s.async = true; s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(V.ga)}`; document.head.appendChild(s);
    window.dataLayer = window.dataLayer || []; window.gtag = function () { dataLayer.push(arguments); }; gtag('js', new Date()); gtag('config', V.ga, { anonymize_ip: true });
  };
  if (consent === '1') loadGA();
  else if (consent == null && $('[data-cookie]')) $('[data-cookie]').hidden = false;
  $$('[data-consent]').forEach(b => b.addEventListener('click', () => {
    document.cookie = `vimi_consent=${b.dataset.consent}; Max-Age=${400 * 86400}; Path=/; SameSite=Lax`;
    $('[data-cookie]').hidden = true;
    if (b.dataset.consent === '1') loadGA();
  }));
})();
