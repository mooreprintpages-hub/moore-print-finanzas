import test from "node:test";
import assert from "node:assert/strict";
import {compare,offerInput,milli,money} from "../app/domain/estimate.js";
import {repeatOrder} from "../app/domain/order-draft.js";

const offer={id:1,supplier_name:"A",basis:"piece",available:true,rate_cents:1000,minimum_milli:0,
  freight_cents:0,transit_cents:0,lead_days:2,quality:4,reliability:90,waste:0,discount:0};
const job={qty:"1",manual:"",extra:"0",overhead:"0",labor:"0",travel:"0",step:"1",low:"15",target:"30",high:"40",gap:"0",edge:"0"};
const quote=(o,d)=>compare([{...offer,...o}],{...job,...d}).rows[0];
test("lona cobra dimensiones exactas y redondea el precio por pieza",()=>{
  const r=quote({basis:"area",rate_cents:4500},{qty:"2",width:"1000",height:"1750",step:"500"});
  assert.equal(r.material,15750);assert.equal(r.units,3.5);
  assert.equal(r.prices[0].price,16000);assert.equal(r.prices[2].price,23000);
  assert.equal(r.prices[2].each,11500);assert.equal(r.prices[2].profit,7250);
});
test("margen sobre venta y alerta de pérdida manual",()=>{
  const r=quote({rate_cents:7000},{manual:"65"});
  assert.equal(r.prices[2].price,10000);assert.equal(r.prices[2].margin,30);assert.equal(r.manual.profit,-500);
});
test("mínimo, descuento, traslado y envío se aplican una vez por pedido",()=>{
  const r=quote({minimum_milli:12000,break_milli:12000,discount:10,freight_cents:1000,transit_cents:200},
    {qty:"5",extra:"5",labor:"11",overhead:"1.02",travel:"7"});
  assert.equal(r.units,12);assert.equal(r.material,10800);assert.equal(r.cost,14402);
});
test("planilla gira, descuenta el margen y rechaza cuando no cabe",()=>{
  const o={basis:"sheet",sheet_width:102,sheet_height:62};
  const r=quote(o,{width:"30",height:"50",edge:"1",qty:"5"});
  assert.equal(r.layout.count,4);assert.equal(r.layout.rotated,true);assert.equal(r.units,2);
  assert.equal(quote(o,{width:"110",height:"120"}),undefined);
});
test("volumen, metro lineal y presentación con merma",()=>{
  assert.equal(quote({basis:"litre"},{qty:"5",volume:"100"}).cost,500);
  assert.equal(quote({basis:"length"},{qty:"12",width:"125"}).cost,1500);
  assert.equal(quote({basis:"pack",pack_size:12,waste:10},{qty:"11"}).units,2);
  assert.equal(quote({waste:10},{qty:"9"}).units,10);
});
test("las condiciones reales cambian los ganadores y excluyen ofertas inviables",()=>{
  const offers=[offer,{...offer,id:2,lead_days:0,rate_cents:1050,quality:5,reliability:100},
    {...offer,id:3,rate_cents:100,freight_cents:10000},{...offer,id:4,available:false},
    {...offer,id:5,lead_days:3}];
  const {best,excluded}=compare(offers,{...job,deadline:"2",manual:"15"});
  assert.equal(best.cheapest.offer.id,1);assert.equal(best.profitable.reference.profit,500);
  assert.equal(best.fastest.offer.id,2);assert.equal(best.balanced.offer.id,2);assert.equal(excluded.length,2);
  assert.equal(compare([{...offer,quality:null}],job).best.balanced,null);
  assert.equal(compare([],{...job}).best,null);
});
test("faltantes, importes inválidos y margen 100 no producen falsos precios",()=>{
  assert.throws(()=>money("","envío"),/envío/);assert.equal(money("0","envío"),0);
  assert.equal(milli("0,125"),125);assert.throws(()=>milli("0.0001"));
  assert.throws(()=>quote({},{high:"100"}));assert.throws(()=>quote({},{labor:""}),/mano de obra/);
  assert.equal(quote({transit_cents:null},{}),undefined);
  assert.equal(quote({rate_cents:100000000000},{qty:"2"}),undefined);
});
test("tarifa guardada normaliza el trabajo y solo solicita datos relevantes",()=>{
  const d={product:"  DTF  UV ",supplier:"S",basis:"length",rate:"400",days:"1",minimum:"0.5",discount:"0",
    freight:"0",transit:"25",waste:"5",available:"yes",notes:""};
  const r=offerInput(d);
  assert.equal(r.product,"dtf uv");assert.equal(r.minimum_milli,500);
  assert.equal(r.sheet_width,null);assert.equal(r.quality,null);
  assert.throws(()=>offerInput({...d,basis:"pack"}),/presentación/);
});
test("repetir conserva cliente y trabajo sin precio, identificadores de pago, nota ni fechas",()=>{
  const d=repeatOrder({client_id:"A",product_id:"libre",description:"Tazas",paid_cents:1000,due_date:"2026-01-01",physical_note:"35"});
  assert.equal(d.client,"A");assert.equal(d.notes,"Tazas");assert.equal(d.advance,"0");
  for(const k of ["total","physicalNote","due"])assert.equal(d[k],"");
});
test("todas las propuestas cubren su margen y respetan el redondeo",()=>{
  for(let qty=1;qty<=50;qty++)for(const step of ["1","100","500"]){
    const r=quote({rate_cents:1729,freight_cents:11},{qty,step});
    r.prices.forEach((p,i)=>{
      assert.equal(p.price%(qty*Number(step)),0);
      assert(p.price*(100-[0,15,30,40][i])>=100*r.cost);
      assert((p.price-qty*Number(step))*(100-[0,15,30,40][i])<100*r.cost);
    });
  }
});

import {proposal,authorizedDraft} from "../app/domain/proposal.js";
import {internalOrderPayload,quickOrderQuote} from "../app/domain/internal-order.js";
import {sameValue} from "../app/data/workshop.js";
test("propuesta privada conserva desglose y el pedido solo envía la referencia autorizada",()=>{
  const d={...job,qty:"3",manual:"99"};
  const c=compare([{...offer,product:"tazas"}],d);
  const saved={...proposal(d,c,c.rows[0],4),id:"proposal-id"};
  assert.equal(saved.sale_cents,9900);assert.equal(saved.cost_cents,3000);
  const draft=authorizedDraft("biz",null,saved);
  const inputs={...draft.fields,due:"2027-01-01",clientName:"QA"};
  const q=quickOrderQuote("biz",inputs,"owner",draft.calculated);
  const payload=internalOrderPayload(q,inputs,"owner");
  assert.equal(payload.p_estimate,"proposal-id");assert.equal(payload.p_quantity,3);
  assert.equal(payload.p_total,9900);assert.equal(payload.p_advance,0);
  assert(!JSON.stringify(draft).includes("cost_cents"));
  assert(!quickOrderQuote("biz",{...inputs,total:"98"},"owner",draft.calculated).payload.p_estimate);
  assert.throws(()=>authorizedDraft("biz",{pending:{}},saved));
  assert.throws(()=>authorizedDraft("biz",null,{...saved,order_id:"existing"}));
});
test("validar un reintento con JSONB tolera el orden de claves pero no cambios en el precio",()=>{
  assert(sameValue({a:1,b:[1,2]},{b:[1,2],a:1}));
  assert(!sameValue({a:1,b:[1,2]},{b:[2,1],a:1}));
  assert(!sameValue({p:100},{p:101}));
});
