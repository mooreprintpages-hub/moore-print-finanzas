import test from "node:test";import assert from "node:assert/strict";import {parseMoney,nextStage} from "../app/domain/orders.js";
test("centavos exactos",()=>{assert.equal(parseMoney("150"),15000);assert.equal(parseMoney("0.01"),1);assert.equal(parseMoney("123.45"),12345);assert.equal(parseMoney("1.1"),110);});
test("rechaza montos ambiguos",()=>{for(const x of ["0","-1","0.001","1e2","01","1,200","1000000001"])assert.throws(()=>parseMoney(x),RangeError);});
test("orden de producción",()=>{assert.equal(nextStage("design").id,"approved");assert.equal(nextStage("approved").id,"production");assert.equal(nextStage("production").id,"ready");assert.equal(nextStage("ready").id,"delivered");assert.equal(nextStage("delivered"),null);assert.equal(nextStage("unknown"),null);});
