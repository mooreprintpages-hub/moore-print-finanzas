import {collectWorkPages} from "../domain/work-queue.js";
import {searchFilter,readPage,pageSize} from "../domain/paging.js";
import {nextOrderPage,validateDashboard} from "../domain/order-pages.js";
// Test project only. Publishable key is supplied at build/runtime; never use a secret.
const origin="https://lpbtxosivhhdunyaqosl.supabase.co";
let key,session=null;
const storageKey=()=>"mp2-admin-session";
function clearSession(){session=null;try{sessionStorage.removeItem(storageKey());}catch{}}
function saveSession(){try{sessionStorage.setItem(storageKey(),JSON.stringify(session));}catch{}}
export async function initialize(){
 const response=await fetch(new URL("../config/runtime.json",import.meta.url),{cache:"no-store"});
 if(!response.ok)throw Error("Entorno de pruebas sin configurar.");
 const config=await response.json();
 if(config.url!==origin||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(config.key))throw Error("Configuración de pruebas inválida.");
 key=config.key;
}
async function call(path,{method="GET",body,prefer}={}){
 if(!key)throw Error("Entorno de pruebas sin configurar.");
 if(session&&Date.now()>=session.expires){clearSession();throw Error("Sesión vencida. Inicia sesión de nuevo.");}
 const headers={apikey:key,Accept:"application/json"};
 if(session)headers.Authorization="Bearer "+session.access;
 if(body!==undefined)headers["Content-Type"]="application/json";
 if(prefer)headers.Prefer=prefer;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 let response;try{response=await fetch(origin+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),cache:"no-store",signal:controller.signal});}catch(e){if(controller.signal.aborted)throw Error("La conexión no confirmó la operación. Conserva el intento y vuelve a intentar.");throw e;}finally{clearTimeout(timer);}
 if(!response.ok){const error=Error(response.status===401||response.status===403?"Acceso no autorizado.":"No se pudo completar la operación ("+response.status+").");error.status=response.status;throw error;}
 return response.status===204?null:response.json();
}
export async function login(email,password){
 clearSession();
 const data=await call("/auth/v1/token?grant_type=password",{method:"POST",body:{email,password}});
 if(!data.access_token||!data.user?.id)throw Error("Inicio de sesión inválido.");
 session={access:data.access_token,userId:data.user.id,expires:Date.now()+data.expires_in*1000};saveSession();return session.userId;
}
export async function restoreSession(){try{const saved=JSON.parse(sessionStorage.getItem(storageKey())??"null");if(!saved||typeof saved.access!=="string"||typeof saved.userId!=="string"||!Number.isFinite(saved.expires)||saved.expires<=Date.now()){clearSession();return null;}session=saved;const u=await call("/auth/v1/user");if(u.id!==saved.userId)throw Error("Invalid session");return saved.userId;}catch{clearSession();return null;}}
export async function logout(){try{if(session)await call("/auth/v1/logout?scope=local",{method:"POST"});}finally{clearSession();}}
export function getUser(){if(session&&Date.now()>=session.expires){clearSession();return null;}return session?.userId??null;}
export async function business(){const rows=await call("/rest/v1/mp2_businesses?code=eq.moore-print&select=id");if(rows.length!==1)throw Error("Negocio no disponible.");return rows[0].id;}
export function catalog(id){return call("/rest/v1/mp2_catalog?business_id=eq."+encodeURIComponent(id)+"&select=product_id,name,category&order=name");}
export function tariffs(id){return call("/rest/v1/mp2_tariffs?business_id=eq."+encodeURIComponent(id)+"&active=eq.true&select=id,product_id,variant_id,rate_cents");}
export async function membership(id){const user=getUser();if(!user)return null;const rows=await call("/rest/v1/mp2_memberships?business_id=eq."+encodeURIComponent(id)+"&user_id=eq."+encodeURIComponent(user)+"&select=role");return getUser()===user&&rows.length===1?rows[0].role:null;}




export async function clientPage(id,query="",cursor=null){const base="/rest/v1/mp2_clients?business_id=eq."+encodeURIComponent(id)+"&select=id,name,phone&order=id.asc&limit="+(pageSize+1);return readPage(await call(base+searchFilter(["name","phone"],query)+(cursor?"&id=gt."+encodeURIComponent(cursor):"")));}
export async function clientById(bid,id){const rows=await call("/rest/v1/mp2_clients?business_id=eq."+encodeURIComponent(bid)+"&id=eq."+encodeURIComponent(id)+"&select=id,name,phone");return rows[0]??null;}
export async function createClient(id,name,phone){const rows=await call("/rest/v1/mp2_clients",{method:"POST",body:{business_id:id,name,phone:phone||null},prefer:"return=representation"});return rows[0];}
export async function orderReferencePage(id,query="",cursor=null){const base="/rest/v1/mp2_order_summary?business_id=eq."+encodeURIComponent(id)+"&select=request_id,folio,client_name&order=request_id.asc&limit="+(pageSize+1);return readPage(await call(base+searchFilter(["folio","client_name"],query)+(cursor?"&request_id=gt."+encodeURIComponent(cursor):"")));}

export function recordPayment(orderId,key,amount,method){return call("/rest/v1/rpc/mp2_record_payment",{method:"POST",body:{p_order:orderId,p_key:key,p_amount:amount,p_method:method}});}
export async function advanceOrder(id,stage,next,updatedAt){const rows=await call("/rest/v1/mp2_orders?request_id=eq."+encodeURIComponent(id)+"&stage=eq."+encodeURIComponent(stage)+(updatedAt?"&updated_at=eq."+encodeURIComponent(updatedAt):""),{method:"PATCH",body:{stage:next},prefer:"return=representation"});if(rows.length!==1)throw Error("El pedido cambió; actualiza la bandeja.");return rows[0];}

const financeTables=Object.freeze({suppliers:"mp2_suppliers",materials:"mp2_materials",purchases:"mp2_purchases",usage:"mp2_material_usage",expenses:"mp2_expenses",lots:"mp2_lot_balance",flow:"mp2_finance_flow",margins:"mp2_order_margin"});
export function financeList(type,bid){const table=financeTables[type];if(!table)throw Error("Recurso inválido.");const order=type==="suppliers"||type==="materials"?"&order=name":type==="lots"?"&order=created_at.desc":"";return call("/rest/v1/"+table+"?business_id=eq."+encodeURIComponent(bid)+"&select=*"+order+"&limit=200");}
export async function financeInsert(type,body){const table=financeTables[type];if(!["suppliers","materials","purchases","usage","expenses"].includes(type))throw Error("Recurso inválido.");const hasKey=Boolean(body.request_key);const rows=await call("/rest/v1/"+table+(hasKey?"?on_conflict=business_id,request_key":""),{method:"POST",body,prefer:hasKey?"resolution=ignore-duplicates,return=representation":"return=representation"});if(rows.length===1)return rows[0];if(!hasKey)throw Error("No se confirmó el registro.");const existing=await call("/rest/v1/"+table+"?business_id=eq."+encodeURIComponent(body.business_id)+"&request_key=eq."+encodeURIComponent(body.request_key)+"&select=*");if(existing.length!==1||Object.entries(body).some(([key,value])=>String(existing[0][key])!==String(value)))throw Error("No se pudo confirmar el movimiento; revisa el historial.");return existing[0];}

export function variants(id){return call("/rest/v1/mp2_variants?business_id=eq."+encodeURIComponent(id)+"&select=product_id,variant_id,label,pricing_mode,round_cents&order=variant_id");}
export async function quoteVariant(payload){const rows=await call("/rest/v1/rpc/mp2_quote_variant",{method:"POST",body:payload});if(!Array.isArray(rows)||rows.length!==1)throw Error("Cotización no disponible.");return rows[0];}
export function setTariff(bid,product,variant,rate){return call("/rest/v1/rpc/mp2_set_variant_tariff",{method:"POST",body:{p_business:bid,p_product:product,p_variant:variant,p_rate:rate}});}



export async function newInternalOrder(body){const rows=await call(body.p_physical_note?"/rest/v1/rpc/mp2_new_internal_order_with_note":"/rest/v1/rpc/mp2_new_internal_order",{method:"POST",body});if(!Array.isArray(rows)||rows.length!==1||!rows[0].folio)throw Error("No se confirmó el pedido.");return rows[0];}

export async function dashboardSummary(id,today){const rows=await call("/rest/v1/rpc/mp2_dashboard_summary",{method:"POST",body:{p_business:id,p_today:today}});return validateDashboard(rows[0]);}
export function orderPage(id,filter,today,query="",cursor=null){const base="/rest/v1/mp2_order_summary?business_id=eq."+encodeURIComponent(id)+"&select=*";return nextOrderPage(suffix=>call(base+suffix),filter,today,query,cursor);}

export async function updateWork(order,changes){const rows=await call("/rest/v1/mp2_orders?request_id=eq."+encodeURIComponent(order.request_id)+"&updated_at=eq."+encodeURIComponent(order.updated_at),{method:"PATCH",body:changes,prefer:"return=representation"});if(rows.length!==1)throw Error("El pedido cambió en otro dispositivo. Actualiza antes de guardar.");return rows[0];}
export function orderHistory(id){return call("/rest/v1/mp2_order_events?order_id=eq."+encodeURIComponent(id)+"&select=id,action,before_state,after_state,created_at&order=id.desc&limit=50");}

export async function paymentHistory(orderId){const base="/rest/v1/mp2_payments?order_id=eq."+encodeURIComponent(orderId)+"&select=id,order_id,amount_cents,method,created_at&order=id.asc";const rows=await collectWorkPages((cursor,limit)=>call(base+"&limit="+limit+(cursor?"&id=gt."+encodeURIComponent(cursor):"")),200,"id");return rows.sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))||String(b.id).localeCompare(String(a.id)));}

export async function orderById(bid,id){const rows=await call("/rest/v1/mp2_order_summary?business_id=eq."+encodeURIComponent(bid)+"&request_id=eq."+encodeURIComponent(id)+"&select=*");return rows[0]??null;}
