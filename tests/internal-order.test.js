import test from "node:test";import assert from "node:assert/strict";import {internalOrderPayload} from "../app/domain/internal-order.js";
const quote={payload:{p_business:"b",p_product:"lona",p_variant:"standard",p_quantity:2,p_width:1000,p_height:1750},quote:{total_cents:30000,tariff_id:"t"}};
const fields={client:"",clientName:" Cliente ",phone:"",due:"2026-12-20",advance:"150",method:"cash"};
test("cliente nuevo, pedido y anticipo",()=>{const p=internalOrderPayload(quote,fields,"owner");assert.equal(p.p_total,30000);assert.equal(p.p_advance,15000);assert.equal(p.p_client_name,"Cliente");assert.equal(p.p_expected_tariff,"t");});
test("rechaza anticipo superior y precio manual por empleado",()=>{assert.throws(()=>internalOrderPayload(quote,{...fields,advance:"301"},"owner"));assert.throws(()=>internalOrderPayload({...quote,quote:{total_cents:null,tariff_id:null}},{...fields,total:"200"},"employee"));});
test("empleado no registra anticipo",()=>assert.equal(internalOrderPayload(quote,fields,"employee").p_advance,0));
