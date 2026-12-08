'use strict';
(async function () {
  const root = document.getElementById('root');
  if (!CONFIG_OK) return configError(root);
  document.getElementById('inst').textContent = CONFIG.INSTITUCION || 'Inventario de activos fijos';

  // El código viene en la ruta: /activos/AF-001  (o ?c=AF-001 como respaldo)
  let code = decodeURIComponent(location.pathname.split('/').filter(Boolean).pop() || '');
  if (!code || /^ficha(\.html)?$/.test(code)) code = new URLSearchParams(location.search).get('c') || '';

  function notFound(msg) {
    root.innerHTML = `<div class="state-box"><h2>Activo no encontrado</h2>
      <p>${esc(msg || 'No existe un activo con el código')} <b>${esc(code)}</b>.</p></div>`;
  }
  if (!code) return notFound('Código no indicado.');

  async function find(c) {
    const { data, error } = await sb.from('activos').select('*').eq('codigo', c).maybeSingle();
    if (error) throw error;
    return data;
  }

  let a;
  try {
    a = await find(code);
    if (!a && code !== code.toUpperCase()) a = await find(code.toUpperCase());
  } catch (e) {
    root.innerHTML = `<div class="state-box"><h2>No se pudo cargar</h2><p>Revisa tu conexión e inténtalo de nuevo.</p></div>`;
    return;
  }
  if (!a) return notFound();

  document.title = `${a.codigo} · ${a.nombre}`;
  const estCls = { 'Bueno': 'ok', 'Regular': 'warn', 'Malo': 'bad', 'En mantenimiento': 'info' }[a.estado] || '';
  const item = (k, v, full) => `<div class="item${full ? ' full' : ''}"><div class="k">${k}</div><div class="v">${esc(v) || '—'}</div></div>`;
  const marcaModelo = [a.marca, a.modelo].filter(Boolean).join(' · ');

  root.innerHTML = `
  <div class="ficha"><div class="ficha-card">
    ${a.foto_url
      ? `<div class="ficha-photo" id="ph"><img src="${esc(a.foto_url)}" alt="Fotografía de ${esc(a.nombre)}"></div>`
      : `<div class="ficha-photo nophoto">Sin fotografía</div>`}
    <div class="ficha-body">
      <div class="ficha-top">
        <div class="codigo">Código ${esc(a.codigo)}</div>
        <span class="badge ${estCls}">${esc(a.estado)}</span>
      </div>
      <h1>${esc(a.nombre)}</h1>
      <div class="details">
        ${item('Categoría', a.categoria)}
        ${item('Marca y modelo', marcaModelo)}
        ${item('Número de serie', a.numero_serie)}
        ${item('Estado actual', a.estado)}
        ${item('Ubicación', a.ubicacion)}
        ${item('Responsable', a.responsable)}
        ${item('Fecha de adquisición', fmtDate(a.fecha_adquisicion))}
        ${item('Valor de adquisición', fmtMoney(a.valor_adquisicion))}
        ${item('Descripción', a.descripcion, true)}
      </div>
      <p class="no-print" style="margin:18px 0 0"><button class="btn" onclick="window.print()">Imprimir ficha</button></p>
    </div>
  </div></div>`;

  const ph = document.getElementById('ph');
  if (ph) ph.addEventListener('click', () => {
    const lb = document.createElement('div');
    lb.className = 'lightbox';
    lb.innerHTML = `<img src="${esc(a.foto_url)}" alt="">`;
    lb.addEventListener('click', () => lb.remove());
    document.body.appendChild(lb);
  });
})();
