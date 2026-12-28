import { sb } from './supabase-config.js';

export async function initTab(root) {
  const [compRes, fbRes] = await Promise.all([
    sb.from('completed_services').select('*').order('id', { ascending: false }),
    sb.from('feedback').select('*').order('id', { ascending: false })
  ]);

  root.querySelector('#completedList').innerHTML = (compRes.data || []).map(c => `
    <div class="col-md-4"><div class="pista-card p-3 h-100">
      <b>${c.user_name}</b> <span class="badge bg-success-subtle text-success-emphasis">${c.vehicle_type || 'Car'}</span>
      <div class="small text-muted">${c.car_name} — ${c.service_name}</div>
      <div class="star-gold mt-1">${'★'.repeat(c.stars)}</div>
    </div></div>
  `).join('') || '<div class="col-12 text-muted">No completed services yet.</div>';

  root.querySelector('#aboutFeedbackList').innerHTML = (fbRes.data || []).map(f => `
    <div class="col-md-6"><div class="pista-card p-3 h-100">
      <div class="d-flex justify-content-between"><b>${f.user_name}</b><span class="star-gold">${'★'.repeat(f.rating)}</span></div>
      <p class="mb-0 small mt-1">${f.comment}</p>
    </div></div>
  `).join('') || '<div class="col-12 text-muted">No feedback yet.</div>';
}