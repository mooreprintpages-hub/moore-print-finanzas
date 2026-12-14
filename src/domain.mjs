export const STATUSES = Object.freeze(['solicitud','cotizada','confirmada','diseno','produccion','lista','entregada']);
export const DEFAULT_SAMPLE_RATE_CENTS = 8500;
const MAX_CENTS = 100_000_000;
export class DomainError extends Error {
  constructor(code, message) { super(message); this.name = 'DomainError'; this.code = code; }
}
const fail = (code, message) => { throw new DomainError(code, message); };
const field = (value, label, max, required = false) => {
  if (value === undefined && !required) return '';
  if (typeof value !== 'string' || value.trim().length > max || (required && !value.trim())) fail('invalid_input', 'Revisa '+label+'.');
  return value.trim();
};
const integer = (value, max, code, message) => {
  if (!Number.isSafeInteger(value) || value < 1 || value > max) fail(code, message);
  return value;
};
const cents = value => integer(value, MAX_CENTS, 'invalid_amount', 'El importe debe ser positivo y estar en centavos enteros.');
const dimension = (raw, unit) => {
  const v = typeof raw === 'number' && Number.isFinite(raw) ? String(raw) : typeof raw === 'string' ? raw.trim() : '';
  const precision = unit === 'cm' ? 1 : 3;
  if (!new RegExp('^[0-9]{1,6}(?:\\.[0-9]{1,'+precision+'})?$').test(v)) fail('invalid_dimension', 'Ingresa una medida válida, con precisión máxima de 1 mm.');
  const [whole,fraction=''] = v.split('.');
  const mm = Number(whole) * 10 ** precision + Number(fraction.padEnd(precision, '0'));
  if (mm < 1 || mm > 20_000) fail('invalid_dimension', 'Cada medida debe estar entre 1 mm y 20 m.');
  return mm;
};
export function createRequest(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('invalid_input', 'Solicitud inválida.');
  const {product} = input;
  if (product !== 'lona' && product !== 'tazas') fail('invalid_product', 'Elige lona o tazas.');
  const qtyText = typeof input.quantity === 'string' ? input.quantity.trim() : null;
  const quantity = integer(qtyText !== null && /^\d{1,3}$/.test(qtyText) ? Number(qtyText) : input.quantity, 500, 'invalid_quantity', 'Ingresa entre 1 y 500 piezas enteras.');
  const unit = product === 'lona' ? input.unit : null;
  if (product === 'lona' && unit !== 'cm' && unit !== 'm') fail('invalid_unit', 'Elige cm o m.');
  const widthMm = product === 'lona' ? dimension(input.width, unit) : null;
  const lengthMm = product === 'lona' ? dimension(input.length, unit) : null;
  const factor = unit === 'cm' ? 10 : 1000;
  const dueDate = field(input.dueDate, 'la fecha', 10);
  if (dueDate && (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || !Number.isFinite(Date.parse(dueDate)) || new Date(dueDate).toISOString().slice(0,10) !== dueDate)) fail('invalid_date', 'Ingresa una fecha válida.');
  if (input.printReady !== undefined && typeof input.printReady !== 'boolean') fail('invalid_input', 'Revisa si el archivo está listo.');
  return {product, unit, width:widthMm === null ? null : widthMm/factor, length:lengthMm === null ? null : lengthMm/factor, widthMm, lengthMm, quantity, dueDate, printReady:input.printReady === true, finish:field(input.finish,'el acabado',70), customerName:field(input.customerName,'el nombre',100,true),contact:field(input.contact,'el contacto',140),notes:field(input.notes,'las notas',500),status:'solicitud',quote:null,payments:[],artApproved:false};
}
export function createQuote(order, {sampleRateCents=DEFAULT_SAMPLE_RATE_CENTS,manualTotalCents} = {}) {
  if (order.status !== 'solicitud' || order.quote !== null) fail('invalid_transition','La cotización ya está registrada.');
  let quote;
  if (order.product === 'tazas') {
    if (manualTotalCents === undefined || manualTotalCents === null) fail('manual_price_required','Las tazas necesitan precio autorizado.');
    quote = {totalCents:cents(manualTotalCents),unitPriceCents:null,sampleRateCents:null,mode:'manual'};
  } else {
    if (manualTotalCents !== undefined && manualTotalCents !== null) fail('invalid_amount','La lona usa su tarifa de muestra.');
    const rate = cents(sampleRateCents);
    const base = BigInt(order.widthMm) * BigInt(order.lengthMm) * BigInt(rate);
    const step = 500_000_000n;
    const unitPriceCents = cents(Number(((base + step - 1n) / step) * 500n));
    quote = {totalCents:cents(unitPriceCents*order.quantity),unitPriceCents,sampleRateCents:rate,mode:'sample'};
  }
  return {...order,status:'cotizada',quote};
}
export function advanceStatus(order,to) {
  const i = STATUSES.indexOf(order.status);
  if (i < 1 || i >= STATUSES.length - 1 || STATUSES[i+1] !== to) fail('invalid_transition','Avanza al siguiente estado del pedido.');
  if (to === 'produccion' && !order.artApproved) fail('art_required','Aprueba el diseño antes de producir.');
  return {...order,status:to};
}
export function approveArt(order) {
  if (order.status !== 'diseno') fail('invalid_transition','El diseño se aprueba en la etapa de diseño.');
  return {...order,artApproved:true};
}
export const outstandingCents = order => order.quote ? order.quote.totalCents - order.payments.reduce((total,amount) => total+amount,0) : null;
export function recordPayment(order,amountCents) {
  const amount = cents(amountCents);
  if (STATUSES.indexOf(order.status) < 2) fail('invalid_transition','Confirma el pedido antes de registrar un pago.');
  if (amount > outstandingCents(order)) fail('overpayment','El pago excede el saldo.');
  return {...order,payments:[...order.payments,amount]};
}
