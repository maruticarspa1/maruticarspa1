import { sb, getClientToken } from './supabase-config.js';

const FALLBACK_SERVICES = [
  { name: 'Foam Wash & Wax', price_min: 100, price_max: 1000, vehicle_type: 'All' },
  { name: 'Interior & Exterior Cleaning', price_min: 150, price_max: 1500, vehicle_type: 'All' },
  { name: 'Engine Coating', price_min: 100, price_max: 5000, vehicle_type: 'All' },
  { name: 'Coating', price_min: 100, price_max: 10000, vehicle_type: 'Car' }
];

export async function initTab(root) {
  const token = getClientToken();
  const form = root.querySelector('#bookingForm');
  const box = root.querySelector('#myBookingsBox');
  const listEl = root.querySelector('#myBookingsList');
  const typeSel = root.querySelector('#vehicleType');
  const label = root.querySelector('#modelLabel');
  const serviceSel = root.querySelector('#serviceSelect');
  const priceBadge = root.querySelector('#selectedPriceBadge');
  const newBookingBtn = root.querySelector('#newBookingBtn');

  if (!form || !typeSel || !serviceSel) {
    root.innerHTML = '<div class="alert alert-warning">Booking form elements missing in tabs/services.html.</div>';
    return;
  }

  const phoneInput = form.querySelector('input[name="phone"]');
  const submitBtn = form.querySelector('button[type="submit"], button.btn-pista');

  let editingId = null;

  phoneInput?.addEventListener('input', () => {
    phoneInput.value = phoneInput.value.replace(/\D/g, '').slice(0, 10);
  });

  const { data: catalogRes } = await sb
    .from('services_catalog')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('id', { ascending: true });

  const catalog = catalogRes?.length ? catalogRes : FALLBACK_SERVICES;

  const formatRange = (s) => {
    const minP = s.price_min ?? s.price ?? 0;
    const maxP = s.price_max ?? s.price ?? minP;
    return minP === maxP ? `₹${minP}` : `₹${minP} - ₹${maxP}`;
  };

  const updatePriceBadge = () => {
    const opt = serviceSel.selectedOptions[0];
    if (priceBadge) {
      priceBadge.textContent = `Estimated Price Range: ${opt?.dataset?.range || '₹0'}`;
    }
  };

  const populateServices = (selectedName = '') => {
    const isBike = typeSel.value === 'Bike';
    const items = catalog.filter(s => {
      const vt = String(s.vehicle_type || 'All').toLowerCase();
      if (vt === 'all' || vt === '') return true;
      return isBike
        ? (vt.includes('bike') || vt.includes('2'))
        : (vt.includes('car') || vt.includes('4'));
    });
    const list = items.length ? items : catalog;
    serviceSel.innerHTML = list
      .map(s => {
        const range = formatRange(s);
        return `<option value="${s.name}" data-price="${s.price_min ?? s.price ?? 0}" data-range="${range}">${s.name} — ${range}</option>`;
      })
      .join('');
    if (selectedName) serviceSel.value = selectedName;
    updatePriceBadge();
  };

  const resetFormMode = () => {
    editingId = null;
    form.reset();
    if (label) label.textContent = 'Car Model';
    populateServices();
    if (submitBtn) submitBtn.textContent = 'Submit Request';
  };

  typeSel.addEventListener('change', () => {
    if (label) label.textContent = typeSel.value === 'Bike' ? 'Bike Model' : 'Car Model';
    populateServices();
  });
  serviceSel.addEventListener('change', updatePriceBadge);
  populateServices();

  async function loadMine() {
    const { data, error } = await sb
      .from('bookings')
      .select('*')
      .eq('client_token', token)
      .order('id', { ascending: false });

    if (error || !data?.length || !box || !listEl) {
      form.classList.remove('d-none');
      box?.classList.add('d-none');
      return;
    }

    form.classList.add('d-none');
    box.classList.remove('d-none');

    listEl.innerHTML = data.map(b => `
      <div class="border-bottom py-3">
        <div class="d-flex justify-content-between align-items-start flex-wrap gap-2">
          <div>
            <span class="badge bg-success-subtle text-success-emphasis">${b.vehicle_type || 'Car'}</span>
            <b>${b.user_name}</b> (${b.phone}) — <b>${b.car_name}</b>
            <div class="small text-muted">
              Service: ${b.service_name} • Charge: <b>${b.service_price_range || ('₹' + (b.service_price ?? 0))}</b>
            </div>
          </div>
          <div class="d-flex gap-2">
            <button class="btn btn-sm btn-outline-primary" data-edit="${b.id}">Edit</button>
            <button class="btn btn-sm btn-outline-danger" data-del="${b.id}">Delete</button>
          </div>
        </div>
      </div>
    `).join('');

    listEl.querySelectorAll('[data-edit]').forEach(btn => {
      btn.addEventListener('click', () => {
        const row = data.find(x => x.id === Number(btn.dataset.edit));
        if (!row) return;
        editingId = row.id;

        typeSel.value = row.vehicle_type || 'Car';
        if (label) label.textContent = typeSel.value === 'Bike' ? 'Bike Model' : 'Car Model';
        if (form.elements.car_name) form.elements.car_name.value = row.car_name || '';
        if (form.elements.user_name) form.elements.user_name.value = row.user_name || '';
        if (form.elements.phone) form.elements.phone.value = String(row.phone || '').replace(/\D/g, '').slice(0, 10);
        populateServices(row.service_name || '');

        if (submitBtn) submitBtn.textContent = 'Update & Submit';
        box.classList.add('d-none');
        form.classList.remove('d-none');
        form.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    });

    listEl.querySelectorAll('[data-del]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const { error: delErr } = await sb.from('bookings').delete().eq('id', Number(btn.dataset.del));
        if (delErr) return alert(delErr.message);
        await loadMine();
      });
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const phone = String(fd.get('phone') || '').replace(/\D/g, '');
    if (phone.length !== 10) {
      return alert('Please enter a valid 10-digit mobile number.');
    }

    const opt = serviceSel.selectedOptions[0];
    const payload = {
      vehicle_type: fd.get('vehicle_type'),
      car_name: String(fd.get('car_name') || '').trim(),
      user_name: String(fd.get('user_name') || '').trim(),
      phone,
      service_name: fd.get('service_choice'),
      service_price: Number(opt?.dataset?.price || 0),
      service_price_range: opt?.dataset?.range || '',
      client_token: token
    };

    if (editingId) {
      const { error } = await sb.from('bookings').update(payload).eq('id', editingId);
      if (error) return alert(error.message);
    } else {
      const { error } = await sb.from('bookings').insert(payload);
      if (error) return alert(error.message);
    }

    resetFormMode();
    await loadMine();
  });

  newBookingBtn?.addEventListener('click', () => {
    resetFormMode();
    box?.classList.add('d-none');
    form.classList.remove('d-none');
  });

  await loadMine();
}