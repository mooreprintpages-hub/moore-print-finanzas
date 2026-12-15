import test from "node:test";import assert from "node:assert/strict";import {fitSheet} from "../app/domain/prepress.js";
test("planilla y rotación",()=>{const x=fitSheet({sheetWidth:320,sheetHeight:460,designWidth:100,designHeight:200});assert.equal(x.count,6);assert.equal(x.rotated,false);});
test("no cabe o margen inválido",()=>{assert.equal(fitSheet({sheetWidth:100,sheetHeight:100,designWidth:101,designHeight:101}).count,0);assert.throws(()=>fitSheet({sheetWidth:100,sheetHeight:100,designWidth:10,designHeight:10,margin:50}),RangeError);});
