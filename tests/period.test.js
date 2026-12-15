import test from "node:test";
import assert from "node:assert/strict";
import {interval,summarize} from "../app/domain/period.js";
const p={orders:50000,received:12000,bought:3000,personal:1200,equipment:2000,fixed:1000,variable:400,direct_paid:500,waste:100,sales:30000,costs:12500,missing:0};
test("separación entre efectivo y resultado sin descontar dos veces el lote",()=>{
  const r=summarize(p);
  assert.equal(r.cash,3900);assert.equal(r.gross,17500);assert.equal(r.operating,16000);
  assert.equal(r.threshold,1765);
  assert.equal(summarize({...p,personal:0,equipment:0,bought:0}).operating,16000);
  assert.equal(summarize({...p,costs:9999}).cash,3900);
});
test("sin costos o sin margen no hay punto de equilibrio",()=>{
  assert.equal(summarize({...p,missing:1}).threshold,null);
  assert.equal(summarize({...p,costs:30000}).threshold,null);
  assert.throws(()=>summarize({...p,costs:null}));
});
test("intervalos locales y periodos previos, semana lunes a domingo",()=>{
  assert.deepEqual(interval("2028-03-31","month",-1),{from:"2028-02-01",until:"2028-03-01",last:"2028-02-29"});
  assert.equal(interval("2027-01-01","week").from,"2026-12-28");
  assert.equal(interval("2027-01-01","year",-1).from,"2026-01-01");
  assert.equal(interval("2027-01-01","day",-1).last,"2026-12-31");
});
