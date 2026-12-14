'use strict';
const $ = (q, scope = document) => scope.querySelector(q);
const $$ = (q, scope = document) => [...scope.querySelectorAll(q)];
const mxn = new Intl.NumberFormat('es-MX', { style:'currency', currency:'MXN' });
const money = cents => Number.isInteger(cents) ? mxn.format(cents / 100) : 'Por cotizar';
const labels = { solicitud:'Solicitud', cotizada:'Cotizada', confirmada:'Confirmada', diseno:'En diseño', produccion:'En producción', lista:'Lista para entregar', entregada:'Entregada' };
const products = { lona:'Lona impresa', tazas:'Tazas personalizadas' };
const next = { cotizada:'confirmada', confirmada:'diseno', diseno:'produccion', produccion:'lista', lista:'entregada' };
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const css = q => CSS.escape(q);
const fmtDate = value => {
  if (!value) return 'Sin fecha';
  const [y,m,d] = String(value).split('-').map(Number);
  const date = new Date(y,m-1,d);
  return isNaN(date.getTime()) ? 'Sin fecha' : new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short'}).format(date);
};
const localDate = date => [date.getFullYear(),date.getMonth()+1,date.getDate()].map((n,i) => String(n).padStart(i === 0 ? 4 : 2,'0')).join('-');
const asCents = value => Math.round(Number(value) * 100);
async function api(path, body) {
  const res = await fetch(path, body === undefined ? {cache:'no-store'} : {
    method:'POST', cache:'no-store', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)
  });
  let data;
  try { data = await res.json(); } catch { throw new Error('No pude abrir el servicio de prueba. Intenta de nuevo.'); }
  if (!res.ok) { const error = new Error(data.error || 'No se pudo guardar.'); error.code = data.code; error.status = res.status; throw error; }
  return data;
}
const state = { product:'lona', role:'owner', orders:[], selected:null, estimateSeq:0, adminSeq:0, requestKey:null, frozenPayload:null, pending:false, lastEstimate:null };
const form = $('#cotiza');
const future = new Date(); future.setDate(future.getDate()+7);
form.elements.dueDate.min = localDate(new Date());
form.elements.dueDate.value = localDate(future);
function payload() {
  const f = form.elements;
  const standard = state.product === 'lona';
  const notes = f.notes.value.trim();
  return { product:state.product, width:standard ? Number(f.width.value) : null, length:standard ? Number(f.namedItem('length').value) : null,
    unit:f.unit.value, quantity:Number(f.quantity.value), dueDate:f.dueDate.value, printReady:f.printReady.value === 'yes',
    customerName:f.customerName.value.trim() || 'Cliente de prueba', finish:standard ? f.finish.value : '', notes };
}
function estimateDisplay(amount, info) {
  $('#estimated-amount').textContent = amount;
  $('#estimate-info').textContent = info;
}
let estimateTimer;
function scheduleEstimate() {
  clearTimeout(estimateTimer);
  const seq = ++state.estimateSeq;
  state.lastEstimate = null;
  if (state.product !== 'lona') { estimateDisplay('Por cotizar', 'El taller revisa cantidad y diseño antes de fijar el precio.'); return; }
  const p = payload();
  const [low,high] = p.unit === 'cm' ? [0.1,2000] : [0.001,20];
  for (const field of [form.elements.width,form.elements.namedItem('length')]) { field.min = low; field.max = high; field.step = low; }
  if (!p.width || !p.length || !p.quantity || !p.dueDate || p.width < 0 || p.length < 0 || p.quantity < 1) {
    estimateDisplay('Completa los datos', 'Indica medidas, cantidad y fecha para ver el estimado.'); return;
  }
  estimateDisplay('Calculando…','Estimado de impresión. No incluye acabados, diseño ni envío.');
  estimateTimer = setTimeout(async () => {
    try {
      const out = await api('/api/estimate',p);
      if (seq === state.estimateSeq) {
        state.lastEstimate = out.totalCents;
        estimateDisplay(money(out.totalCents),out.totalCents == null ? 'El taller revisará esta solicitud.' : money(out.unitPriceCents) + ' MXN por pieza · No incluye acabados, diseño ni envío.');
      }
    } catch (e) { if (seq === state.estimateSeq) estimateDisplay('Sin estimado',e.message); }
  },280);
}
function pendingUI(working) {
  state.pending = working;
  for (const element of [...form.querySelectorAll('input,select,textarea,button'), ...$$('[data-product]')]) {
    if (element === form.elements.width || element === form.elements.namedItem('length')) element.disabled = working || state.product !== 'lona';
    else element.disabled = working;
  }
  $('#submit-request').innerHTML = working ? 'Guardando…' : 'Guardar solicitud <span>→</span>';
}
function selectProduct(product, focus = false) {
  if (state.pending) return;
  state.product = product;
  const lona = product === 'lona';
  $('#medidas').hidden = $('#acabado').hidden = !lona;
  form.elements.width.disabled = form.elements.namedItem('length').disabled = !lona;
  $('#quote-title').textContent = lona ? 'Cotiza una lona' : 'Cotiza tus tazas';
  for (const button of $$('[data-product]')) {
    button.classList.toggle('active',button.dataset.product === product);
    button.setAttribute('aria-pressed',String(button.dataset.product === product));
  }
  if (!$('#receipt').hidden) { $('#receipt').hidden = true; form.hidden = false; }
  scheduleEstimate();
  if (focus && matchMedia('(max-width: 699px)').matches) $('#quote-title').scrollIntoView({block:'start'});
}
for (const b of $$('[data-product]')) b.addEventListener('click',() => selectProduct(b.dataset.product,true));
form.addEventListener('input',scheduleEstimate);
form.addEventListener('submit',async event => {
  event.preventDefault(); if (state.pending || !form.reportValidity()) return;
  const p = payload();
  const serialized = JSON.stringify(p);
  if (state.frozenPayload !== serialized || !state.requestKey) {
    state.frozenPayload = serialized;
    state.requestKey = crypto.randomUUID();
  }
  const error = $('#request-error'); error.hidden = true;
  const lastEstimate = state.lastEstimate;
  pendingUI(true);
  try {
    const r = await api('/api/requests',{...p,requestKey:state.requestKey});
    state.requestKey = null; state.frozenPayload = null;
    form.hidden = true; $('#receipt').hidden = false;
    $('#receipt-folio').textContent = r.folio;
    const price = r.quote?.totalCents ?? lastEstimate;
    $('#receipt-info').textContent = 'Solicitud de ' + products[p.product].toLowerCase() + ' · ' + p.quantity + ' pza(s). ' +
      (price == null ? 'El taller revisará el precio.' : 'Estimado de impresión: ' + money(price) + ' MXN.');
    $('#whatsapp-preview').value = 'Hola, Moore Print. Prueba de cotización ' + r.folio + '\n' +
      products[p.product] + (p.product === 'lona' ? ': ' + p.width + ' × ' + p.length + ' ' + p.unit : '') + ' · ' + p.quantity + ' pza(s).\n' +
      'Fecha deseada: ' + fmtDate(p.dueDate) + '.\n' + (price == null ? 'Pendiente de revisión.' : 'Estimado de impresión: ' + money(price) + ' MXN.');
    $('#copy-feedback').textContent = '';
    $('#receipt').focus();
  } catch (e) {
    error.textContent = e.message; error.hidden = false;
  } finally { pendingUI(false); }
});
$('#again').addEventListener('click',() => {
  $('#receipt').hidden = true; form.hidden = false; form.elements.quantity.focus(); scheduleEstimate();
});
$('#copy-whatsapp').addEventListener('click',async () => {
  const box = $('#whatsapp-preview'), status = $('#copy-feedback');
  try { await navigator.clipboard.writeText(box.value); status.textContent = 'Texto copiado. No se envió ningún mensaje.'; }
  catch { box.focus(); box.select(); status.textContent = 'Seleccioné el texto. Cópialo manualmente si lo necesitas.'; }
});
function printState() {
  $('#sample-rate').hidden = state.role !== 'owner';
  $('#role-hint').textContent = state.role === 'owner'
    ? 'Vista simulada de dueña: cotizaciones, tarifa, pagos y operación.'
    : 'Vista simulada de equipo: seguimiento de producción y entregas; no puede fijar precios ni registrar pagos.';
  for (const b of $$('[data-role]')) b.setAttribute('aria-pressed',String(b.dataset.role === state.role));
}
function feedback(text, isError = false) {
  $('#admin-feedback').textContent = text;
  $('#admin-feedback').classList.toggle('error',isError);
}
async function loadAdmin({keepFeedback = false} = {}) {
  const role = state.role, seq = ++state.adminSeq;
  printState();
  if (!keepFeedback) feedback('Cargando pedidos…');
  try {
    const result = await api('/api/admin/orders?role='+encodeURIComponent(role));
    if (seq !== state.adminSeq) return;
    state.orders = Array.isArray(result.orders) ? result.orders : [];
    if (!state.orders.some(o => o.folio === state.selected)) state.selected = state.orders[0]?.folio ?? null;
    if (!keepFeedback) feedback('');
    renderAdmin();
    if (role === 'owner') {
      const rate = await api('/api/rate');
      if (seq === state.adminSeq) $('#rate-form').elements.rate.value = (rate.sampleRateCents / 100).toFixed(2);
    }
  } catch (e) { if (seq === state.adminSeq) { feedback(e.message,true); renderAdmin(); } }
}
for (const b of $$('[data-role]')) b.addEventListener('click',() => {
  if (state.role === b.dataset.role) return;
  state.role = b.dataset.role;
  state.orders = [];
  renderAdmin(); loadAdmin();
});
function badge(status) {
  return '<span class="pill' + (['lista','entregada'].includes(status) ? ' done' : '') + '">' + esc(labels[status] || status) + '</span>';
}
function renderAdmin() {
  const orderList = $('#order-list'), counts = state.orders;
  $('#kpis').innerHTML = [['Solicitudes', counts.filter(o => o.status === 'solicitud').length],
    ['En taller',counts.filter(o => ['confirmada','diseno','produccion'].includes(o.status)).length],
    ['Listas',counts.filter(o => o.status === 'lista').length]].map(([label,num]) =>
      '<div class="kpi"><strong>'+num+'</strong>'+label+'</div>').join('');
  orderList.innerHTML = counts.length ? counts.map(o =>
    '<button type="button" class="order" data-folio="'+esc(o.folio)+'"'+(state.selected === o.folio ? ' aria-current="true"' : '')+
    '><span><strong>'+esc(o.folio)+'</strong><small>'+esc(products[o.product] || o.product)+'</small></span>'+badge(o.status)+'</button>'
  ).join('') : '<p class="muted">No hay folios para mostrar. Crea una solicitud en Pública.</p>';
  renderOrder(state.orders.find(o => o.folio === state.selected));
}
$('#order-list').addEventListener('click',event => {
  const button = event.target.closest('button[data-folio]');
  if (!button) return;
  state.selected = button.dataset.folio;
  renderAdmin();
  $('#order-list').querySelector('[data-folio="'+css(state.selected)+'"]')?.focus();
  if (matchMedia('(max-width: 699px)').matches) $('#order-detail').scrollIntoView({block:'start'});
});
function facts(o) {
  const f = [['Cantidad',String(o.quantity) + ' pza(s).'],['Fecha deseada',fmtDate(o.dueDate)],
    ['Diseño inicial',o.printReady ? 'Lo trae el cliente' : 'Lo solicita al taller'],['Arte aprobado',o.artApproved ? 'Sí' : 'No']];
  if (o.customerName) f.push(['Nombre ficticio',o.customerName]);
  if (o.product === 'lona') f.unshift(['Medidas',o.width + ' × ' + o.length + ' ' + o.unit]);
  if (o.finish) f.push(['Acabado solicitado',o.finish]);
  return '<dl class="facts">'+f.map(([a,b])=>'<div><dt>'+esc(a)+'</dt><dd>'+esc(b)+'</dd></div>').join('')+'</dl>';
}
function renderOrder(o) {
  const div = $('#order-detail');
  if (!o) { div.innerHTML = '<p class="muted">Selecciona un folio para revisar sus datos.</p>'; return; }
  const owner = state.role === 'owner', transition = next[o.status];
  const payments = Array.isArray(o.payments) ? o.payments.reduce((n,p) => n + (Number.isInteger(p) ? p : 0),0) : null;
  const hasConfirmedQuote = !!o.quote && ['confirmada','diseno','produccion','lista','entregada'].includes(o.status);
  const moneyDetails = owner || o.outstandingCents != null ? '<div class="money-states">'+
    (owner ? '<span>Total: <b>'+esc(money(o.quote?.totalCents))+'</b></span><span>Abonos: <b>'+esc(money(payments))+'</b></span>' : '')+
    '<span>Saldo: <b>'+esc(money(o.outstandingCents))+'</b></span></div>' : '';
  div.innerHTML = '<p class="eyebrow">ORDEN DE PRUEBA</p><div class="detail-head"><h3>'+esc(o.folio)+' · '+esc(products[o.product] || o.product)+'</h3>'+badge(o.status)+'</div>'+
    facts(o)+(o.notes?'<p class="notes muted">'+esc(o.notes)+'</p>':'')+moneyDetails+
    (owner && o.status === 'solicitud' ? '<form class="detail-action" data-action="quote">'+
      (o.product === 'tazas' ? '<label>Cotización final de prueba (MXN)<input name="amount" type="number" min="0.01" step="0.01" required inputmode="decimal"></label>' :
      '<p class="muted">Usa la tarifa de muestra vigente al guardar la cotización.</p>')+
      '<button class="btn ghost">Guardar cotización</button></form>' : '')+
    (owner && hasConfirmedQuote && o.outstandingCents > 0 ? '<form class="detail-action" data-action="payment"><label>Abono de prueba (MXN)<input name="amount" type="number" min="0.01" max="'+(o.outstandingCents/100).toFixed(2)+'" step="0.01" required inputmode="decimal"></label><button class="btn ghost">Registrar abono</button></form>' : '')+
    (!o.artApproved && o.status === 'diseno' ? '<form class="detail-action" data-action="approveArt"><p class="muted">Simula la aprobación del diseño antes de mandar a impresión.</p><button class="btn ghost">Marcar arte aprobado</button></form>' : '')+
    (transition && (o.status !== 'diseno' || o.artApproved) ? '<form class="detail-action" data-action="advance"><button class="btn primary">Pasar a: '+esc(labels[transition])+' →</button></form>' : '');
}
let adminSaving = false;
$('#order-detail').addEventListener('submit',async event => {
  const f = event.target, o = state.orders.find(a => a.folio === state.selected);
  event.preventDefault(); if (adminSaving || !o || !f.dataset.action) return;
  const action = f.dataset.action;
  const b = {role:state.role,version:o.version,action};
  if (f.elements.amount) b.amountCents = asCents(f.elements.amount.value);
  if (action === 'advance') b.status = next[o.status];
  adminSaving = true; f.querySelector('button').disabled = true;
  try {
    await api('/api/admin/orders/'+encodeURIComponent(o.folio),b);
    feedback('Cambio guardado en '+o.folio+'.');
    await loadAdmin({keepFeedback:true});
  } catch(e) {
    const conflict = e.status === 409;
    feedback(e.message + (conflict ? ' Actualicé el folio; vuelve a revisar los datos.' : ''),true);
    if (conflict) await loadAdmin({keepFeedback:true});
  } finally { adminSaving = false; if (f.isConnected) f.querySelector('button').disabled = false; }
});
$('#rate-form').addEventListener('submit',async event => {
  event.preventDefault(); if (adminSaving || state.role !== 'owner') return;
  const f = event.target, b = f.querySelector('button'); adminSaving = true; b.disabled = true;
  try {
    await api('/api/admin/rate',{role:'owner',sampleRateCents:asCents(f.elements.rate.value)});
    feedback('Tarifa de muestra guardada.');
  } catch(e) { feedback(e.message,true); }
  finally { adminSaving = false; b.disabled = false; }
});
function route() {
  const isAdmin = location.hash === '#admin';
  $('#publica').hidden = isAdmin; $('#admin').hidden = !isAdmin;
  const active = $('#tab-'+ (isAdmin?'admin':'publica'));
  for (const a of $$('.tabs a')) a === active ? a.setAttribute('aria-current','page') : a.removeAttribute('aria-current');
  if (isAdmin) loadAdmin(); else scheduleEstimate();
}
window.addEventListener('hashchange',route);
route();
