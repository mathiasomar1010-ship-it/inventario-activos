'use strict';
// Utilidades compartidas por el panel y las fichas públicas.

const CONFIG_OK = !!(window.CONFIG &&
  /^https:\/\/.+\.supabase\.(co|in)/.test(CONFIG.SUPABASE_URL) &&
  CONFIG.SUPABASE_ANON_KEY && !CONFIG.SUPABASE_ANON_KEY.startsWith('TU-'));

const sb = CONFIG_OK
  ? window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY)
  : null;

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function fmtMoney(v) {
  if (v === null || v === undefined || v === '') return '—';
  try {
    return new Intl.NumberFormat('es-EC', { style: 'currency', currency: CONFIG.MONEDA || 'USD' }).format(Number(v));
  } catch { return String(v); }
}

function fmtDate(d) {
  if (!d) return '—';
  const [y, m, day] = String(d).split('-');
  const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  return `${Number(day)} de ${meses[Number(m) - 1]} de ${y}`;
}

function siteBase() {
  return ((CONFIG && CONFIG.SITE_URL) || location.origin).replace(/\/+$/, '');
}

function fichaUrl(codigo) {
  return `${siteBase()}/activos/${encodeURIComponent(codigo)}`;
}

function configError(root) {
  root.innerHTML = `<div class="state-box"><h2>Falta configurar Supabase</h2>
    <p>Edita <code>js/config.js</code> con la URL y la clave anon de tu proyecto Supabase y vuelve a publicar.</p></div>`;
}
