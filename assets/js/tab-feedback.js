import { sb } from './supabase-config.js';

const LABELS = {
  1: '1 / 5 — Poor',
  2: '2 / 5 — Fair',
  3: '3 / 5 — Good',
  4: '4 / 5 — Very Good',
  5: '5 / 5 — Excellent'
};

export async function initTab(root) {
  const form = root.querySelector('#feedbackForm');
  const ratingInput = root.querySelector('#ratingValue');
  const ratingLabel = root.querySelector('#ratingLabel');
  const stars = [...root.querySelectorAll('#starPicker .star-btn')];

  const setRating = (val) => {
    const n = Math.min(5, Math.max(1, Number(val) || 5));
    ratingInput.value = String(n);
    ratingLabel.textContent = LABELS[n] || `${n} / 5`;
    stars.forEach(btn => {
      btn.classList.toggle('active', Number(btn.dataset.star) <= n);
    });
  };

  stars.forEach(btn => {
    btn.addEventListener('click', () => setRating(btn.dataset.star));
    btn.addEventListener('mouseenter', () => {
      const hoverVal = Number(btn.dataset.star);
      stars.forEach(s => s.classList.toggle('active', Number(s.dataset.star) <= hoverVal));
    });
  });

  root.querySelector('#starPicker')?.addEventListener('mouseleave', () => {
    setRating(ratingInput.value);
  });

  setRating(5);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const raw = Object.fromEntries(new FormData(form));
    const { error } = await sb.from('feedback').insert({
      user_name: raw.user_name,
      comment: raw.comment,
      rating: Number(raw.rating || 5)
    });
    if (error) return alert(error.message);
    form.reset();
    setRating(5);
    window.location.hash = '#about';
  });
}