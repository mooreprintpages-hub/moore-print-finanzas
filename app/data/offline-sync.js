import {unseal,seal,freezeOrder,matchesVault} from "../domain/offline-vault.js";
import {automaticOrderReady,walkQueue} from "../domain/offline-sync.js";
import {stageDecision} from "../domain/offline-production.js";
import {cacheKey,cacheRecord} from "../domain/offline-cache.js";
import {getOfflineOrder,putOfflineOrder,removeOfflineOrder,offlinePage,getStage,putStage,stagePage,finishStage} from "./offline-store.js";
import {getUser,membership,newInternalOrder,orderById,advanceOrder} from "./client.js";
const stageId=id=>"stage:"+id;
export function syncAllowed(ctx,account){return Boolean(ctx&&matchesVault(ctx.meta,account)&&getUser()===ctx.meta.user);}
export async function authorizeSync(ctx,account,active){if(!active()||!syncAllowed(ctx,account())||await membership(ctx.meta.business)!=="owner"||!active()||!syncAllowed(ctx,account()))throw Error("Inicia sesión como propietario para sincronizar.");}
export async function syncOrder(ctx,id,client,active){const row=await getOfflineOrder(id);if(!row)throw Error("El pedido ya no está pendiente.");const record=await unseal(ctx.key,ctx.scope,id,row.box);if(!active())return null;const attempt=freezeOrder(record,client);if(attempt.p_business!==ctx.meta.business||attempt.p_key!==id||attempt.p_advance!==0||attempt.p_method!==null)throw Error("Pedido local inválido.");record.attempt=attempt;await putOfflineOrder({id,box:await seal(ctx.key,ctx.scope,id,record)});if(!active())return null;const result=await newInternalOrder(attempt);await removeOfflineOrder(id);return result;}
async function saveCurrent(ctx,id,current){const item=cacheRecord("orders",current),key=cacheKey("orders",id);await finishStage(id,{id:key,box:await seal(ctx.key,ctx.scope,key,item)});}
export async function syncStage(ctx,id,active,resolveConflict=()=>false){
 const row=await getStage(id);if(!row)return "sent";const change=await unseal(ctx.key,ctx.scope,stageId(id),row.box);let current=await orderById(ctx.meta.business,id);const decision=stageDecision(change,current);if(!active())return "stop";
 if(decision==="conflict"){if(!current||!resolveConflict(current))return "review";await saveCurrent(ctx,id,current);return "discarded";}
 if(decision==="satisfied"){await saveCurrent(ctx,id,current);return "sent";}
 change.attempted=true;await putStage({id,box:await seal(ctx.key,ctx.scope,stageId(id),change)});if(!active())return "stop";await advanceOrder(id,change.original,change.target,change.updatedAt);current=await orderById(ctx.meta.business,id);if(!current||current.stage!==change.target)throw Error("No se confirmó la etapa final.");await saveCurrent(ctx,id,current);return "sent";
}
export async function syncReady(ctx,account,active){
 await authorizeSync(ctx,account,active);const guard=()=>active()&&syncAllowed(ctx,account());const errors=[];
 async function visit(fn){try{return await fn();}catch(e){errors.push(e.message);return e.status===400||e.status===409||e.status===422?"review":"stop";}}
 const orders=await walkQueue(offlinePage,r=>unseal(ctx.key,ctx.scope,r.id,r.box),record=>automaticOrderReady(record)?visit(async()=>await syncOrder(ctx,record.id,null,guard)?"sent":"stop"):"review",guard);
 if(orders.stopped||!guard())return {...orders,errors};
 const stages=await walkQueue(stagePage,r=>unseal(ctx.key,ctx.scope,stageId(r.id),r.box),record=>visit(()=>syncStage(ctx,record.id,guard)),guard);
 return {sent:orders.sent+stages.sent,review:orders.review+stages.review,stopped:stages.stopped,errors};
}
