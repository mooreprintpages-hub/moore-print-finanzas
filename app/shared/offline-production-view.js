import {planStage,stageDecision} from "../domain/offline-production.js";
import {cacheRecord,cacheKey} from "../domain/offline-cache.js";
import {seal,unseal,matchesVault} from "../domain/offline-vault.js";
import {addStage,getStage,putStage,countStages,stagePage,finishStage} from "../data/offline-store.js";
import {getUser,membership,orderById,advanceOrder} from "../data/client.js";
import {stageLabel} from "../domain/work-queue.js";
const boxId=id=>"stage:"+id;
export function setupOfflineProduction(context,account,onSynced,onChange){
 const $=id=>document.getElementById(id),el=(tag,text="")=>{const x=document.createElement(tag);x.textContent=text;return x;};const root=$("offline-stages-list"),status=$("offline-stages-status"),more=$("offline-stages-more");let generation=0,busy=false,cursor=null,rows=[];
 const msg=t=>status.textContent=t,allowed=ctx=>ctx&&matchesVault(ctx.meta,account())&&getUser()===ctx.meta.user;
 function reset(){generation++;busy=false;cursor=null;rows=[];root.replaceChildren();more.hidden=true;msg("");$("offline-stages-count").textContent="";}
 async function read(append=false){const ctx=context();if(!ctx)return;const g=generation;if(!append){cursor=null;rows=[];}const p=await stagePage(cursor),items=[];for(const row of p.rows)items.push(await unseal(ctx.key,ctx.scope,boxId(row.id),row.box));const count=await countStages();if(g!==generation||!context())return;rows.push(...items);cursor=p.rows.at(-1)?.id??cursor;more.hidden=!p.more;$("offline-stages-count").textContent=count+" cambios de producción pendientes";render();}
 function render(){root.replaceChildren();for(const change of rows){const card=el("article");card.className="product";card.append(el("h3",change.snapshot.client),el("p",change.snapshot.folio),el("p",stageLabel(change.original)+" → "+stageLabel(change.target)),el("p","Cambio local · "+(change.attempted?"envío sin confirmar":"pendiente")));const b=el("button","Sincronizar cambio");b.type="button";b.className="primary";b.hidden=!allowed(context());b.disabled=busy;b.onclick=()=>sync(change.id);card.append(b);root.append(card);}if(!rows.length)root.append(el("p","No hay cambios pendientes."));}
 async function pending(id){return Boolean(await getStage(id));}
 async function queue(row){const ctx=context();if(!ctx||busy)return;const g=generation;busy=true;try{const change=planStage(row);if(await pending(row.id))throw Error("Ya hay un cambio pendiente para este pedido.");await addStage({id:row.id,box:await seal(ctx.key,ctx.scope,boxId(row.id),change)});if(g!==generation)return;await read();msg("Cambio guardado en este celular. Aún no modifica Supabase.");onChange();}finally{if(g===generation){busy=false;render();}}}
 async function saveCurrent(ctx,change,current){let cached=null;if(current){const item=cacheRecord("orders",current),id=cacheKey("orders",item.id);cached={id,box:await seal(ctx.key,ctx.scope,id,item)};}await finishStage(change.id,cached);}
 async function sync(id){const ctx=context();if(!allowed(ctx)||busy)return;const g=generation;busy=true;render();try{
 if(await membership(ctx.meta.business)!=="owner"||getUser()!==ctx.meta.user)throw Error("Se requiere autorización actual del propietario.");
 const saved=await getStage(id);if(!saved)throw Error("Cambio no disponible.");const change=await unseal(ctx.key,ctx.scope,boxId(id),saved.box);let current=await orderById(ctx.meta.business,id);const decision=stageDecision(change,current);
 if(g!==generation||!allowed(context()))return;
 if(decision==="conflict"){const stage=current?stageLabel(current.stage):"No disponible";if(!current){msg("No se pudo consultar el pedido. Conservamos el cambio.");return;}if(!confirm("El pedido cambió en el servidor ("+stage+"). ¿Descartar únicamente el cambio local y actualizar la copia?")){msg("Conflicto: cambio local conservado.");return;}await saveCurrent(ctx,change,current);msg("Cambio local descartado; copia actualizada.");}
 else if(decision==="satisfied"){await saveCurrent(ctx,change,current);msg("El servidor ya tiene la etapa solicitada.");onSynced();}
 else{change.attempted=true;await putStage({id,box:await seal(ctx.key,ctx.scope,boxId(id),change)});if(g!==generation||!allowed(context()))return;await advanceOrder(id,change.original,change.target,change.updatedAt);current=await orderById(ctx.meta.business,id);if(!current||current.stage!==change.target)throw Error("No se pudo confirmar la etapa final.");await saveCurrent(ctx,change,current);msg("Etapa sincronizada.");onSynced();}
 if(g===generation){await read();onChange();}
 }catch(e){if(g===generation){msg("Cambio conservado. "+e.message);await read().catch(()=>{});}}finally{if(g===generation){busy=false;render();}}}
 more.onclick=()=>{if(!busy)read(true).catch(e=>msg(e.message));};
 return {reset,open:()=>read(),queue,pending};
}
