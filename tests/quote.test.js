import test from "node:test";import assert from "node:assert/strict";import {quoteLona} from "../app/domain/quote.js";
const cases=[["1","1.75",1,8500,15000,15000],["1","1.75",2,8500,15000,30000],["1","1",1,8500,8500,8500],["0.1","0.1",1,8500,500,500],["0.3","0.2",3,8500,1000,3000],["1","1",1,8000,8000,8000]];
for(const [w,h,q,r,p,t] of cases)test(`lona ${w}x${h} x${q} @${r}`,()=>assert.deepEqual(quoteLona(w,h,q,r),{pieceCents:p,totalCents:t}));
for(const args of [["0","1",1,8500],["1.0001","1",1,8500],["1","1",0,8500],["1","1",1,0],["-1","1",1,8500],["101","1",1,8500],["1","1",1.5,8500]])test("rechaza "+JSON.stringify(args),()=>assert.throws(()=>quoteLona(...args),RangeError));
