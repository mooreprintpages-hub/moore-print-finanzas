import {cacheRecord,cacheKey,searchCache} from "../domain/offline-cache.js";
import {seal,unseal,matchesVault} from "../domain/offline-vault.js";
import {putCacheBatch,cachePage} from "../data/offline-store.js";
import {clientPage,orderPage,getUser,membership} from "../data/client.js";
import {localDay} from "../domain/dashboard.js";
import {formatMXN} from "../domain/quote.js";
import {stageLabel} from "../domain/work-queue.js";
import {agendaMatch,planStage} from "../domain/offline-production.js";
import {offlineReceiptPanel} from "./receipt-view.js";
import {cachedReceipt} from "../domain/offline-receipt.js";
export function setupOfflineCache(getContext,getAccount,useClient,production,payments){
 const $=id=>document.getElementById(id),el=(tag,text="")=>{const x=document.createElement(tag);x.textContent=text;return x;};
 const kind=$("offline-cache-kind"),query=$("offline-cache-query"),list=$("offline-cache-list"),status=$("offline-cache-status"),download=$("offline-cache-download"),downloadMore=$("offline-cache-download-more"),more=$("offline-cache-more");const agenda=$("offline-agenda-filter");let generation=0,busy=false,localCursor=null,remoteCursor=null,remoteMore=false,remoteQuery="",remoteKind="",rows=[];
 const msg=t=>status.textContent=t;
 function reset(){generation++;busy=false;localCursor=null;remoteCursor=null;remoteMore=false;remoteQuery=remoteKind="";rows=[];list.replaceChildren();query.value="";kind.value="orders";agenda.value="";$("offline-agenda-filter-label").hidden=false;msg("");downloadMore.hidden=more.hidden=true;download.hidden=true;}
 function allowed(ctx){return ctx&&matchesVault(ctx.meta,getAccount())&&getUser()===ctx.meta.user;}
 function buttons(){kind.disabled=query.disabled=agenda.disabled=busy;download.hidden=!allowed(getContext());downloadMore.hidden=download.hidden||!remoteMore;for(const b of [download,downloadMore,more,$("offline-cache-find")])b.disabled=busy;}
 async function render(){const g=generation;list.replaceChildren();for(const r of rows){const card=el("article");card.className="product";if(r.kind==="clients"){card.append(el("h3",r.name),el("p",r.phone||"Sin teléfono"));const b=el("button","Usar en nuevo pedido");b.type="button";b.className="secondary";b.onclick=()=>{if(getContext()&&!busy)useClient(r);};card.append(b);}else{card.append(el("h3",r.client),el("p",r.folio),el("p",r.description),el("p","Entrega: "+r.due+" · "+stageLabel(r.stage)+(r.blocked?" · Detenido":"")),el("p","Total: "+formatMXN(r.total)+" · Saldo al descargar: "+formatMXN(r.balance)));}if(r.kind==="orders"&&r.physicalNote)card.append(el("p","Nota física: "+r.physicalNote));if(r.kind==="orders"){const queued=await production.pending(r.id);if(g!==generation||!getContext())return;if(queued)card.append(el("p","Cambio de producción pendiente"));else{try{const change=planStage(r),b=el("button","Avanzar a "+stageLabel(change.target));b.type="button";b.className="secondary";b.onclick=async()=>{if(busy)return;try{await production.queue(r);}catch(e){msg(e.message);}};card.append(b);}catch{if(r.stage!=="delivered"&&!r.blocked&&!r.updatedAt)card.append(el("p","Descarga nuevamente para poder avanzar."));}}}if(r.kind==="orders"){const pay=await payments.panel(r);if(g!==generation||!getContext())return;card.append(pay,offlineReceiptPanel(()=>cachedReceipt(r),()=>Boolean(getContext())));}const stamp=el("p","Copia del "+new Date(r.downloaded).toLocaleString("es-MX"));stamp.className="muted";card.append(stamp);list.append(card);}if(!rows.length)list.append(el("p","No hay coincidencias en las copias descargadas."));more.hidden=!localCursor;}
 async function read(append=false){const ctx=getContext();if(!ctx||busy)return;const g=generation;busy=true;buttons();try{const k=kind.value,q=query.value,group=agenda.value;if(!append){rows=[];localCursor=null;}const p=await searchCache(after=>cachePage(k,after),r=>unseal(ctx.key,ctx.scope,r.id,r.box),q,localCursor,50,r=>k!=="orders"||!group||agendaMatch(r,group,localDay(new Date())));if(g!==generation||!getContext())return;rows.push(...p.rows);localCursor=p.next;await render();msg("Solo se muestran copias locales; pueden estar desactualizadas.");}catch(e){if(g===generation)msg(e.message);}finally{if(g===generation){busy=false;buttons();}}}
 async function fetchPage(append=false){const ctx=getContext();if(!allowed(ctx)||busy)return;const g=generation;busy=true;buttons();try{
 if(await membership(ctx.meta.business)!=="owner"||getUser()!==ctx.meta.user)throw Error("Se requiere iniciar sesión como propietario.");
 const k=kind.value,q=query.value.trim(),same=append&&remoteKind===k&&remoteQuery===q,after=same?remoteCursor:null;
 const p=k==="clients"?await clientPage(ctx.meta.business,q,after):await orderPage(ctx.meta.business,q?"":"active",localDay(new Date()),q,after);
 if(g!==generation||!getContext())return;
 const downloaded=new Date().toISOString(),batch=[];for(const r of p.rows){const item=cacheRecord(k,r,downloaded),id=cacheKey(k,item.id);batch.push({id,box:await seal(ctx.key,ctx.scope,id,item)});}if(g!==generation||!getContext())return;
 await putCacheBatch(batch);if(g!==generation)return;
 remoteKind=k;remoteQuery=q;remoteCursor=k==="clients"?(p.rows.at(-1)?.id??null):p.next;remoteMore=k==="clients"?p.more:Boolean(p.next);msg(batch.length+" registros guardados. Las copias no son confirmaciones de cambios.");
 }catch(e){if(g===generation)msg(e.message);return;}finally{if(g===generation){busy=false;buttons();}}
 if(g===generation)await read(false);}
 kind.onchange=()=>{if(busy)return;$("offline-agenda-filter-label").hidden=kind.value!=="orders";remoteMore=false;remoteCursor=null;buttons();read();};
 agenda.onchange=()=>{if(!busy)read();};
 query.oninput=()=>{remoteMore=false;remoteCursor=null;buttons();};
 $("offline-cache-find").onclick=()=>read();more.onclick=()=>read(true);download.onclick=()=>fetchPage();downloadMore.onclick=()=>fetchPage(true);
 async function open(){reset();buttons();await read();}
 return {reset,open,refresh:()=>read()};
}
