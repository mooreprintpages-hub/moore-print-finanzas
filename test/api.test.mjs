import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import {createDB} from './sqlite-adapter.mjs';
const fixture={product:'lona',width:200,length:100,unit:'cm',quantity:3,customerName:'Ficticio',dueDate:'2027-01-10',finish:'Ojillos'};
function client(){
 const DB=createDB();
 return async (path,{body,user='duena-A',headers={}}={})=>{
  const h=new Headers(headers);if(user)h.set('oai-authenticated-user-id',user);
  if(body)h.set('Content-Type','application/json');
  const response=await worker.fetch(new Request('https://demo.example'+path,{headers:h,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined}),{DB});
  return [response.status,await response.json()];
 };
}
test('sin acceso anónimo; el folio queda en su espacio y no se duplica al reintentar',async()=>{
 const req=client();assert.equal((await req('/api/admin/orders?role=owner',{user:null}))[0],401);
 const body={...fixture,requestKey:crypto.randomUUID()};
 const [code,data]=await req('/api/requests',{body});assert.equal(code,201);
 assert.equal((await req('/api/requests',{body}))[1].folio,data.folio);
 const [status,found]=await req('/api/admin/orders?role=owner');assert.equal(status,200);
 assert.equal(found.orders.length,1);assert.equal(found.orders[0].folio,data.folio);
 assert.equal(found.orders[0].finish,'Ojillos');
 assert.deepEqual((await req('/api/admin/orders?role=owner',{user:'duena-B'}))[1].orders,[]);
 const other=await req('/api/admin/orders/'+data.folio,{user:'duena-B',body:{role:'owner',action:'quote',version:1}});
 assert.equal(other[0],404);
});
test('lona y tazas, rol, saldo, versión y tarifa histórica',async()=>{
 const req=client();
 const estimate=(await req('/api/estimate',{body:fixture}))[1];assert.equal(estimate.totalCents,51000);
 const [e,t]=await req('/api/estimate',{body:{...fixture,product:'tazas'}});assert.equal(e,200);assert.equal(t.totalCents,null);
 const [_,created]=await req('/api/requests',{body:{...fixture,requestKey:crypto.randomUUID()}});
 const path='/api/admin/orders/'+created.folio;
 async function send(fields,expected=200){
   const [code,data]=await req(path,{body:{role:'owner',...fields}});
   assert.equal(code,expected,JSON.stringify(data));return data.order;
 }
 await send({role:'employee',action:'quote',version:1},403);
 let p=await send({action:'quote',version:1});assert.equal(p.quote.totalCents,51000);
 assert.equal((await req('/api/admin/rate',{body:{role:'employee',sampleRateCents:9300}}))[0],403);
 assert.equal((await req('/api/admin/rate',{body:{role:'owner',sampleRateCents:9300}}))[0],200);
 const emp=(await req('/api/admin/orders?role=employee'))[1].orders[0];
 assert.equal(emp.quote.sampleRateCents,undefined);assert.equal(emp.quote.totalCents,51000);
 await send({action:'advance',status:'confirmada',version:1},409);
 p=await send({action:'advance',status:'confirmada',version:p.version});
 p=await send({action:'payment',amountCents:20000,version:p.version});assert.equal(p.outstandingCents,31000);
 p=await send({action:'advance',status:'diseno',version:p.version});
 await send({action:'advance',status:'produccion',version:p.version},400);
 p=await send({action:'approveArt',version:p.version});
 for(const status of ['produccion','lista','entregada'])p=await send({action:'advance',status,version:p.version});
 assert.equal(p.status,'entregada');assert.equal(p.outstandingCents,31000);
 const cup=(await req('/api/requests',{body:{...fixture,product:'tazas',requestKey:crypto.randomUUID()}}))[1];
 const manual=(await req('/api/admin/orders/'+cup.folio,{body:{role:'owner',action:'quote',version:1,amountCents:45000}}))[1];
 assert.equal(manual.order.quote.totalCents,45000);
});
