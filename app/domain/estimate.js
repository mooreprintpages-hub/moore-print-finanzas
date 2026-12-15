import {fitSheet} from "./prepress.js";
import {parseMoney} from "./orders.js";

export const bases = {
  piece:"pieza", pack:"presentación", length:"metro lineal", area:"m²", sheet:"planilla", litre:"litro"
};
export const normalizeProduct = text => text.trim().toLocaleLowerCase("es-MX").replace(/\s+/g," ");

function positive(value,label,min=1,max=100000) {
  if (!/^\d+$/.test(String(value)) || Number(value)<min || Number(value)>max)
    throw RangeError("Revisa "+label+" ("+min+" a "+max+").");
  return Number(value);
}
export function money(value,label) {
  const raw=String(value??"").trim().replace(",",".");
  if (/^0(?:\.0{1,2})?$/.test(raw)) return 0;
  try { return parseMoney(raw); } catch { throw RangeError("Indica "+label+" en MXN. Escribe 0 si no aplica."); }
}
export function milli(value) {
  const raw=String(value).trim().replace(",",".");
  if (!/^\d{1,7}(\.\d{1,3})?$/.test(raw)) throw RangeError("Usa hasta tres decimales en la cantidad de compra.");
  const [whole,part=""]=raw.split(".");
  return positive(Number(whole)*1000+Number(part.padEnd(3,"0")),"cantidad de compra",0,2147483647);
}
export function offerInput(d) {
  const product=normalizeProduct(d.product);
  if (!product || !Object.hasOwn(bases,d.basis) || !d.supplier) throw Error("Elige un proveedor, un producto y una unidad.");
  const sheet=d.basis==="sheet", discount=positive(d.discount,"descuento",0,99);
  const threshold=discount?milli(d.threshold):null;
  if (discount&&!threshold) throw Error("Falta la cantidad a partir de la que aplica el descuento.");
  return {
    product,supplier_id:d.supplier,basis:d.basis,rate_cents:parseMoney(d.rate.replace(",",".")),
    minimum_milli:milli(d.minimum), pack_size:d.basis==="pack"?positive(d.pack,"piezas por presentación",1,1000000):1,
    sheet_width:sheet?positive(d.sheetWidth,"ancho de planilla"):null,
    sheet_height:sheet?positive(d.sheetHeight,"alto de planilla"):null,
    freight_cents:money(d.freight,"envío"),transit_cents:money(d.transit,"traslado"),
    lead_days:positive(d.days,"días de entrega",0,3650),waste:positive(d.waste,"merma",0,99),
    quality:d.quality?positive(d.quality,"calidad",1,5):null,
    reliability:d.reliability?positive(d.reliability,"puntualidad",0,100):null,
    available:d.available==="yes",break_milli:threshold,discount,notes:d.notes.trim()||null
  };
}
const ceil=(a,b)=>(a+b-1n)/b;
function safe(value) {
  if (value<0n||value>100000000000n) throw RangeError("Importe fuera del rango admitido.");
  return Number(value);
}
function terms(o,d,qty) {
  let n=BigInt(qty),den=1n,layout=null,whole=true;
  const dimension=(field,label)=>positive(d[field],label);
  switch(o.basis) {
    case "area":
      n*=BigInt(dimension("width","ancho en mm"))*BigInt(dimension("height","alto en mm"));
      den=1000000n; whole=false; break;
    case "length": n*=BigInt(dimension("width","longitud en mm"));den=1000n;whole=false;break;
    case "litre": n*=BigInt(dimension("volume","mililitros por pieza"));den=1000n;whole=false;break;
    case "pack": den=BigInt(positive(o.pack_size,"piezas por presentación",1,1000000));break;
    case "sheet":
      layout=fitSheet({sheetWidth:o.sheet_width,sheetHeight:o.sheet_height,
        designWidth:dimension("width","ancho en mm"),designHeight:dimension("height","alto en mm"),
        gap:positive(d.gap,"separación",0,10000),margin:positive(d.edge,"margen exterior",0,10000)});
      if (!layout.count) throw Error("El diseño no cabe en la planilla.");
      den=BigInt(layout.count);break;
    case "piece":break;
    default:throw Error("Unidad de proveedor no compatible.");
  }
  // Waste is a fraction of purchased material. Preserve full precision before billing.
  n*=100n;den*=BigInt(100-positive(o.waste,"merma",0,99));
  if(n*1000n<BigInt(o.minimum_milli)*den){n=BigInt(o.minimum_milli);den=1000n;}
  if(whole){n=ceil(n,den);den=1n;}
  const discount=o.break_milli&&n*1000n>=BigInt(o.break_milli)*den?o.discount:0;
  const material=safe(ceil(n*BigInt(o.rate_cents)*BigInt(100-discount),den*100n));
  return {units:Number(n)/Number(den),discount,material,layout};
}
export function scenario(d) {
  const qty=positive(d.qty,"piezas",1,10000);
  const margins=[d.low,d.target,d.high].map(v=>positive(v,"margen",0,99));
  if (!(margins[0]<margins[1]&&margins[1]<margins[2])) throw Error("Ordena los tres márgenes de menor a mayor.");
  return {qty,margins,step:positive(d.step,"redondeo en centavos",1,100000),
    extra:money(d.extra,"otros materiales"),labor:money(d.labor,"mano de obra"),
    overhead:money(d.overhead,"gastos operativos"),travel:money(d.travel,"entrega al cliente"),
    manual:d.manual?parseMoney(d.manual.replace(",",".")):null,
    deadline:d.deadline?positive(d.deadline,"días disponibles",0,3650):null};
}
export function outcome(price,cost) {
  if(!Number.isSafeInteger(price)||price<=0)throw Error("Precio inválido.");
  return {price,profit:price-cost,margin:(price-cost)*100/price};
}
function calculate(o,d,s) {
  if (!o.available) throw Error("Sin disponibilidad.");
  if (s.deadline!==null&&o.lead_days>s.deadline) throw Error("No llega a tiempo ("+o.lead_days+" días).");
  const t=terms(o,d,s.qty);
  const costs=[t.material,o.freight_cents,o.transit_cents,s.labor,s.extra,s.overhead,s.travel];
  if(!costs.every(v=>Number.isSafeInteger(v)&&v>=0))throw Error("Faltan costos del proveedor.");
  const cost=safe(costs.reduce((a,v)=>a+BigInt(v),0n));
  const unitStep=BigInt(s.step)*BigInt(s.qty);
  const prices=[0,...s.margins].map(m=>{
    const sale=safe(ceil(BigInt(cost)*100n,BigInt(100-m)*unitStep)*unitStep);
    return {...outcome(sale,cost),each:sale/s.qty};
  });
  const manual=s.manual?outcome(s.manual,cost):null;
  return {...t,offer:o,cost,prices,manual};
}
/** @param {Array<object>} offers Latest revisions for the same finished job. */
export function compare(offers,d) {
  const s=scenario(d),rows=[],excluded=[];
  for(const offer of offers) {
    try { rows.push(calculate(offer,d,s)); }
    catch(e) { excluded.push({offer,reason:e.message}); }
  }
  rows.sort((a,b)=>a.cost-b.cost||a.offer.lead_days-b.offer.lead_days||a.offer.id-b.offer.id);
  if(!rows.length)return {s,rows,excluded,best:null};
  const fastest=rows.reduce((a,b)=>a.offer.lead_days<=b.offer.lead_days?a:b);
  const rated=rows.filter(r=>r.offer.quality!==null&&r.offer.reliability!==null);
  for(const r of rated) {
    r.score=40*rows[0].cost/r.cost+25*(1+fastest.offer.lead_days)/(1+r.offer.lead_days)
      +20*r.offer.quality/5+15*r.offer.reliability/100;
  }
  const balanced=rated.reduce((a,b)=>!a||b.score>a.score?b:a,null);
  // A single sale price across suppliers prevents rewarding artificially expensive proposals.
  const reference=s.manual??rows[0].prices[2].price;
  for(const r of rows)r.reference=outcome(reference,r.cost);
  const profitable=rows.reduce((a,b)=>a.reference.profit>=b.reference.profit?a:b);
  return {s,rows,excluded,best:{cheapest:rows[0],fastest,balanced,profitable,reference}};
}
