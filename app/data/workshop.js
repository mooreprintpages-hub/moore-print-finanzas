import {call,getUser} from "./client.js";
import {readPage,pageSize,searchFilter} from "../domain/paging.js";
import {collectWorkPages} from "../domain/work-queue.js";

const tables={
  suppliers:["suppliers","id,name,contact,location"],
  materials:["stock","id,name,unit,reorder_at,remaining"],
  lots:["lot_balance","id,material_name,supplier_name,unit,quantity,cost_cents,remaining_quantity,remaining_cost_cents,created_at"],
  expenses:["expenses","id,description,category,amount_cents,method,fixed,created_at"],
  flow:["finance_flow","method,received_cents,purchases_cents,expenses_cents,net_flow_cents,personal_cents,equipment_cents"],
  margins:["cost_review","estimated_cents,supplier_name,request_id,folio,product_id,total_cents,material_cost_cents,direct_expense_cents,contribution_cents"],
  pending:["pending_dues","id,description,due_date,amount_cents,supplier_name"],
  counts:["counts","id,created_at,opening_cents,expected_cents,counted_cents"],
  service_log:["service_log","id,created_at,machine,description,next_date"],
  offers:["offers","mp2_suppliers(name),id,product,supplier_id,basis,rate_cents,created_at,notes,available,pack_size,sheet_width,sheet_height,lead_days,freight_cents,transit_cents,quality,reliability,waste,discount,break_milli,minimum_milli"],
  current:["current_offers","*"],
  proposals:["estimate_history","id,created_at,quantity,cost_cents,sale_cents,description,choice,product,supplier_name,order_id,folio,breakdown"]
};
const enc=encodeURIComponent;
const base=(name,bid)=>"/rest/v1/mp2_"+name+"?business_id=eq."+enc(bid);
export async function financePage(type,bid,cursor=null,search="") {
  const [table,columns]=tables[type];
  const key=type==="margins"?"request_id":"id";
  const dated=["expenses","counts","service_log","lots","proposals"].includes(type);
  const sort=dated?"created_at":type==="pending"?"due_date":null;
  const desc=dated||type==="offers"||type==="current";
  const direction=desc?".desc":".asc",op=desc?"lt.":"gt.";
  let path=base(table,bid)+"&select="+columns;
  if(type==="flow")return readPage(await call(path));
  path+="&order="+(sort?sort+direction+",":"")+key+direction+"&limit="+(pageSize+1);
  if(cursor){
    if(sort)path+="&or="+enc("("+sort+"."+op+cursor[sort]+",and("+sort+".eq."+cursor[sort]+","+key+"."+op+cursor[key]+"))");
    else path+="&"+key+"="+op+enc(cursor[key]);
  }
  if(search&&["current","offers"].includes(type))path+=searchFilter(["product"],search);
  return readPage(await call(path));
}
export function forProduct(bid,product) {
  const path=base("current_offers",bid)+"&product=eq."+enc(product)+"&select=*&order=id.asc";
  return collectWorkPages((cursor,size)=>call(path+"&limit="+size+(cursor?"&id=gt."+enc(cursor):"")),100,"id");
}
export function minimumStock(bid,id,reorder_at) {
  return call(base("materials",bid)+"&id=eq."+enc(id),{
    method:"PATCH",body:{reorder_at},prefer:"return=representation"
  }).then(rows=>{if(rows.length!==1)throw Error("No se pudo actualizar el mínimo.");});
}
const rpc=(name,body)=>call("/rest/v1/rpc/mp2_"+name,{method:"POST",body});
export const dailyBrief=(p_business,p_today)=>rpc("brief",{p_business,p_today});
export const periodReport=(p_business,{from,until})=>rpc("period",{p_business,p_from:from,p_until:until});

export const demand=(p_business,p_year)=>rpc("demand",{p_business,p_year});
export function sameValue(actual,expected){
  if(actual===expected)return true;
  if(!actual||!expected||typeof actual!=="object"||typeof expected!=="object"||Array.isArray(actual)!==Array.isArray(expected))return false;
  return Object.keys(actual).length===Object.keys(expected).length&&
    Object.keys(expected).every(k=>Object.hasOwn(actual,k)&&sameValue(actual[k],expected[k]));
}
export async function addRecord(type,bid,fields) {
  const user=getUser();
  if(!user||!bid)throw Error("Inicia sesión de nuevo.");
  const keyed=["purchases","usage","expenses","offers","payables","counts","service_log","estimates","targets"].includes(type);
  if(!keyed&&!["materials","suppliers"].includes(type))throw Error("Registro no permitido.");
  const table=type==="usage"?"material_usage":type;
  const body={business_id:bid,...fields};
  const path="/rest/v1/mp2_"+table;
  const insert={method:"POST",body,prefer:"return=representation"};
  if(!keyed)return (await call(path,insert))[0];
  const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(body)));
  if(user!==getUser())throw Error("La sesión cambió.");
  const digest=Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,"0")).join("");
  const sk="mp2-fin:"+user+":"+type+":"+digest;
  body.request_key=sessionStorage.getItem(sk)||crypto.randomUUID();
  sessionStorage.setItem(sk,body.request_key);
  insert.prefer="resolution=ignore-duplicates,return=representation";
  let rows=await call(path+"?on_conflict=business_id,request_key",insert);
  if(!rows.length)rows=await call(base(table,bid)+"&request_key=eq."+enc(body.request_key)+"&select=*");
  if(rows.length!==1||Object.entries(body).some(([k,v])=>!sameValue(rows[0][k],v)))
    throw Error("No se pudo comprobar el registro. Revisa el historial antes de repetirlo.");
  sessionStorage.removeItem(sk);
  return rows[0];
}
