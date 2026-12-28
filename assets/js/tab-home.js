import { sb } from './supabase-config.js';

const FALLBACK_SLIDES = [
  {
    title: 'Maruti Car Spa',
    subtitle: 'Foam Wash, 3M Polishing & Ceramic Coating',
    image_url: 'assets/img/hero-car-spa.jpg'
  }
];

export async function initTab(root) {
  const { data: slidesRes } = await sb
    .from('hero_slides')
    .select('*')
    .order('sort_order', { ascending: true });

  const slides = slidesRes?.length ? slidesRes : FALLBACK_SLIDES;

  const ind = root.querySelector('#heroIndicators');
  const inner = root.querySelector('#heroSlides');

  if (ind && inner) {
    ind.innerHTML = slides
      .map((_, i) => `<button type="button" data-bs-target="#heroCarousel" data-bs-slide-to="${i}" ${i === 0 ? 'class="active" aria-current="true"' : ''}></button>`)
      .join('');

    inner.innerHTML = slides
      .map((s, i) => `
        <div class="carousel-item ${i === 0 ? 'active' : ''}" data-bs-interval="2200">
          <img src="${s.image_url}" class="hero-carousel-img" alt="${s.title || 'Slide'}">
          <div class="carousel-caption d-none d-md-block bg-dark bg-opacity-50 rounded-3 px-3 py-2">
            <h5 class="mb-0">${s.title || ''}</h5>
            <small>${s.subtitle || ''}</small>
          </div>
        </div>
      `)
      .join('');
  }

  const carouselEl = root.querySelector('#heroCarousel');
  if (carouselEl && window.bootstrap?.Carousel) {
    const instance = window.bootstrap.Carousel.getOrCreateInstance(carouselEl, {
      interval: 2200,
      ride: 'carousel',
      pause: false,
      wrap: true
    });
    instance.cycle();
  }

  const { data: carsRes } = await sb.from('cars').select('*').order('id', { ascending: false });
  const cars = carsRes || [];

  const grid = root.querySelector('#homeCarsGrid');
  const search = root.querySelector('#carSearch');
  const filterBtns = [...root.querySelectorAll('[data-vfilter]')];
  let activeFilter = 'All';

  const renderCars = () => {
    if (!grid) return;
    const q = (search?.value || '').trim().toLowerCase();

    const filtered = cars.filter((c) => {
      const vt = String(c.vehicle_type || '4 Wheeler').toLowerCase();
      const matchType =
        activeFilter === 'All' ||
        (activeFilter === '2 Wheeler' && (vt.includes('2') || vt.includes('bike'))) ||
        (activeFilter === '4 Wheeler' && (vt.includes('4') || vt.includes('car')));

      const matchQuery =
        !q ||
        String(c.car || '').toLowerCase().includes(q) ||
        String(c.service || '').toLowerCase().includes(q) ||
        vt.includes(q);

      return matchType && matchQuery;
    });

    if (!filtered.length) {
      grid.innerHTML = '<div class="col-12"><div class="pista-card p-4 text-center text-muted">No matching vehicles found.</div></div>';
      return;
    }

    grid.innerHTML = filtered.map((c, idx) => {
      const split = Number(c.split ?? 50);
      return `
        <div class="col-md-6 col-lg-4">
          <div class="pista-card p-3 h-100">
            <div class="ba-stage mb-2" data-stage="${idx}">
              <span class="ba-badge ba-badge-left">Before</span>
              <span class="ba-badge ba-badge-right">After</span>
              <img src="${c.before_url}" alt="${c.car} before" class="ba-img-base">
              <div class="ba-after-clip" style="clip-path: inset(0 0 0 ${split}%);">
                <img src="${c.after_url}" alt="${c.car} after">
              </div>
              <div class="ba-divider" style="left:${split}%;"></div>
            </div>
            <input type="range" min="0" max="100" value="${split}" class="form-range ba-range" aria-label="Compare before and after">
            <div class="d-flex justify-content-between align-items-center">
              <div>
                <div class="fw-bold">${c.car}</div>
                <div class="small text-muted">${c.service}</div>
              </div>
              <span class="badge bg-success-subtle text-success-emphasis">${c.vehicle_type || '4 Wheeler'}</span>
            </div>
          </div>
        </div>
      `;
    }).join('');

    grid.querySelectorAll('.pista-card').forEach((card) => {
      const range = card.querySelector('.ba-range');
      const clip = card.querySelector('.ba-after-clip');
      const divider = card.querySelector('.ba-divider');
      if (!range || !clip || !divider) return;

      const sync = () => {
        const val = Number(range.value);
        clip.style.clipPath = `inset(0 0 0 ${val}%)`;
        divider.style.left = `${val}%`;
      };
      range.addEventListener('input', sync);
    });
  };

  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      filterBtns.forEach((b) => {
        b.classList.remove('active', 'btn-dark');
        b.classList.add('btn-outline-dark');
      });
      btn.classList.add('active', 'btn-dark');
      btn.classList.remove('btn-outline-dark');
      activeFilter = btn.dataset.vfilter;
      renderCars();
    });
  });

  search?.addEventListener('input', renderCars);
  renderCars();
}