
import test from "node:test";
import assert from "node:assert/strict";
import {createSyncEngine} from "../app/data/offline-sync-engine.js";
import {seal,unseal,offlineOrder,vaultScope} from "../app/domain/offline-vault.js";
import {planStage} from "../app/domain/offline-production.js";
import {planPayment} from "../app/domain/offline-payments.js";
const uuid=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0"),user=uuid(1),business=uuid(2),id=uuid(3);
async function fixture(){
 const key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]),scope=vaultScope(user,business),ctx={key,scope,meta:{user,business}},account={user,business,role:"owner"};
 const local={orders:new Map(),stages:new Map(),payments:new Map()},remote={orders:new Map(),payments:new Map()},cache=new Map();
 let owner=true,session=user,failOrder=false,failPayment=false,failStage=false;
 const row={request_id:id,folio:"MP-QA",client_name:"QA",description:"Tazas",due_date:"2026-12-16",stage:"design",updated_at:"2026-12-15T04:00:00Z",total_cents:45000,balance_cents:45000,blocked_reason:null};
 const deps={
  getUser:()=>session,membership:async()=>owner?"owner":null,
  getOfflineOrder:async id=>local.orders.get(id),putOfflineOrder:async r=>local.orders.set(r.id,r),removeOfflineOrder:async id=>local.orders.delete(id),
  getStage:async id=>local.stages.get(id),putStage:async r=>local.stages.set(r.id,r),finishStage:async(id,r)=>{cache.set(r.id,r);local.stages.delete(id);},
  getOfflinePayment:async id=>local.payments.get(id),finishOfflinePayment:async(id,r)=>{cache.set(r.id,r);local.payments.delete(id);},
  offlinePage:async()=>({rows:[...local.orders.values()],more:false}),stagePage:async()=>({rows:[...local.stages.values()],more:false}),
  newInternalOrder:async p=>{if(remote.orders.has(p.p_key)){assert.deepEqual(remote.orders.get(p.p_key).payload,p);return remote.orders.get(p.p_key).result;}const result={order_id:id,folio:"MP-QA"};remote.orders.set(p.p_key,{payload:structuredClone(p),result});if(failOrder){failOrder=false;throw Error("respuesta perdida");}return result;},
  orderById:async()=>({...row}),recordPayment:async(order,key,amount,method)=>{if(remote.payments.has(key))return remote.payments.get(key);if(amount>row.balance_cents)throw Error("sobrepago");const p={id:uuid(9),order_id:order,request_key:key,amount_cents:amount,method};remote.payments.set(key,p);row.balance_cents-=amount;if(failPayment){failPayment=false;throw Error("respuesta perdida");}return p;},
  advanceOrder:async(order,original,target,version)=>{assert.equal(row.stage,original);assert.equal(row.updated_at,version);row.stage=target;row.updated_at="2026-12-15T05:00:00Z";if(failStage){failStage=false;throw Error("respuesta perdida");}}
 };
 const engine=createSyncEngine(deps);
 return {ctx,account,engine,local,remote,cache,row,failOrder:()=>failOrder=true,failPayment:()=>failPayment=true,failStage:()=>failStage=true,revoke:()=>owner=false,expire:()=>session=null};
}
test("pedido confirmado con respuesta perdida: conserva payload y reintenta sin duplicarlo",async()=>{const f=await fixture(),r=offlineOrder(business,{clientName:"QA",notes:"Tazas",total:"450",due:"2026-12-16",advance:"100",method:"cash"},()=>id);f.local.orders.set(id,{id,box:await seal(f.ctx.key,f.ctx.scope,id,r)});f.failOrder();await assert.rejects(f.engine.syncOrder(f.ctx,id,null,()=>true));assert.equal(f.remote.orders.size,1);const pending=await unseal(f.ctx.key,f.ctx.scope,id,f.local.orders.get(id).box);assert.equal(pending.attempt.p_advance,10000);await f.engine.syncOrder(f.ctx,id,uuid(8),()=>true);assert.equal(f.remote.orders.size,1);assert.equal(f.local.orders.size,0);});
test("pago liquidado con respuesta perdida: mismo UUID incluso saldo cero",async()=>{const f=await fixture(),r=planPayment({kind:"orders",id,balance:45000,client:"QA"},"450","cash",()=>uuid(7));f.local.payments.set(id,{id,box:await seal(f.ctx.key,f.ctx.scope,"payment:"+id,r)});f.failPayment();await assert.rejects(f.engine.syncPayment(f.ctx,id,()=>true));assert.equal(f.row.balance_cents,0);assert.equal(f.local.payments.size,1);await f.engine.syncPayment(f.ctx,id,()=>true);assert.equal(f.remote.payments.size,1);assert.equal(f.local.payments.size,0);assert.equal(f.cache.size,1);});
test("producción: un envío perdido no avanza dos veces; conflicto no sobrescribe",async()=>{const f=await fixture(),change=planStage({kind:"orders",id,stage:"design",updatedAt:f.row.updated_at,blocked:false});f.local.stages.set(id,{id,box:await seal(f.ctx.key,f.ctx.scope,"stage:"+id,change)});f.failStage();await assert.rejects(f.engine.syncStage(f.ctx,id,()=>true));assert.equal(f.row.stage,"approved");assert.equal(await f.engine.syncStage(f.ctx,id,()=>true),"sent");assert.equal(f.row.stage,"approved");assert.equal(f.local.stages.size,0);f.row.stage="production";f.local.stages.set(id,{id,box:await seal(f.ctx.key,f.ctx.scope,"stage:"+id,change)});assert.equal(await f.engine.syncStage(f.ctx,id,()=>true),"review");assert.equal(f.row.stage,"production");assert.equal(f.local.stages.size,1);});
test("sin sesión o membresía vigente no autoriza; cancelación conserva registro",async()=>{const f=await fixture();f.revoke();await assert.rejects(f.engine.authorizeSync(f.ctx,()=>f.account,()=>true));f.expire();assert.equal(f.engine.syncAllowed(f.ctx,f.account),false);const r=offlineOrder(business,{clientName:"QA",notes:"Tazas",total:"450",due:"2026-12-16"},()=>id);f.local.orders.set(id,{id,box:await seal(f.ctx.key,f.ctx.scope,id,r)});assert.equal(await f.engine.syncOrder(f.ctx,id,null,()=>false),null);assert.equal(f.local.orders.size,1);assert.equal(f.remote.orders.size,0);});
