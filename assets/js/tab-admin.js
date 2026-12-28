import { sb, ADMIN_EMAIL, DEFAULT_CONTACT, uploadMedia } from './supabase-config.js';

export async function initTab(root) {
  let panel = 'dash';
  let data = {
    slides: [],
    cars: [],
    bookings: [],
    completed: [],
    feedback: [],
    services: [],
    contact: DEFAULT_CONTACT
  };

  const loginBox = root.querySelector('#adminLoginBox');
  const panelBox = root.querySelector('#adminPanel');
  const content = root.querySelector('#adminContent');

  function formatRange(sv) {
    const minP = sv.price_min ?? sv.price ?? 0;
    const maxP = sv.price_max ?? sv.price ?? minP;
    return minP === maxP ? `₹${minP}` : `₹${minP} - ₹${maxP}`;
  }

  function normalizeCat(v) {
    const s = String(v || '').toLowerCase();
    if (s.includes('bike') || s.includes('2')) return 'Bike';
    if (s.includes('car') || s.includes('4')) return 'Car';
    return 'All';
  }

  function formatDateTime(ts) {
    if (!ts) return '—';
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  }

  async function autoCutCarBackground(file) {
    const bitmap = await createImageBitmap(file);
    const maxW = 720;
    const scale = Math.min(1, maxW / bitmap.width);
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bitmap, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    const idx = (x, y) => (y * w + x) * 4;
    const corners = [
      [0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]
    ];
    const bgSamples = corners.map(([x, y]) => {
      const i = idx(x, y);
      return [d[i], d[i + 1], d[i + 2]];
    });

    const colorDist = (r, g, b, [br, bg, bb]) =>
      Math.hypot(r - br, g - bg, b - bb);

    const isBgPixel = (x, y) => {
      const i = idx(x, y);
      const r = d[i], g = d[i + 1], b = d[i + 2];
      return bgSamples.some(sample => colorDist(r, g, b, sample) < 42);
    };

    const visited = new Uint8Array(w * h);
    const queue = [];

    for (let x = 0; x < w; x++) {
      if (isBgPixel(x, 0)) queue.push(x);
      if (isBgPixel(x, h - 1)) queue.push((h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      if (isBgPixel(0, y)) queue.push(y * w);
      if (isBgPixel(w - 1, y)) queue.push(y * w + (w - 1));
    }

    let head = 0;
    while (head < queue.length) {
      const p = queue[head++];
      if (visited[p]) continue;
      visited[p] = 1;

      const x = p % w;
      const y = (p - x) / w;
      const i = p * 4;
      d[i + 3] = 0;

      const neighbors = [
        [x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]
      ];
      for (const [nx, ny] of neighbors) {
        if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
          const np = ny * w + nx;
          if (!visited[np] && isBgPixel(nx, ny)) {
            queue.push(np);
          }
        }
      }
    }

    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x;
        if (visited[p]) continue;
        const nearBg =
          visited[p - 1] || visited[p + 1] || visited[p - w] || visited[p + w];
        if (nearBg) {
          const i = p * 4;
          d[i + 3] = Math.min(d[i + 3], 170);
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);

    let minX = w, minY = h, maxX = 0, maxY = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (d[idx(x, y) + 3] > 20) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    const out = document.createElement('canvas');
    const cw = Math.max(1, maxX - minX + 1);
    const ch = Math.max(1, maxY - minY + 1);
    out.width = cw;
    out.height = ch;
    out.getContext('2d').drawImage(canvas, minX, minY, cw, ch, 0, 0, cw, ch);

    const blob = await new Promise(resolve => out.toBlob(resolve, 'image/png'));
    return new File([blob], 'drive-car-cutout.png', { type: 'image/png' });
  }

  async function refresh() {
    const [s, c, b, comp, fb, sv, ct] = await Promise.all([
      sb.from('hero_slides').select('*').order('sort_order', { ascending: true }),
      sb.from('cars').select('*').order('id', { ascending: false }),
      sb.from('bookings').select('*').order('id', { ascending: false }),
      sb.from('completed_services').select('*').order('id', { ascending: false }),
      sb.from('feedback').select('*').order('id', { ascending: false }),
      sb.from('services_catalog').select('*').order('sort_order', { ascending: true }).order('id', { ascending: true }),
      sb.from('contact_info').select('*').eq('id', 1).maybeSingle()
    ]);

    data = {
      slides: s.data || [],
      cars: c.data || [],
      bookings: b.data || [],
      completed: comp.data || [],
      feedback: fb.data || [],
      services: sv.data || [],
      contact: ct.data || DEFAULT_CONTACT
    };
    await renderPanel();
  }

  async function renderPanel() {
    if (panel === 'dash') {
      const userRows = new Map();
      data.bookings.forEach((b) => {
        const key = `${(b.user_name || '').toLowerCase()}|${b.phone || ''}`;
        const prev = userRows.get(key);
        if (!prev) {
          userRows.set(key, {
            name: b.user_name,
            phone: b.phone,
            count: 1,
            lastVehicle: `${b.vehicle_type || 'Car'} — ${b.car_name}`,
            lastService: b.service_name,
            lastAt: b.created_at
          });
        } else {
          prev.count += 1;
          if (b.created_at && (!prev.lastAt || new Date(b.created_at) > new Date(prev.lastAt))) {
            prev.lastAt = b.created_at;
            prev.lastVehicle = `${b.vehicle_type || 'Car'} — ${b.car_name}`;
            prev.lastService = b.service_name;
          }
        }
      });

      const rowsHtml = [...userRows.values()].map((u, i) => `
        <tr class="admin-row-anim" style="animation-delay:${Math.min(i * 60, 360)}ms">
          <td>${i + 1}</td>
          <td class="fw-semibold text-white">${u.name}</td>
          <td><span class="badge bg-dark border border-secondary text-warning">${u.phone}</span></td>
          <td><span class="badge bg-warning text-dark">${u.count}</span></td>
          <td class="small">${u.lastVehicle}</td>
          <td class="small text-muted">${u.lastService}</td>
          <td class="small text-info">${formatDateTime(u.lastAt)}</td>
        </tr>
      `).join('');

      content.innerHTML = `
        <div class="row g-2 mb-4 text-center text-dark">
          <div class="col-6 col-md-3"><div class="p-2 bg-light rounded"><b>${userRows.size}</b><div class="small">Users</div></div></div>
          <div class="col-6 col-md-3"><div class="p-2 bg-light rounded"><b>${data.bookings.length}</b><div class="small">Requests</div></div></div>
          <div class="col-6 col-md-3"><div class="p-2 bg-light rounded"><b>${data.services.length}</b><div class="small">Services</div></div></div>
          <div class="col-6 col-md-3"><div class="p-2 bg-light rounded"><b>${data.feedback.length}</b><div class="small">Feedback</div></div></div>
        </div>

        <div class="d-flex justify-content-between align-items-center mb-2">
          <h3 class="h6 m-0 text-warning fw-semibold">Users Directory</h3>
          <span class="small text-muted">${userRows.size} total</span>
        </div>

        <div class="table-responsive admin-table-wrap rounded-3 border border-secondary-subtle">
          <table class="table table-dark table-hover align-middle mb-0 admin-users-table">
            <thead>
              <tr>
                <th>#</th>
                <th>User</th>
                <th>Mobile</th>
                <th>Requests</th>
                <th>Latest Vehicle</th>
                <th>Service</th>
                <th>Date &amp; Time</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || '<tr><td colspan="7" class="text-center text-muted py-3">No users yet.</td></tr>'}
            </tbody>
          </table>
        </div>`;
    } else if (panel === 'services') {
      const bikeServices = data.services.filter(sv => normalizeCat(sv.vehicle_type) === 'Bike');
      const carServices = data.services.filter(sv => normalizeCat(sv.vehicle_type) === 'Car');
      const allServices = data.services.filter(sv => normalizeCat(sv.vehicle_type) === 'All');

      const renderRows = (items, emptyMsg) =>
        items.map(sv => `
          <div class="d-flex justify-content-between align-items-center border-bottom py-2 gap-2 flex-wrap">
            <span>
              <span class="badge bg-warning text-dark me-1">${normalizeCat(sv.vehicle_type)}</span>
              <b>${sv.name}</b> — <span class="text-warning fw-semibold">${formatRange(sv)}</span>
            </span>
            <span class="d-flex gap-1">
              <button class="btn btn-sm btn-outline-warning" data-edit-srv="${sv.id}">Edit</button>
              <button class="btn btn-sm btn-outline-danger" data-del-srv="${sv.id}">Delete</button>
            </span>
          </div>
        `).join('') || `<div class="small text-muted py-2">${emptyMsg}</div>`;

      content.innerHTML = `
        <form id="srvForm" class="row g-2 mb-3">
          <div class="col-md-3">
            <input name="name" class="form-control form-control-sm" placeholder="Service name (e.g. Coating)" required>
          </div>
          <div class="col-md-2">
            <input name="price_min" type="number" min="0" class="form-control form-control-sm" placeholder="Min ₹ (100)" required>
          </div>
          <div class="col-md-2">
            <input name="price_max" type="number" min="0" class="form-control form-control-sm" placeholder="Max ₹ (10000)" required>
          </div>
          <div class="col-md-3">
            <select name="vehicle_type" class="form-select form-select-sm">
              <option value="Bike">Bike</option>
              <option value="Car">Car</option>
              <option value="All">All</option>
            </select>
          </div>
          <div class="col-md-2">
            <button class="btn btn-sm btn-warning w-100 fw-semibold">Add</button>
          </div>
        </form>

        <div id="srvEditBox" class="p-3 mb-3 rounded border border-warning d-none" style="background:#0f172a">
          <div class="small text-warning fw-semibold mb-2">Edit Service &amp; Price Range</div>
          <form id="srvEditForm" class="row g-2 align-items-center">
            <input type="hidden" name="id">
            <div class="col-md-3"><input name="name" class="form-control form-control-sm" required></div>
            <div class="col-md-2"><input name="price_min" type="number" min="0" class="form-control form-control-sm" required></div>
            <div class="col-md-2"><input name="price_max" type="number" min="0" class="form-control form-control-sm" required></div>
            <div class="col-md-3">
              <select name="vehicle_type" class="form-select form-select-sm">
                <option value="Bike">Bike</option>
                <option value="Car">Car</option>
                <option value="All">All</option>
              </select>
            </div>
            <div class="col-md-2 d-flex gap-1">
              <button class="btn btn-sm btn-success w-100">Save</button>
              <button type="button" class="btn btn-sm btn-outline-light" id="srvCancelEdit">✕</button>
            </div>
          </form>
        </div>

        <div class="row g-3">
          <div class="col-lg-6">
            <div class="p-3 rounded border border-secondary-subtle h-100" style="background:#0f172a">
              <div class="d-flex justify-content-between align-items-center mb-2">
                <h3 class="h6 m-0 text-warning fw-semibold">Bike Services</h3>
                <span class="badge bg-warning text-dark">${bikeServices.length}</span>
              </div>
              ${renderRows(bikeServices, 'No bike services yet.')}
            </div>
          </div>

          <div class="col-lg-6">
            <div class="p-3 rounded border border-secondary-subtle h-100" style="background:#0f172a">
              <div class="d-flex justify-content-between align-items-center mb-2">
                <h3 class="h6 m-0 text-warning fw-semibold">Car Services</h3>
                <span class="badge bg-warning text-dark">${carServices.length}</span>
              </div>
              ${renderRows(carServices, 'No car services yet.')}
            </div>
          </div>

          <div class="col-12">
            <div class="p-3 rounded border border-secondary-subtle" style="background:#0f172a">
              <div class="d-flex justify-content-between align-items-center mb-2">
                <h3 class="h6 m-0 text-warning fw-semibold">All Vehicles (Bike + Car)</h3>
                <span class="badge bg-secondary">${allServices.length}</span>
              </div>
              ${renderRows(allServices, 'No common services yet.')}
            </div>
          </div>
        </div>`;

      content.querySelector('#srvForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const price_min = Number(fd.get('price_min'));
        const price_max = Number(fd.get('price_max'));
        if (price_max < price_min) return alert('Max price, Min price se kam nahi ho sakti.');

        const { error } = await sb.from('services_catalog').insert({
          name: fd.get('name').trim(),
          price: price_min,
          price_min,
          price_max,
          vehicle_type: normalizeCat(fd.get('vehicle_type')),
          sort_order: data.services.length + 1
        });
        if (error) return alert(error.message);
        await refresh();
      });

      const editBox = content.querySelector('#srvEditBox');
      const editForm = content.querySelector('#srvEditForm');

      content.querySelectorAll('[data-edit-srv]').forEach(btn => {
        btn.addEventListener('click', () => {
          const sv = data.services.find(x => String(x.id) === String(btn.dataset.editSrv));
          if (!sv) return;
          editForm.elements.id.value = sv.id;
          editForm.elements.name.value = sv.name;
          editForm.elements.price_min.value = sv.price_min ?? sv.price ?? 0;
          editForm.elements.price_max.value = sv.price_max ?? sv.price ?? 0;
          editForm.elements.vehicle_type.value = normalizeCat(sv.vehicle_type);
          editBox.classList.remove('d-none');
          editForm.elements.name.focus();
        });
      });

      content.querySelector('#srvCancelEdit').addEventListener('click', () => {
        editBox.classList.add('d-none');
        editForm.reset();
      });

      editForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(editForm);
        const id = Number(fd.get('id'));
        const price_min = Number(fd.get('price_min'));
        const price_max = Number(fd.get('price_max'));
        if (price_max < price_min) return alert('Max price, Min price se kam nahi ho sakti.');

        const { error } = await sb.from('services_catalog').update({
          name: fd.get('name').trim(),
          price: price_min,
          price_min,
          price_max,
          vehicle_type: normalizeCat(fd.get('vehicle_type'))
        }).eq('id', id);

        if (error) return alert(error.message);
        editBox.classList.add('d-none');
        await refresh();
      });

      content.querySelectorAll('[data-del-srv]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const { error } = await sb.from('services_catalog').delete().eq('id', btn.dataset.delSrv);
          if (error) return alert(error.message);
          await refresh();
        });
      });
    } else if (panel === 'carousel') {
      content.innerHTML = `
        <form id="slideForm" class="row g-2 mb-3">
          <div class="col-md-3"><input name="title" class="form-control form-control-sm" placeholder="Title" required></div>
          <div class="col-md-3"><input name="subtitle" class="form-control form-control-sm" placeholder="Subtitle"></div>
          <div class="col-md-4"><input type="file" name="file" accept="image/*" class="form-control form-control-sm" required></div>
          <div class="col-md-2"><button class="btn btn-sm btn-warning w-100 fw-semibold">Add</button></div>
        </form>
        ${data.slides.map((s, i) => `
          <div class="d-flex justify-content-between align-items-center border-bottom py-2">
            <span><b>${i + 1}. ${s.title}</b> — ${s.subtitle || ''}</span>
            <button class="btn btn-sm btn-outline-danger" data-del-s="${s.id}">Delete</button>
          </div>`).join('')}`;
      content.querySelector('#slideForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const fd = new FormData(e.target);
          const image_url = await uploadMedia(fd.get('file'), 'hero', { maxWidth: 1440, quality: 0.72 });
          const { error } = await sb.from('hero_slides').insert({
            title: fd.get('title'),
            subtitle: fd.get('subtitle') || '',
            image_url,
            sort_order: data.slides.length + 1
          });
          if (error) throw error;
          await refresh();
        } catch (err) { alert(err.message); }
      });
      content.querySelectorAll('[data-del-s]').forEach(btn => btn.addEventListener('click', async () => {
        await sb.from('hero_slides').delete().eq('id', btn.dataset.delS);
        await refresh();
      }));
    } else if (panel === 'cars') {
      content.innerHTML = `
        <form id="carForm" class="row g-2 mb-3">
          <div class="col-md-2">
            <select name="vehicle_type" class="form-select form-select-sm">
              <option value="4 Wheeler">4 Wheeler</option>
              <option value="2 Wheeler">2 Wheeler</option>
            </select>
          </div>
          <div class="col-md-2"><input name="car" class="form-control form-control-sm" placeholder="Vehicle" required></div>
          <div class="col-md-2"><input name="service" class="form-control form-control-sm" placeholder="Service" required></div>
          <div class="col-md-2"><input type="file" name="before" accept="image/*" class="form-control form-control-sm" required></div>
          <div class="col-md-2"><input type="file" name="after" accept="image/*" class="form-control form-control-sm" required></div>
          <div class="col-md-2"><button class="btn btn-sm btn-warning w-100 fw-semibold">Add</button></div>
        </form>
        ${data.cars.map(c => `
          <div class="d-flex justify-content-between align-items-center border-bottom py-2">
            <span><span class="badge bg-warning text-dark me-1">${c.vehicle_type || '4 Wheeler'}</span><b>${c.car}</b> — ${c.service}</span>
            <button class="btn btn-sm btn-outline-danger" data-del-c="${c.id}">Delete</button>
          </div>`).join('')}`;
      content.querySelector('#carForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const fd = new FormData(e.target);
          const before_url = await uploadMedia(fd.get('before'), 'before', { maxWidth: 1080, quality: 0.72 });
          const after_url = await uploadMedia(fd.get('after'), 'after', { maxWidth: 1080, quality: 0.72 });
          const { error } = await sb.from('cars').insert({
            vehicle_type: fd.get('vehicle_type') || '4 Wheeler',
            car: fd.get('car'),
            service: fd.get('service'),
            before_url,
            after_url,
            split: 50
          });
          if (error) throw error;
          await refresh();
        } catch (err) { alert(err.message); }
      });
      content.querySelectorAll('[data-del-c]').forEach(btn => btn.addEventListener('click', async () => {
        await sb.from('cars').delete().eq('id', btn.dataset.delC);
        await refresh();
      }));
    } else if (panel === 'bookings') {
      content.innerHTML = data.bookings.map(b => `
        <div class="d-flex justify-content-between align-items-center border-bottom py-2 flex-wrap gap-2">
          <div>
            <div>
              <span class="badge bg-warning text-dark">${b.vehicle_type || 'Car'}</span>
              <b>${b.user_name}</b> (${b.phone}) • ${b.car_name} — ${b.service_name}
              <b>(${b.service_price_range || ('₹' + (b.service_price ?? 0))})</b>
            </div>
            <div class="small text-info mt-1">
              Requested on: <b>${formatDateTime(b.created_at)}</b>
            </div>
          </div>
          <span class="d-flex gap-1">
            <button class="btn btn-sm btn-success" data-done="${b.id}">Complete</button>
            <button class="btn btn-sm btn-outline-danger" data-del-b="${b.id}">Delete</button>
          </span>
        </div>`).join('') || 'No requests';
      content.querySelectorAll('[data-done]').forEach(btn => btn.addEventListener('click', async () => {
        const b = data.bookings.find(x => x.id === Number(btn.dataset.done));
        if (!b) return;
        await sb.from('completed_services').insert({
          user_name: b.user_name,
          vehicle_type: b.vehicle_type || 'Car',
          car_name: b.car_name,
          service_name: b.service_name,
          stars: 5
        });
        await sb.from('bookings').delete().eq('id', b.id);
        await refresh();
      }));
      content.querySelectorAll('[data-del-b]').forEach(btn => btn.addEventListener('click', async () => {
        await sb.from('bookings').delete().eq('id', btn.dataset.delB);
        await refresh();
      }));
    } else if (panel === 'completed') {
      content.innerHTML = data.completed.map(c => `
        <div class="d-flex justify-content-between border-bottom py-2">
          <span>[${c.vehicle_type || 'Car'}] ${c.user_name} • ${c.car_name} • ${c.service_name} (${c.stars}★)</span>
          <button class="btn btn-sm btn-outline-danger" data-del-comp="${c.id}">Delete</button>
        </div>`).join('') || 'None';
      content.querySelectorAll('[data-del-comp]').forEach(btn => btn.addEventListener('click', async () => {
        await sb.from('completed_services').delete().eq('id', btn.dataset.delComp);
        await refresh();
      }));
    } else if (panel === 'contact') {
      const c = data.contact;
      content.innerHTML = `
        <form id="ctForm" class="row g-2">
          <div class="col-md-6"><input name="name" class="form-control" value="${c.name}" required></div>
          <div class="col-md-6"><input name="phone" class="form-control" value="${c.phone}" required></div>
          <div class="col-md-6"><input name="email" class="form-control" value="${c.email}" required></div>
          <div class="col-md-6"><input name="address" class="form-control" value="${c.address}" required></div>
          <div class="col-12"><textarea name="info" class="form-control" rows="2">${c.info}</textarea></div>
          <div class="col-12"><button class="btn btn-sm btn-warning fw-semibold">Save</button></div>
        </form>`;
      content.querySelector('#ctForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const { error } = await sb.from('contact_info').upsert({ id: 1, ...Object.fromEntries(new FormData(e.target)) });
        if (error) return alert(error.message);
        await refresh();
        alert('Contact updated!');
      });
    } else if (panel === 'feedback') {
      content.innerHTML = `<p class="small text-muted">Feedback is Delete-only.</p>` + data.feedback.map(f => `
        <div class="d-flex justify-content-between border-bottom py-2">
          <span><b>${f.user_name}</b> (${f.rating}★): ${f.comment}</span>
          <button class="btn btn-sm btn-danger" data-del-f="${f.id}">Delete</button>
        </div>`).join('');
      content.querySelectorAll('[data-del-f]').forEach(btn => btn.addEventListener('click', async () => {
        await sb.from('feedback').delete().eq('id', btn.dataset.delF);
        await refresh();
      }));
    } else if (panel === 'drive-car') {
      const { data: cfg } = await sb.from('app_settings').select('*').eq('id', 1).maybeSingle();
      const currentUrl = cfg?.loader_car_url || localStorage.getItem('mcs_loader_car') || '';

      content.innerHTML = `
        <h3 class="h6 text-warning fw-semibold mb-1">Drive Car (User Screen Loader)</h3>
        <p class="small text-muted mb-3">
          Yahan apni car ka photo upload karein. Outer background auto-cut hokar clean road pe drive karegi.
        </p>

        <form id="driveCarForm" class="row g-2 mb-3">
          <div class="col-md-8">
            <input type="file" name="car_photo" accept="image/*" class="form-control form-control-sm" required>
          </div>
          <div class="col-md-4">
            <button class="btn btn-sm btn-warning w-100 fw-semibold">Auto-Cut &amp; Set Car</button>
          </div>
        </form>

        <div class="p-3 rounded border border-secondary text-center" style="background:#0f172a">
          <div class="small text-muted mb-2">Current Uploaded Drive Car</div>
          ${currentUrl
            ? `<img src="${currentUrl}" alt="Drive Car" style="max-height:120px;object-fit:contain">`
            : '<div class="small text-muted">No car photo uploaded yet.</div>'}
        </div>

        ${currentUrl ? '<button type="button" class="btn btn-sm btn-outline-danger mt-2" id="removeDriveCarBtn">Remove Photo</button>' : ''}`;

      content.querySelector('#driveCarForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const fd = new FormData(e.target);
          const rawFile = fd.get('car_photo');
          let fileToUpload = rawFile;
          try {
            fileToUpload = await autoCutCarBackground(rawFile);
          } catch {}

          const loader_car_url = await uploadMedia(fileToUpload, 'loader', { maxWidth: 720, quality: 0.9 });
          const { error } = await sb.from('app_settings').upsert({ id: 1, loader_car_url });
          if (error) throw error;
          localStorage.setItem('mcs_loader_car', loader_car_url);
          window.dispatchEvent(new CustomEvent('mcs-loader-updated', { detail: loader_car_url }));
          alert('Background cut & drive car updated!');
          await renderPanel();
        } catch (err) {
          alert(err.message);
        }
      });

      content.querySelector('#removeDriveCarBtn')?.addEventListener('click', async () => {
        try {
          const { error } = await sb.from('app_settings').upsert({ id: 1, loader_car_url: null });
          if (error) throw error;
          localStorage.removeItem('mcs_loader_car');
          window.dispatchEvent(new CustomEvent('mcs-loader-updated', { detail: '' }));
          alert('Drive car photo removed.');
          await renderPanel();
        } catch (err) {
          alert(err.message);
        }
      });
    }
  }

  root.querySelector('#adminLoginForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const { error } = await sb.auth.signInWithPassword({
      email: root.querySelector('#adminEmail').value,
      password: root.querySelector('#adminPassword').value
    });
    if (error) return alert(error.message);
    await checkAuth();
  });

  root.querySelector('#logoutBtn')?.addEventListener('click', async () => {
    await sb.auth.signOut();
    await checkAuth();
  });

  root.querySelector('#exportCsvBtn')?.addEventListener('click', () => {
    const csv = [
      'DateTime,Type,User,Phone,Model,Service,PriceRange',
      ...data.bookings.map(b => `"${formatDateTime(b.created_at)}",${b.vehicle_type || 'Car'},${b.user_name},${b.phone},${b.car_name},${b.service_name},"${b.service_price_range || ('₹' + (b.service_price ?? 0))}"`)
    ].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'bookings.csv';
    a.click();
  });

  root.querySelectorAll('#adminTabs .nav-link').forEach(btn => {
    btn.addEventListener('click', async () => {
      root.querySelectorAll('#adminTabs .nav-link').forEach(x => x.classList.remove('active'));
      btn.classList.add('active');
      panel = btn.dataset.panel;
      await renderPanel();
    });
  });

  async function checkAuth() {
    const { data: sessionData } = await sb.auth.getSession();
    const ok = sessionData.session?.user?.email === ADMIN_EMAIL;
    loginBox?.classList.toggle('d-none', ok);
    panelBox?.classList.toggle('d-none', !ok);
    if (ok) await refresh();
  }

  await checkAuth();
}