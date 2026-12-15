import {planStage} from "../domain/offline-production.js";
import {seal,unseal,matchesVault} from "../domain/offline-vault.js";
import {addStage,getStage,countStages,stagePage} from "../data/offline-store.js";
import {getUser} from "../data/client.js";
import {stageLabel} from "../domain/work-queue.js";
import {authorizeSync,syncStage} from "../data/offline-sync.js";
const boxId=id=>"stage:"+id;
export function setupOfflineProduction(context,account,onSynced,onChange,gate){
 const $=id=>document.getElementById(id),el=(tag,text="")=>{const x=document.createElement(tag);x.textContent=text;return x;};const root=$("offline-stages-list"),status=$("offline-stages-status"),more=$("offline-stages-more");let generation=0,busy=false,cursor=null,rows=[];
 const msg=t=>status.textContent=t,allowed=ctx=>ctx&&matchesVault(ctx.meta,account())&&getUser()===ctx.meta.user;
 function reset(){generation++;busy=false;cursor=null;rows=[];root.replaceChildren();more.hidden=true;msg("");$("offline-stages-count").textContent="";}
 async function read(append=false){const ctx=context();if(!ctx)return;const g=generation;if(!append){cursor=null;rows=[];}const p=await stagePage(cursor),items=[];for(const row of p.rows)items.push(await unseal(ctx.key,ctx.scope,boxId(row.id),row.box));const count=await countStages();if(g!==generation||!context())return;rows.push(...items);cursor=p.rows.at(-1)?.id??cursor;more.hidden=!p.more;$("offline-stages-count").textContent=count+" cambios de producción pendientes";render();}
 function render(){root.replaceChildren();for(const change of rows){const card=el("article");card.className="product";card.append(el("h3",change.snapshot.client),el("p",change.snapshot.folio),el("p",stageLabel(change.original)+" → "+stageLabel(change.target)),el("p","Cambio local · "+(change.attempted?"envío sin confirmar":"pendiente")));const b=el("button","Sincronizar cambio");b.type="button";b.className="primary";b.hidden=!allowed(context());b.disabled=busy;b.onclick=()=>sync(change.id);card.append(b);root.append(card);}if(!rows.length)root.append(el("p","No hay cambios pendientes."));}
 async function pending(id){return Boolean(await getStage(id));}
 async function queue(row){const ctx=context();if(!ctx||busy||gate.busy())return;const g=generation;busy=true;try{const change=planStage(row);if(await pending(row.id))throw Error("Ya hay un cambio pendiente para este pedido.");await addStage({id:row.id,box:await seal(ctx.key,ctx.scope,boxId(row.id),change)});if(g!==generation)return;await read();msg("Cambio guardado en este celular. Aún no modifica Supabase.");onChange();}finally{if(g===generation){busy=false;render();}}}
 async function sync(id){const ctx=context();if(!allowed(ctx)||busy||gate.busy())return;const g=generation;busy=true;render();try{await gate.run(async()=>{const active=()=>g===generation&&allowed(context());await authorizeSync(ctx,account,active);const result=await syncStage(ctx,id,active,current=>confirm("El pedido cambió en el servidor ("+stageLabel(current.stage)+"). ¿Descartar únicamente el cambio local y actualizar la copia?"));if(g!==generation)return;if(result==="sent"){msg("Etapa confirmada en servidor.");onSynced();}else if(result==="discarded")msg("Cambio local descartado; copia actualizada.");else msg("Conflicto o interrupción: cambio local conservado.");await read();onChange();});}catch(e){if(g===generation){msg("Cambio conservado. "+e.message);await read().catch(()=>{});}}finally{if(g===generation){busy=false;render();}}}
 more.onclick=()=>{if(!busy)read(true).catch(e=>msg(e.message));};
 return {reset,open:()=>read(),queue,pending};
}
