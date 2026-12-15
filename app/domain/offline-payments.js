import {parseMoney} from "./orders.js";
const methods=["cash","transfer","card","other"];
export function validAdvance(p){return Number.isSafeInteger(p?.p_total)&&p.p_total>0&&Number.isSafeInteger(p.p_advance)&&p.p_advance>=0&&p.p_advance<=p.p_total&&(p.p_advance===0?p.p_method===null:methods.includes(p.p_method));}
export function planPayment(row,amount,method,uuid=()=>crypto.randomUUID(),now=()=>new Date().toISOString()){
 if(row?.kind!=="orders"||!row.id||!Number.isSafeInteger(row.balance)||row.balance<=0)throw Error("Descarga un pedido con saldo disponible.");
 const cents=parseMoney(String(amount));if(cents>row.balance)throw Error("El importe supera el saldo de la copia.");if(!methods.includes(method))throw Error("Método inválido.");
 return {version:1,order:row.id,key:uuid(),amount:cents,method,captured:now(),snapshot:row};
}
export function verifiedPayment(record,server){const p=Array.isArray(server)?server.length===1?server[0]:null:server;return Boolean(p&&p.id&&p.order_id===record.order&&p.request_key===record.key&&Number(p.amount_cents)===record.amount&&p.method===record.method);}
