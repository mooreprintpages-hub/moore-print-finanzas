import {environment} from "../config/environment.js";
import {formatMXN} from "./quote.js";
const methods=Object.freeze({cash:"Efectivo",transfer:"Transferencia",card:"Tarjeta",other:"Otro"});
export function paymentDate(value){const d=new Date(value);if(!value||!Number.isFinite(d.getTime()))throw Error("Fecha de pago no disponible.");return new Intl.DateTimeFormat("es-MX",{timeZone:"America/Mexico_City",day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(d);}
export function receiptModel(order,kind="note",payment=null){
 for(const key of ["total_cents","paid_cents","balance_cents"]){const n=Number(order[key]);if(order[key]===null||order[key]===undefined||!Number.isSafeInteger(n)||n<0)throw Error("Importes no disponibles.");}
 if(Number(order.total_cents)-Number(order.paid_cents)!==Number(order.balance_cents))throw Error("Actualiza el pedido antes de generar el comprobante.");
 if(!["note","settled","payment"].includes(kind)||kind==="settled"&&(Number(order.balance_cents)!==0||Number(order.total_cents)<=0))throw Error("El pedido todavía no está liquidado.");
 const due=String(order.due_date??"");if(!/^\d{4}-\d{2}-\d{2}$/.test(due))throw Error("Fecha de entrega no disponible.");
 const r={title:kind==="payment"?"RECIBO DE PAGO":kind==="settled"?"PEDIDO LIQUIDADO":"NOTA DE PEDIDO",folio:String(order.folio),client:String(order.client_name),description:String(order.description||(order.product_id+" · "+order.quantity+" piezas")),due:due.split("-").reverse().join("/"),total:formatMXN(order.total_cents),paid:formatMXN(order.paid_cents),balance:formatMXN(order.balance_cents),settled:kind==="settled",contact:"722 503 8566",disclaimer:environment.name==="test"?"Sin validez fiscal · PRUEBAS":"Sin validez fiscal"};
 r.fields=[["Folio",r.folio],["Cliente",r.client],["Pedido",r.description],["Fecha de entrega",r.due]];
 r.amounts=[["Total",r.total,false],["Pagado",r.paid,false],["Saldo pendiente",r.balance,true]];
 if(kind==="payment"){
  const amount=Number(payment?.amount_cents);
  if(!payment||!payment.id||!order.request_id||payment.order_id!==order.request_id||!Number.isSafeInteger(amount)||amount<=0||amount>Number(order.paid_cents)||!Object.hasOwn(methods,payment.method))throw Error("Pago no confirmado para este pedido.");
  r.fields=[["Folio del pedido",r.folio],["Referencia del pago",String(payment.id)],["Cliente",r.client],["Pedido",r.description],["Fecha del pago",paymentDate(payment.created_at)],["Método",methods[payment.method]]];
  // No historical balance is inferred: the note of order has the current totals.
  r.amounts=[["Importe de este pago",formatMXN(amount),true]];
 }
 if(order.physical_note)r.fields.splice(1,0,["Nota física",String(order.physical_note)]);
 return r;
}
export function modelText(r){return [environment.name==="test"?"MOOREPRINT · PRUEBAS":"MOOREPRINT",r.title+" (sin validez fiscal)",...r.fields.map(([label,value])=>label+": "+value),...r.amounts.map(([label,value])=>label+": "+value),"¡Gracias por confiar en nosotros!","WhatsApp: "+r.contact,r.disclaimer].join("\n");}
export function receiptText(order,kind="note",payment=null){return modelText(receiptModel(order,kind,payment));}
export function wrapReceipt(text,measure,max){const lines=[];for(const paragraph of String(text).split(/\r?\n/)){let line="";for(const word of paragraph.split(/\s+/)){if(!word)continue;const joined=line?line+" "+word:word;if(measure(joined)<=max){line=joined;continue;}if(line)lines.push(line);line="";for(const char of word){if(line&&measure(line+char)>max){lines.push(line);line="";}line+=char;}}lines.push(line);}return lines;}
