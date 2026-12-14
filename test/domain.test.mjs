import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequest,createQuote,advanceStatus,approveArt,recordPayment,outstandingCents,DomainError} from '../src/domain.mjs';
const lona=(o={})=>createRequest({product:'lona',width:'200',length:'100',unit:'cm',quantity:1,customerName:'Ejemplo',...o});
const rejects=(f,code)=>assert.throws(f,e=>e instanceof DomainError&&e.code===code);
test('mismo cálculo en cm y m; redondeo por pieza',()=>{
 assert.equal(createQuote(lona()).quote.totalCents,17000);
 assert.equal(createQuote(lona({width:2,length:1,unit:'m'})).quote.totalCents,17000);
 assert.equal(createQuote(lona({width:1.21,length:1,unit:'m',quantity:3})).quote.totalCents,31500);
});
test('rechaza medidas y cantidades inválidas',()=>{
 for(const width of [0,-1,NaN,Infinity,'1e3','0.01','2001',' ',[],true])rejects(()=>lona({width}),'invalid_dimension');
 for(const quantity of [0,-1,1.5,501,'1.5','1e1',true])rejects(()=>lona({quantity}),'invalid_quantity');
 rejects(()=>lona({unit:'in'}),'invalid_unit');rejects(()=>lona({dueDate:'2026-02-30'}),'invalid_date');
});
test('tazas sin precio automático y precio histórico inmutable',()=>{
 const r=createRequest({product:'tazas',quantity:3,customerName:'Ejemplo',status:'entregada',quote:{totalCents:1}});
 assert.equal(r.status,'solicitud');assert.equal(r.quote,null);rejects(()=>createQuote(r),'manual_price_required');
 const q=createQuote(r,{manualTotalCents:40000});assert.equal(q.quote.totalCents,40000);
 rejects(()=>createQuote(q,{manualTotalCents:1}),'invalid_transition');
});
test('control de arte, secuencia, sobrepago y saldo',()=>{
 const q=createQuote(lona());rejects(()=>advanceStatus(q,'lista'),'invalid_transition');
 rejects(()=>recordPayment(q,1),'invalid_transition');
 let o=advanceStatus(q,'confirmada');rejects(()=>recordPayment(o,17001),'overpayment');
 o=recordPayment(o,7000);assert.equal(outstandingCents(o),10000);
 o=advanceStatus(o,'diseno');rejects(()=>advanceStatus(o,'produccion'),'art_required');
 o=advanceStatus(approveArt(o),'produccion');o=advanceStatus(o,'lista');o=recordPayment(o,10000);
 o=advanceStatus(o,'entregada');assert.equal(outstandingCents(o),0);assert.deepEqual(o.quote,q.quote);
});
