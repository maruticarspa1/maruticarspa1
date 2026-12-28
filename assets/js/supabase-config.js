import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

export const SUPABASE_URL = 'https://abyzahillnrscstcxuvm.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_aygnTaTTx1p48TChJXE-lA_oGZlUkHf';
export const STORAGE_BUCKET = 'car-spa-media';
export const ADMIN_EMAIL = 'maruticarspa@gmail.com';

export const DEFAULT_CONTACT = {
  name: 'Ketan Raval',
  phone: '87807 52084',
  email: 'maruticarspa@gmail.com',
  address: 'Vadodara, Gujarat',
  info: 'Car & 2-Wheeler Washing, Detailing - 3M Polishing & Coating, Engine Coating'
};

export const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

export function getClientToken() {
  const key = 'mcs_client_token';
  let t = localStorage.getItem(key);
  if (!t) {
    t = crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(key, t);
  }
  return t;
}

export async function compressImage(file, { maxWidth = 1280, quality = 0.72 } = {}) {
  if (!file.type.startsWith('image/')) {
    return { blob: file, ext: (file.name.split('.').pop() || 'jpg').toLowerCase(), contentType: file.type };
  }

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / bitmap.width);
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();

  const outType = 'image/webp';
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, outType, quality));

  if (!blob || blob.size >= file.size) {
    return {
      blob: file,
      ext: (file.name.split('.').pop() || 'jpg').toLowerCase(),
      contentType: file.type
    };
  }

  return { blob, ext: 'webp', contentType: outType };
}

export async function uploadMedia(file, tag, opts = {}) {
  const { blob, ext, contentType } = await compressImage(file, opts);
  const base = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '-');
  const path = `cars/${Date.now()}-${tag}-${base}.${ext}`;

  const { error } = await sb.storage.from(STORAGE_BUCKET).upload(path, blob, {
    contentType,
    upsert: false
  });
  if (error) throw new Error(`Storage upload failed: ${error.message}`);
  return sb.storage.from(STORAGE_BUCKET).getPublicUrl(path).data.publicUrl;
}