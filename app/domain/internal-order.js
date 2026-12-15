import {parseMoney} from "./orders.js";
import {physicalNote} from "./physical-note.js";
export function internalOrderPayload(quote,fields,role){
 if(!quote||!quote.payload||!quote.quote)throw Error("Calcula el precio primero.");
 const client=String(fields.client??""),name=String(fields.clientName??"").trim(),phone=String(fields.phone??"").trim();
 if(!client&&(!name||name.length>100||phone.length>30))throw Error("Escribe el nombre del cliente.");
 const due=String(fields.due??"");if(!/^\d{4}-\d{2}-\d{2}$/.test(due))throw Error("Indica fecha de entrega.");
 const manual=quote.quote.total_cents===null;if(manual&&role!=="owner")throw Error("Solo el propietario puede fijar el precio.");
 const total=manual?parseMoney(String(fields.total)):Number(quote.quote.total_cents);
 const raw=String(fields.advance??"0").trim();const advance=role==="owner"&&raw!==""&&!/^0(?:\.0{1,2})?$/.test(raw)?parseMoney(raw):0;
 if(advance>total)throw Error("El anticipo supera el precio.");
 const method=advance?String(fields.method):null;
 if(advance&&!["cash","transfer","card","other"].includes(method))throw Error("Selecciona el método de pago.");
 const note=physicalNote(fields.physicalNote);if(note&&role!=="owner")throw Error("Solo el propietario registra nota física.");
 return {...quote.payload,...(note?{p_physical_note:note}:{}),p_notes:String(fields.notes??"").trim(),p_expected_tariff:quote.quote.tariff_id,p_total:total,p_client:client||null,p_client_name:client?null:name,p_phone:client?null:phone||null,p_due:due,p_advance:advance,p_method:method};
}

export function quickOrderQuote(business,fields,role,calculated=null){
 const description=String(fields.notes??"").trim();if(!description||description.length>500)throw Error("Describe el trabajo (máximo 500 caracteres).");
 const total=parseMoney(String(fields.total??""));
 if(calculated&&calculated.quote.total_cents!==null&&Number(calculated.quote.total_cents)===total)return calculated;
 if(role!=="owner")throw Error("El empleado debe usar un precio calculado y autorizado.");
 return {payload:{p_business:business,p_product:"libre",p_variant:"standard",p_width:null,p_height:null,p_quantity:1},quote:{tariff_id:null,total_cents:null}};
}
export function previewBalance(total,advance){
 try{const amount=parseMoney(String(total)),raw=String(advance??"0").trim(),paid=raw===""||/^0(?:\.0{1,2})?$/.test(raw)?0:parseMoney(raw);if(paid>amount)return {error:"El anticipo supera el total."};return {balance:amount-paid};}catch{return {balance:null};}
}
