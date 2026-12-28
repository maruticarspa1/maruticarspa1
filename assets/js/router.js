import { sb } from './supabase-config.js';

const ROUTES = {
  home: { title: 'Home | Maruti Car Spa', html: 'tabs/home.html', mod: './tab-home.js', theme: 'user' },
  services: { title: 'Take Services | Maruti Car Spa', html: 'tabs/services.html', mod: './tab-services.js', theme: 'user' },
  about: { title: 'About Us | Maruti Car Spa', html: 'tabs/about.html', mod: './tab-about.js', theme: 'user' },
  contact: { title: 'Contact Us | Maruti Car Spa', html: 'tabs/contact.html', mod: './tab-contact.js', theme: 'user' },
  feedback: { title: 'Feedback | Maruti Car Spa', html: 'tabs/feedback.html', mod: './tab-feedback.js', theme: 'user' },
  admin: { title: 'Admin Panel | Maruti Car Spa', html: 'tabs/admin.html', mod: './tab-admin.js', theme: 'admin' }
};

let loaderEl = null;
let loaderCarUrl = localStorage.getItem('mcs_loader_car') || '';

function closeMobileNav() {
  const collapseEl = document.querySelector('.navbar-collapse.show, .navbar-collapse.collapsing');
  if (!collapseEl) return;

  if (window.bootstrap?.Collapse) {
    const instance = window.bootstrap.Collapse.getOrCreateInstance(collapseEl, { toggle: false });
    instance.hide();
  } else {
    collapseEl.classList.remove('show');
    const toggler = collapseEl.id
      ? document.querySelector(`[data-bs-target="#${collapseEl.id}"], .navbar-toggler`)
      : document.querySelector('.navbar-toggler');
    toggler?.setAttribute('aria-expanded', 'false');
  }
}

async function fetchLatestLoaderUrl() {
  const cached = localStorage.getItem('mcs_loader_car') || '';
  try {
    const { data, error } = await sb
      .from('app_settings')
      .select('loader_car_url')
      .eq('id', 1)
      .maybeSingle();

    if (!error && data) {
      if (data.loader_car_url) {
        loaderCarUrl = data.loader_car_url;
        localStorage.setItem('mcs_loader_car', loaderCarUrl);
      } else {
        loaderCarUrl = cached;
      }
      return loaderCarUrl;
    }
  } catch {}
  loaderCarUrl = cached;
  return loaderCarUrl;
}

function updateLoaderMedia() {
  const img = document.getElementById('mcsLoaderImg');
  const placeholder = document.getElementById('mcsLoaderPlaceholder');
  if (!img || !placeholder) return;

  placeholder.style.display = 'none';
  if (loaderCarUrl) {
    img.src = loaderCarUrl;
    img.style.display = 'block';
  } else {
    img.removeAttribute('src');
    img.style.display = 'none';
  }
}

async function ensureLoader() {
  if (loaderEl) return loaderEl;

  loaderEl = document.createElement('div');
  loaderEl.id = 'mcsPageLoader';
  loaderEl.innerHTML = `
    <div class="mcs-road">
      <img id="mcsLoaderImg" class="mcs-drive-car" alt="Driving Car" style="display:none">
      <div id="mcsLoaderPlaceholder" style="display:none"></div>
    </div>
    <div class="text-warning small fw-semibold mt-3">Loading Maruti Car Spa...</div>
  `;
  document.body.appendChild(loaderEl);

  const img = loaderEl.querySelector('#mcsLoaderImg');
  img?.addEventListener('error', () => {
    const fallback = localStorage.getItem('mcs_loader_car') || '';
    if (fallback && img.src !== fallback) {
      img.src = fallback;
    } else {
      img.style.display = 'none';
    }
  });

  window.addEventListener('mcs-loader-updated', (e) => {
    loaderCarUrl = e.detail || localStorage.getItem('mcs_loader_car') || '';
    updateLoaderMedia();
  });

  await fetchLatestLoaderUrl();
  updateLoaderMedia();
  return loaderEl;
}

function applyTheme(theme) {
  const sheet = document.getElementById('themeStylesheet');
  if (!sheet) return;
  const isAdmin = theme === 'admin';
  sheet.href = isAdmin ? 'assets/css/admin-theme.css' : 'assets/css/pista-theme.css';
  document.body.classList.toggle('theme-admin', isAdmin);
  document.body.classList.toggle('theme-user', !isAdmin);
}

async function navigate() {
  closeMobileNav();

  const key = (location.hash || '#home').replace(/^#/, '').toLowerCase();
  const route = ROUTES[key] || ROUTES.home;
  document.title = route.title;
  applyTheme(route.theme);

  const root = document.getElementById('appRoot');
  const loader = await ensureLoader();

  await fetchLatestLoaderUrl();
  updateLoaderMedia();

  loader.classList.remove('show');
  void loader.offsetWidth;
  loader.classList.add('show');

  const minWait = new Promise(r => setTimeout(r, 2000));
  const work = (async () => {
    const res = await fetch(`${route.html}?v=${Date.now()}`);
    if (!res.ok) throw new Error(`Failed to load ${route.html}`);
    root.innerHTML = await res.text();
    const mod = await import(`${route.mod}?v=${Date.now()}`);
    if (typeof mod.initTab === 'function') await mod.initTab(root);
  })();

  try {
    await Promise.all([work, minWait]);
  } catch (err) {
    root.innerHTML = `<div class="alert alert-danger">${err.message}</div>`;
  } finally {
    loader.classList.remove('show');
  }
}

document.addEventListener('click', (e) => {
  const link = e.target.closest('.navbar-collapse a.nav-link, .navbar-collapse .btn');
  if (!link) return;
  setTimeout(closeMobileNav, 50);
});

window.addEventListener('hashchange', navigate);
navigate();