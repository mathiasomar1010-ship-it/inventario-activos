'use strict';
const CATEGORIAS = ['Muebles', 'Equipos de computación', 'Maquinaria', 'Vehículos', 'Equipos de oficina', 'Equipos electrónicos', 'Herramientas', 'Otros'];
const ESTADOS = ['Bueno', 'Regular', 'Malo', 'En mantenimiento'];
const ESTADO_CLS = { 'Bueno': 'ok', 'Regular': 'warn', 'Malo': 'bad', 'En mantenimiento': 'info' };
const BUCKET = 'fotos';

let activos = [];
const filters = { q: '', cat: '', ubic: '', estado: '' };
const qrCache = new Map();

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const badge = e => `<span class="badge ${ESTADO_CLS[e] || ''}">${esc(e)}</span>`;
const uniq = arr => [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
const safeName = s => String(s).replace(/[^A-Za-z0-9_-]/g, '_');
const setTitle = t => { $('#viewTitle').textContent = t; document.title = t + ' · Inventario'; };

function toast(msg, type = 'ok') {
  const t = $('#toast');
  t.textContent = msg; t.className = 'toast show ' + type;
  clearTimeout(toast._t); toast._t = setTimeout(() => t.className = 'toast', 4000);
}

/* ------------------------------ Autenticación ------------------------------ */
function showLogin(msg) {
  $('#app').classList.add('hidden'); $('#login').classList.remove('hidden');
  const e = $('#loginErr'); e.textContent = msg || ''; e.classList.toggle('hidden', !msg);
}

async function enter(session) {
  const { data } = await sb.from('admins').select('user_id').eq('user_id', session.user.id).maybeSingle();
  if (!data) { await sb.auth.signOut(); return showLogin('Tu usuario no tiene permisos de administrador.'); }
  $('#login').classList.add('hidden'); $('#app').classList.remove('hidden');
  $('#userEmail').textContent = session.user.email;
  $('#instName').textContent = CONFIG.INSTITUCION || '';
  await loadActivos();
  route();
}

async function boot() {
  if (!CONFIG_OK) { $('#login').classList.remove('hidden'); return configError($('#login')); }
  $('#loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.submitter; btn.disabled = true;
    const { data, error } = await sb.auth.signInWithPassword({ email: $('#email').value.trim(), password: $('#pass').value });
    btn.disabled = false;
    if (error) return showLogin('Correo o contraseña incorrectos.');
    enter(data.session);
  });
  $('#logout').addEventListener('click', () => sb.auth.signOut());
  sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT' && !$('#app').classList.contains('hidden')) showLogin(); });
  $('#menuBtn').addEventListener('click', () => toggleSidebar(true));
  $('#scrim').addEventListener('click', () => toggleSidebar(false));
  window.addEventListener('hashchange', route);
  const { data: { session } } = await sb.auth.getSession();
  session ? enter(session) : showLogin();
}
function toggleSidebar(open) { $('#sidebar').classList.toggle('open', open); $('#scrim').classList.toggle('open', open); }

/* --------------------------------- Datos ---------------------------------- */
async function loadActivos() {
  let all = [], from = 0; const step = 1000;
  for (;;) {
    const { data, error } = await sb.from('activos').select('*').order('codigo').range(from, from + step - 1);
    if (error) { toast('Error al cargar: ' + error.message, 'bad'); break; }
    all = all.concat(data);
    if (data.length < step) break;
    from += step;
  }
  activos = all;
}

function filtered() {
  const q = filters.q.trim().toLowerCase();
  return activos.filter(a =>
    (!q || a.codigo.toLowerCase().includes(q) || a.nombre.toLowerCase().includes(q)) &&
    (!filters.cat || a.categoria === filters.cat) &&
    (!filters.ubic || a.ubicacion === filters.ubic) &&
    (!filters.estado || a.estado === filters.estado));
}

/* --------------------------------- Router --------------------------------- */
function route() {
  const [name, arg] = (location.hash.replace(/^#\/?/, '') || 'dashboard').split('/');
  $$('.nav a').forEach(a => a.classList.toggle('active', a.dataset.r === name || (name === 'editar' && a.dataset.r === 'activos')));
  toggleSidebar(false);
  const views = { dashboard: vDash, activos: vList, nuevo: () => vForm(), editar: () => vForm(arg), qr: vQR };
  (views[name] || vDash)();
  window.scrollTo(0, 0);
}

/* -------------------------------- Dashboard ------------------------------- */
function vDash() {
  setTitle('Panel principal');
  const valor = activos.reduce((s, a) => s + Number(a.valor_adquisicion || 0), 0);
  const cats = {};
  activos.forEach(a => { const c = a.categoria || 'Sin categoría'; cats[c] = (cats[c] || 0) + 1; });
  const rows = Object.entries(cats).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...rows.map(r => r[1]));
  const rec = [...activos].sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '')).slice(0, 6);
  $('#view').innerHTML = `
  <div class="cards">
    <div class="stat"><div class="n">${activos.length}</div><div class="l">Activos registrados</div></div>
    <div class="stat"><div class="n">${esc(fmtMoney(valor))}</div><div class="l">Valor total de adquisición</div></div>
    ${ESTADOS.map(e => `<div class="stat"><div class="n">${activos.filter(a => a.estado === e).length}</div><div class="l">${badge(e)}</div></div>`).join('')}
  </div>
  <div class="two">
    <div class="panel"><h2>Activos por categoría</h2>
      ${rows.length ? rows.map(([c, n]) => `<div class="bar-row"><span>${esc(c)}</span><div class="bar"><i style="width:${n / max * 100}%"></i></div><b>${n}</b></div>`).join('') : '<p class="hint">Aún no hay activos.</p>'}
    </div>
    <div class="panel"><h2>Últimos registrados</h2>
      ${rec.length ? rec.map(a => `<a class="recent" href="#/editar/${a.id}">${thumb(a)}<div><b>${esc(a.codigo)}</b> · ${esc(a.nombre)}<div class="hint">${esc(a.ubicacion || '')}</div></div></a>`).join('') : '<p class="hint">Aún no hay activos.</p>'}
    </div>
  </div>`;
}
const thumb = a => a.foto_url ? `<img class="thumb" loading="lazy" src="${esc(a.foto_url)}" alt="">` : `<span class="thumb empty">▣</span>`;

/* --------------------------------- Listado -------------------------------- */
const opts = (list, sel, ph) => `<option value="">${ph}</option>` + list.map(v => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(v)}</option>`).join('');

function vList() {
  setTitle('Inventario');
  $('#view').innerHTML = `
  <div class="actions-bar">
    <a class="btn primary" href="#/nuevo">＋ Nuevo activo</a>
    <button class="btn" id="bExcel">⇩ Exportar a Excel</button>
    <label class="btn" style="margin:0">⇧ Importar Excel<input type="file" id="fImport" accept=".xlsx,.xls,.csv" hidden></label>
    <label class="btn" style="margin:0">▣ Fotos en lote<input type="file" id="fPhotos" accept="image/*" multiple hidden></label>
  </div>
  <div class="toolbar">
    <input id="fq" placeholder="Buscar por código o nombre…" value="${esc(filters.q)}">
    <select id="fcat">${opts(uniq([...CATEGORIAS, ...activos.map(a => a.categoria)]), filters.cat, 'Todas las categorías')}</select>
    <select id="fubic">${opts(uniq(activos.map(a => a.ubicacion)), filters.ubic, 'Todas las ubicaciones')}</select>
    <select id="fest">${opts(ESTADOS, filters.estado, 'Todos los estados')}</select>
  </div>
  <div class="table-wrap"><table>
    <thead><tr><th></th><th>Código</th><th>Nombre</th><th>Categoría</th><th>Ubicación</th><th>Responsable</th><th>Estado</th><th>Valor</th><th>Acciones</th></tr></thead>
    <tbody id="rows"></tbody></table></div>
  <p class="hint" id="count"></p>`;
  const upd = () => { filters.q = $('#fq').value; filters.cat = $('#fcat').value; filters.ubic = $('#fubic').value; filters.estado = $('#fest').value; renderRows(); };
  ['fq', 'fcat', 'fubic', 'fest'].forEach(id => $('#' + id).addEventListener('input', upd));
  $('#bExcel').addEventListener('click', exportExcel);
  $('#fImport').addEventListener('change', e => importExcel(e.target.files[0]));
  $('#fPhotos').addEventListener('change', e => bulkPhotos([...e.target.files]));
  renderRows();
}

function renderRows() {
  const list = filtered();
  $('#rows').innerHTML = list.length ? list.map(a => `<tr>
    <td>${thumb(a)}</td><td><b>${esc(a.codigo)}</b></td><td>${esc(a.nombre)}</td><td>${esc(a.categoria || '—')}</td>
    <td>${esc(a.ubicacion || '—')}</td><td>${esc(a.responsable || '—')}</td><td>${badge(a.estado)}</td><td>${esc(fmtMoney(a.valor_adquisicion))}</td>
    <td><div class="row-actions">
      <a class="btn sm" href="${esc(fichaUrl(a.codigo))}" target="_blank" rel="noopener">Ficha</a>
      <a class="btn sm" href="#/qr/${a.id}" data-act="qr1" data-id="${a.id}">QR</a>
      <a class="btn sm" href="#/editar/${a.id}">Editar</a>
      <button class="btn sm danger" data-act="del" data-id="${a.id}">Eliminar</button>
    </div></td></tr>`).join('')
    : `<tr><td colspan="9" class="empty-msg">No hay activos que coincidan.</td></tr>`;
  $('#count').textContent = `${list.length} de ${activos.length} activos`;
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = activos.find(x => x.id === b.dataset.id);
  if (b.dataset.act === 'del') delActivo(a);
  if (b.dataset.act === 'qr1') { e.preventDefault(); filters.q = a.codigo; location.hash = '#/qr'; }
  if (b.dataset.act === 'png') dlQR(a, false);
  if (b.dataset.act === 'pngl') dlQR(a, true);
  if (b.dataset.act === 'print1') printQRs([a]);
});

async function delActivo(a) {
  if (!confirm(`¿Eliminar el activo ${a.codigo} - ${a.nombre}?\nSu enlace y su QR dejarán de funcionar.`)) return;
  const { error } = await sb.from('activos').delete().eq('id', a.id);
  if (error) return toast(error.message, 'bad');
  if (a.foto_path) await sb.storage.from(BUCKET).remove([a.foto_path]);
  activos = activos.filter(x => x.id !== a.id);
  toast('Activo eliminado'); route();
}

/* ------------------------------ Excel (export) ----------------------------- */
const COLS = [
  ['codigo', 'Código'], ['nombre', 'Nombre'], ['categoria', 'Categoría'], ['marca', 'Marca'], ['modelo', 'Modelo'],
  ['numero_serie', 'Número de serie'], ['descripcion', 'Descripción'], ['ubicacion', 'Ubicación'], ['responsable', 'Responsable'],
  ['fecha_adquisicion', 'Fecha de adquisición'], ['valor_adquisicion', 'Valor de adquisición'], ['estado', 'Estado']
];
function exportExcel() {
  const list = filtered();
  if (!list.length) return toast('No hay activos para exportar', 'bad');
  const rows = list.map(a => {
    const r = {}; COLS.forEach(([k, h]) => r[h] = a[k] ?? '');
    r['Enlace de la ficha'] = fichaUrl(a.codigo); return r;
  });
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [10, 30, 22, 14, 14, 18, 40, 24, 22, 16, 14, 16, 45].map(w => ({ wch: w }));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Inventario');
  XLSX.writeFile(wb, `Inventario_activos_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

/* ------------------------------ Excel (import) ----------------------------- */
async function importExcel(file) {
  if (!file) return;
  try {
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
    const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
    const map = {}; COLS.forEach(([k, h]) => map[norm(h)] = k);
    const out = [], bad = [];
    rows.forEach((r, i) => {
      const o = {};
      Object.keys(r).forEach(h => { const k = map[norm(h)]; if (k) o[k] = r[h]; });
      o.codigo = String(o.codigo || '').trim().toUpperCase();
      o.nombre = String(o.nombre || '').trim();
      if (!/^[A-Za-z0-9_-]+$/.test(o.codigo) || !o.nombre) return bad.push(i + 2);
      if (o.fecha_adquisicion instanceof Date) o.fecha_adquisicion = o.fecha_adquisicion.toISOString().slice(0, 10);
      o.fecha_adquisicion = String(o.fecha_adquisicion || '').trim() || null;
      o.valor_adquisicion = o.valor_adquisicion === '' ? null : Number(String(o.valor_adquisicion).replace(',', '.'));
      if (Number.isNaN(o.valor_adquisicion)) o.valor_adquisicion = null;
      const est = ESTADOS.find(e => norm(e) === norm(o.estado || ''));
      o.estado = est || 'Bueno';
      ['categoria', 'marca', 'modelo', 'numero_serie', 'descripcion', 'ubicacion', 'responsable'].forEach(k => o[k] = String(o[k] ?? '').trim() || null);
      out.push(o);
    });
    if (!out.length) return toast('No se encontraron filas válidas (se requieren Código y Nombre)', 'bad');
    if (!confirm(`Se importarán ${out.length} activos (los códigos existentes se actualizarán).${bad.length ? `\nFilas omitidas por datos inválidos: ${bad.join(', ')}` : ''}\n¿Continuar?`)) return;
    for (let i = 0; i < out.length; i += 200) {
      const { error } = await sb.from('activos').upsert(out.slice(i, i + 200), { onConflict: 'codigo' });
      if (error) throw error;
    }
    await loadActivos(); toast(`${out.length} activos importados`); route();
  } catch (e) { toast('Error al importar: ' + (e.message || e), 'bad'); }
}

/* ---------------------- Fotos en lote (nombre = código) -------------------- */
async function bulkPhotos(files) {
  if (!files.length) return;
  let ok = 0; const miss = [];
  for (const f of files) {
    const code = f.name.replace(/\.[^.]+$/, '').trim().toUpperCase();
    const a = activos.find(x => x.codigo.toUpperCase() === code);
    if (!a) { miss.push(f.name); continue; }
    toast(`Subiendo ${f.name}…`);
    try { await setPhoto(a, f); ok++; } catch (e) { miss.push(f.name); }
  }
  await loadActivos(); route();
  toast(`${ok} fotos subidas` + (miss.length ? `. Sin coincidencia o con error: ${miss.join(', ')}` : ''), miss.length ? 'bad' : 'ok');
}
async function setPhoto(a, file) {
  const blob = await resizeImage(file);
  const path = `${safeName(a.codigo)}-${Date.now()}.jpg`;
  const up = await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (up.error) throw up.error;
  const url = sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  const { error } = await sb.from('activos').update({ foto_url: url, foto_path: path }).eq('id', a.id);
  if (error) { await sb.storage.from(BUCKET).remove([path]); throw error; }
  if (a.foto_path) await sb.storage.from(BUCKET).remove([a.foto_path]);
}

async function resizeImage(file, max = 1600) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { bmp = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); }); }
  const w0 = bmp.width || bmp.naturalWidth, h0 = bmp.height || bmp.naturalHeight;
  const k = Math.min(1, max / Math.max(w0, h0));
  const c = document.createElement('canvas'); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.86));
}

/* -------------------------------- Formulario ------------------------------- */
function nextCode() {
  const n = activos.map(a => /^AF-(\d+)$/i.exec(a.codigo)).filter(Boolean).map(m => +m[1]);
  return 'AF-' + String((n.length ? Math.max(...n) : 0) + 1).padStart(3, '0');
}

function vForm(id) {
  const a = id ? activos.find(x => x.id === id) : null;
  if (id && !a) { location.hash = '#/activos'; return; }
  setTitle(a ? `Editar ${a.codigo}` : 'Nuevo activo');
  const v = k => esc(a?.[k] ?? '');
  const cats = uniq([...CATEGORIAS, ...activos.map(x => x.categoria)]);
  $('#view').innerHTML = `
  <form class="form-card" id="form">
    <div class="grid3">
      <div class="field"><label>Código del activo *</label>
        <input name="codigo" required pattern="[A-Za-z0-9_\\-]+" value="${a ? v('codigo') : nextCode()}" ${a ? 'disabled' : ''}>
        <div class="hint">${a ? 'El código no se puede cambiar: es parte del enlace permanente.' : 'Solo letras, números, guion y guion bajo.'}</div></div>
      <div class="field" style="grid-column:span 2"><label>Nombre del activo *</label><input name="nombre" required value="${v('nombre')}"></div>
    </div>
    <div class="grid3">
      <div class="field"><label>Categoría</label><input name="categoria" list="dl-cat" value="${v('categoria')}"><datalist id="dl-cat">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>
      <div class="field"><label>Marca</label><input name="marca" value="${v('marca')}"></div>
      <div class="field"><label>Modelo</label><input name="modelo" value="${v('modelo')}"></div>
    </div>
    <div class="grid2">
      <div class="field"><label>Número de serie</label><input name="numero_serie" value="${v('numero_serie')}"></div>
      <div class="field"><label>Estado *</label><select name="estado">${ESTADOS.map(e => `<option ${e === (a?.estado || 'Bueno') ? 'selected' : ''}>${e}</option>`).join('')}</select></div>
    </div>
    <div class="field"><label>Descripción</label><textarea name="descripcion" rows="3">${v('descripcion')}</textarea></div>
    <div class="grid2">
      <div class="field"><label>Ubicación física (edificio, departamento, oficina o área)</label><input name="ubicacion" list="dl-ub" value="${v('ubicacion')}"><datalist id="dl-ub">${uniq(activos.map(x => x.ubicacion)).map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>
      <div class="field"><label>Responsable o custodio</label><input name="responsable" list="dl-rs" value="${v('responsable')}"><datalist id="dl-rs">${uniq(activos.map(x => x.responsable)).map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>
    </div>
    <div class="grid2">
      <div class="field"><label>Fecha de adquisición</label><input type="date" name="fecha_adquisicion" value="${v('fecha_adquisicion')}"></div>
      <div class="field"><label>Valor de adquisición (${esc(CONFIG.MONEDA)})</label><input type="number" step="0.01" min="0" name="valor_adquisicion" value="${v('valor_adquisicion')}"></div>
    </div>
    <div class="field"><label>Fotografía</label>
      <div class="photo-box">
        ${a?.foto_url ? `<img class="photo-prev" id="prev" src="${esc(a.foto_url)}" alt="">` : `<img class="photo-prev hidden" id="prev" alt="">`}
        <div><input type="file" id="foto" accept="image/*" style="max-width:300px">
          <div class="hint">Se optimiza automáticamente (máx. 1600 px).</div>
          ${a?.foto_url ? `<label style="margin-top:8px;font-weight:500"><input type="checkbox" id="rmFoto" style="width:auto"> Quitar fotografía actual</label>` : ''}
        </div></div>
    </div>
    <div class="actions-bar" style="margin:8px 0 0">
      <button class="btn primary" type="submit" id="save">${a ? 'Guardar cambios' : 'Registrar activo'}</button>
      <a class="btn" href="#/activos">Cancelar</a>
      ${a ? `<a class="btn" href="${esc(fichaUrl(a.codigo))}" target="_blank" rel="noopener">Ver ficha pública</a>` : ''}
    </div>
  </form>`;
  $('#foto').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    const p = $('#prev'); p.src = URL.createObjectURL(f); p.classList.remove('hidden');
  });
  $('#form').addEventListener('submit', e => saveActivo(e, a));
}

async function saveActivo(e, existing) {
  e.preventDefault();
  const f = e.target, btn = $('#save'); btn.disabled = true;
  const val = n => f[n].value.trim() || null;
  const codigo = existing ? existing.codigo : f.codigo.value.trim().toUpperCase();
  if (!/^[A-Za-z0-9_-]+$/.test(codigo)) { btn.disabled = false; return toast('Código inválido', 'bad'); }
  const payload = {
    nombre: f.nombre.value.trim(), categoria: val('categoria'), marca: val('marca'), modelo: val('modelo'),
    numero_serie: val('numero_serie'), descripcion: val('descripcion'), ubicacion: val('ubicacion'), responsable: val('responsable'),
    fecha_adquisicion: val('fecha_adquisicion'), valor_adquisicion: f.valor_adquisicion.value === '' ? null : Number(f.valor_adquisicion.value),
    estado: f.estado.value
  };
  let uploaded = null, oldPath = null;
  try {
    const file = $('#foto').files[0];
    if (file) {
      const blob = await resizeImage(file);
      uploaded = `${safeName(codigo)}-${Date.now()}.jpg`;
      const up = await sb.storage.from(BUCKET).upload(uploaded, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
      if (up.error) { uploaded = null; throw up.error; }
      payload.foto_url = sb.storage.from(BUCKET).getPublicUrl(uploaded).data.publicUrl;
      payload.foto_path = uploaded; oldPath = existing?.foto_path;
    } else if (existing && $('#rmFoto')?.checked) {
      payload.foto_url = null; payload.foto_path = null; oldPath = existing.foto_path;
    }
    const q = existing
      ? sb.from('activos').update(payload).eq('id', existing.id)
      : sb.from('activos').insert({ codigo, ...payload });
    const { error } = await q;
    if (error) throw error;
    if (oldPath) await sb.storage.from(BUCKET).remove([oldPath]);
    await loadActivos(); toast(existing ? 'Cambios guardados' : 'Activo registrado');
    location.hash = '#/activos';
  } catch (err) {
    if (uploaded) await sb.storage.from(BUCKET).remove([uploaded]);
    btn.disabled = false;
    toast(err.code === '23505' ? `Ya existe un activo con el código ${codigo}` : 'Error: ' + (err.message || err), 'bad');
  }
}

/* ------------------------------------ QR ----------------------------------- */
function wrapLines(g, text, maxW, maxLines) {
  const words = String(text).split(/\s+/); const lines = []; let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (g.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  lines.push(cur);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].replace(/.?.?$/, '…'); }
  return lines;
}

async function qrDataUrl(a, label) {
  const key = `${a.codigo}|${a.nombre}|${label}|${siteBase()}`;
  if (qrCache.has(key)) return qrCache.get(key);
  const size = 700, textH = 170;
  const qc = document.createElement('canvas');
  await QRCode.toCanvas(qc, fichaUrl(a.codigo), { width: size, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#0b1b33', light: '#ffffff' } });
  let out;
  if (!label) out = qc.toDataURL('image/png');
  else {
    const c = document.createElement('canvas'); c.width = size; c.height = size + textH;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(qc, 0, 0);
    g.fillStyle = '#0b1b33'; g.textAlign = 'center';
    g.font = 'bold 56px Arial'; g.fillText(a.codigo, size / 2, size + 40);
    g.font = '34px Arial';
    wrapLines(g, a.nombre, size - 60, 2).forEach((l, i) => g.fillText(l, size / 2, size + 90 + i * 42));
    out = c.toDataURL('image/png');
  }
  qrCache.set(key, out); return out;
}

function download(href, name) { const l = document.createElement('a'); l.href = href; l.download = name; document.body.appendChild(l); l.click(); l.remove(); }
async function dlQR(a, label) {
  download(await qrDataUrl(a, label), label ? `${safeName(a.codigo)}_${safeName(a.nombre).slice(0, 40)}.png` : `${safeName(a.codigo)}.png`);
}

async function dlZip(list) {
  if (!list.length) return;
  toast(`Generando ${list.length} códigos QR…`);
  const zip = new JSZip();
  for (const a of list) {
    zip.file(`con-rotulo/${safeName(a.codigo)}_${safeName(a.nombre).slice(0, 40)}.png`, (await qrDataUrl(a, true)).split(',')[1], { base64: true });
    zip.file(`solo-qr/${safeName(a.codigo)}.png`, (await qrDataUrl(a, false)).split(',')[1], { base64: true });
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  download(url, 'codigos_QR_activos.zip'); setTimeout(() => URL.revokeObjectURL(url), 5000);
}

async function printQRs(list) {
  if (!list.length) return;
  const pa = $('#printArea'); pa.innerHTML = '';
  for (const a of list) {
    const d = document.createElement('div'); d.className = 'lbl';
    const im = new Image(); im.src = await qrDataUrl(a, true); d.appendChild(im); pa.appendChild(d);
  }
  await Promise.all([...pa.querySelectorAll('img')].map(i => i.decode().catch(() => {})));
  document.body.classList.add('printing');
  const done = () => { document.body.classList.remove('printing'); pa.innerHTML = ''; window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  window.print();
}

function vQR() {
  setTitle('Códigos QR');
  const list = () => { const q = filters.q.trim().toLowerCase(); return activos.filter(a => !q || a.codigo.toLowerCase().includes(q) || a.nombre.toLowerCase().includes(q)); };
  $('#view').innerHTML = `
  <div class="actions-bar">
    <input id="qq" placeholder="Filtrar por código o nombre…" value="${esc(filters.q)}" style="max-width:320px">
    <button class="btn primary" id="bzip">⇩ Descargar todos (ZIP)</button>
    <button class="btn" id="bprint">🖨 Imprimir todos</button>
  </div>
  <p class="hint">Cada QR apunta a <code>${esc(siteBase())}/activos/CÓDIGO</code>. Las acciones de arriba aplican a los activos que se muestran.</p>
  <div class="qr-grid" id="qgrid"></div>`;
  let token = 0;
  async function draw() {
    const my = ++token, l = list(), grid = $('#qgrid');
    grid.innerHTML = l.length ? l.map(a => `<div class="qr-card"><img alt="QR ${esc(a.codigo)}" data-code="${esc(a.codigo)}">
      <div class="row-actions"><button class="btn sm" data-act="png" data-id="${a.id}">PNG</button>
      <button class="btn sm" data-act="pngl" data-id="${a.id}">PNG + rótulo</button>
      <button class="btn sm" data-act="print1" data-id="${a.id}">Imprimir</button></div></div>`).join('') : '<p class="empty-msg">No hay activos.</p>';
    for (const img of $$('img[data-code]', grid)) {
      if (my !== token) return;
      const a = activos.find(x => x.codigo === img.dataset.code);
      img.src = await qrDataUrl(a, true);
    }
  }
  $('#qq').addEventListener('input', e => { filters.q = e.target.value; draw(); });
  $('#bzip').addEventListener('click', () => dlZip(list()));
  $('#bprint').addEventListener('click', () => printQRs(list()));
  draw();
}

boot();
