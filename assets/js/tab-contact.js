import { sb, DEFAULT_CONTACT } from './supabase-config.js';

export async function initTab(root) {
  const card = root.querySelector('#contactCard');
  if (!card) return;

  const render = (c, note = '') => {
    const phoneRaw = String(c.phone || DEFAULT_CONTACT.phone).replace(/\D/g, '');
    const email = c.email || DEFAULT_CONTACT.email;
    const owner = c.name || DEFAULT_CONTACT.name;
    const address = c.address || DEFAULT_CONTACT.address;
    const info = c.info || DEFAULT_CONTACT.info;

    card.innerHTML = `
      <div class="contact-hero p-4 rounded-top-4 text-white">
        <div class="small text-uppercase opacity-75 fw-semibold mb-1">Maruti Car Spa</div>
        <h3 class="h5 fw-bold mb-1">${owner}</h3>
        <p class="small mb-0 opacity-90">${info}</p>
      </div>

      <div class="p-4">
        <div class="row g-3 mb-3">
          <div class="col-sm-6">
            <div class="contact-item p-3 rounded-3 h-100">
              <div class="small text-muted">Mobile</div>
              <div class="fw-semibold fs-6">${c.phone || DEFAULT_CONTACT.phone}</div>
            </div>
          </div>
          <div class="col-sm-6">
            <div class="contact-item p-3 rounded-3 h-100">
              <div class="small text-muted">Email</div>
              <div class="fw-semibold text-break">${email}</div>
            </div>
          </div>
          <div class="col-12">
            <div class="contact-item p-3 rounded-3">
              <div class="small text-muted">Address</div>
              <div class="fw-semibold">${address}</div>
            </div>
          </div>
        </div>

        <div class="d-flex flex-wrap gap-2 justify-content-center">
          <a href="tel:${phoneRaw}" class="btn btn-pista px-4">Call Now</a>
          <a href="https://wa.me/91${phoneRaw}" target="_blank" rel="noopener" class="btn btn-outline-success px-4">WhatsApp</a>
          <a href="mailto:${email}" class="btn btn-outline-secondary px-4">Email Us</a>
        </div>

        ${note ? `<div class="small text-muted text-center mt-3">${note}</div>` : ''}
      </div>
    `;
    card.classList.add('p-0', 'overflow-hidden');
  };

  try {
    const { data, error } = await sb
      .from('contact_info')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    if (error) {
      render(DEFAULT_CONTACT, `Showing saved default info (${error.message})`);
      return;
    }

    render(data || DEFAULT_CONTACT);
  } catch (err) {
    render(DEFAULT_CONTACT, `Showing saved default info (${err?.message || 'error'})`);
  }
}