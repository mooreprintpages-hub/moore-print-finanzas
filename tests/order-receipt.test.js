import test from "node:test";import assert from "node:assert/strict";import {receiptText} from "../app/domain/order-receipt.js";
const o={folio:"MP-QA",client_name:"Cliente QA",description:"2 tazas",due_date:"2026-12-20",total_cents:85000,paid_cents:30000,balance_cents:55000,blocked_note:"Nota interna"};
test("resumen fiel, marcado como prueba y sin notas internas",()=>{const t=receiptText(o);assert.match(t,/PRUEBAS/);assert.match(t,/MP-QA/);assert.match(t,/550\.00/);assert.match(t,/sin validez fiscal/);assert.doesNotMatch(t,/Nota interna/);});
test("rechaza importes incoherentes",()=>assert.throws(()=>receiptText({...o,balance_cents:50000})));
