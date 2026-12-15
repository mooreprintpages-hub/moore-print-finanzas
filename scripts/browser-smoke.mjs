// Real browser, real IndexedDB and WebCrypto; all business API responses simulated.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {spawn,spawnSync} from "node:child_process";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve,extname,sep} from "node:path";
const root=resolve("app"),delay=ms=>new Promise(r=>setTimeout(r,ms));
const server=createServer(async(req,res)=>{try{
 const path=new URL(req.url,"http://localhost").pathname;
 if(path==="/config/runtime.json"){res.setHeader("content-type","application/json");res.end(JSON.stringify({url:"https://lpbtxosivhhdunyaqosl.supabase.co",key:"sb_publishable_QAONLY"}));return;}
 const file=resolve(root,"."+path+(path.endsWith("/")?"index.html":""));
 if(!file.startsWith(root+sep))throw Error("path");
 const mime={".html":"text/html",".js":"text/javascript",".css":"text/css",".png":"image/png",".json":"application/json"}[extname(file)];if(!mime)throw Error("mime");
 const data=await readFile(file);res.setHeader("content-type",mime);res.end(data);
 }catch{res.writeHead(404);res.end("Not found");}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://appassets.androidplatform.net:"+server.address().port;
const profile=await mkdtemp(join(tmpdir(),"mp-browser-"));
let chrome,ws;
try{
 const bin=process.env.CHROME_BIN||["google-chrome","chromium","chromium-browser"].find(x=>spawnSync("which",[x]).status===0);
 assert(bin,"Chrome/Chromium required for browser smoke");
 chrome=spawn(bin,["--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-background-networking","--no-first-run","--no-default-browser-check","--no-proxy-server","--host-resolver-rules=MAP appassets.androidplatform.net 127.0.0.1","--unsafely-treat-insecure-origin-as-secure="+origin,"--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{stdio:"ignore"});
 let port;
 for(let i=0;i<150&&!port;i++){try{port=Number((await readFile(join(profile,"DevToolsActivePort"),"utf8")).split("\n")[0]);}catch{await delay(100);}}
 assert(port,"Chrome failed to start");
 const pages=await (await fetch("http://127.0.0.1:"+port+"/json/list")).json(),page=pages.find(x=>x.type==="page");assert(page);
 ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.addEventListener("open",r,{once:true});ws.addEventListener("error",j,{once:true});});
 let seq=0;const pending=new Map(),errors=[];
 ws.addEventListener("message",e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);if(!p)return;pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);}else if(m.method==="Runtime.exceptionThrown")errors.push(m.params.exceptionDetails.text+" "+(m.params.exceptionDetails.exception?.description??""));});
 function send(method,params={}){return new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});}
 async function evalJS(expression){const result=await send("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true});if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);return result.result.value;}
 async function wait(expression,desc){for(let i=0;i<200;i++){try{if(await evalJS(expression))return;}catch{}await delay(100);}throw Error("Timed out: "+desc+"; "+(await evalJS("document.body?.innerText?.slice(0,1800)")||""));}
 const visible=id=>"!document.getElementById("+JSON.stringify(id)+")?.hidden&&!!document.getElementById("+JSON.stringify(id)+")";
 const click=id=>evalJS("document.getElementById("+JSON.stringify(id)+").click()");
 const submit=(id,fields)=>evalJS("(()=>{const f=document.getElementById("+JSON.stringify(id)+");for(const [k,v] of Object.entries("+JSON.stringify(fields)+"))f.elements[k].value=v;f.requestSubmit();return true})()");
 await send("Page.enable");await send("Runtime.enable");
 const mock=()=>{
 const user="00000000-0000-4000-8000-000000000001",business="00000000-0000-4000-8000-000000000002";
 const native=window.fetch.bind(window);window.confirm=()=>true;
 window.fetch=async(input,init={})=>{const url=new URL(typeof input==="string"?input:input instanceof URL?input.href:input.url,location.href);if(url.hostname!=="lpbtxosivhhdunyaqosl.supabase.co")return native(input,init);
 if(sessionStorage.getItem("qa-offline")==="1")throw new TypeError("Simulated disconnected API");
 const p=url.pathname,reply=x=>new Response(JSON.stringify(x),{status:200,headers:{"content-type":"application/json"}});
 if(p==="/auth/v1/token")return reply({access_token:"QA_FAKE_SESSION",user:{id:user},expires_in:3600});
 if(p==="/auth/v1/user")return reply({id:user});
 if(p==="/auth/v1/logout")return reply({});
 if(p.endsWith("/mp2_businesses"))return reply([{id:business}]);
 if(p.endsWith("/mp2_memberships"))return reply([{role:"owner"}]);
 const period={orders:10000,received:6000,bought:1000,direct_paid:200,personal:100,equipment:0,fixed:0,variable:0,sales:10000,costs:4000,missing:0,waste:0,products:[]};
 if(p.endsWith("/mp2_order_from_estimate")){
  const body=JSON.parse(init.body);
  if(!body.p_estimate||body.p_total!==20000||body.p_quantity!==2||body.p_advance!==2000)throw Error("Price mismatch");
  sessionStorage.setItem("qa-linked",body.p_estimate);return reply([{order_id:"00000000-0000-4000-8000-000000000004",folio:"MP-QA2"}]);
 }
 if(p.endsWith("/mp2_targets")&&init.method==="POST")return reply([JSON.parse(init.body)]);
 if(p.endsWith("/mp2_estimates")&&init.method==="POST")return reply([{...JSON.parse(init.body),id:"00000000-0000-4000-8000-000000000007"}]);
 if(p.endsWith("/mp2_period"))return reply(period);
 if(p.endsWith("/mp2_brief"))return reply({today:period,payable:0,due_soon:0,low:0});
 if(p.endsWith("/mp2_current_offers"))return reply([{id:1,product:"taza",supplier_name:"Proveedor QA",basis:"piece",rate_cents:7000,minimum_milli:0,available:true,lead_days:2,quality:5,reliability:95,freight_cents:0,transit_cents:0,waste:0,created_at:"2026-12-15T17:00:00Z"}]);
 if(p.endsWith("/mp2_dashboard_summary"))return reply([{balance_cents:"0",active:0,design:0,approved:0,production:0,ready:0,blocked:0,due_today:0,overdue:0}]);
 if(p.endsWith("/mp2_clients")||p.endsWith("/mp2_order_summary"))return reply([]);
 if((p.endsWith("/mp2_new_internal_order")||p.endsWith("/mp2_new_internal_order_with_note"))){const body=JSON.parse(init.body),seen=JSON.parse(sessionStorage.getItem("qa-commits")||"{}");if(!seen[body.p_key]){seen[body.p_key]=body;sessionStorage.setItem("qa-commits",JSON.stringify(seen));throw new TypeError("Simulated lost confirmation after commit");}if(JSON.stringify(seen[body.p_key])!==JSON.stringify(body))throw Error("Changed replay");return reply([{order_id:"00000000-0000-4000-8000-000000000003",folio:"MP-QA"}]);}
 throw Error("Unexpected mock request "+p);};
 };
 await send("Page.addScriptToEvaluateOnNewDocument",{source:"("+mock.toString()+")()"});
 await send("Page.navigate",{url:origin+"/admin/"});
 await wait(visible("login"),"login ready");
 assert.equal(await evalJS("isSecureContext&&!!crypto.subtle&&!!indexedDB"),true);
 const login={email:"qa@example.invalid",password:"not-real-qa"},password="qa local phrase 123";
 await submit("login",login);await wait(visible("workspace"),"authenticated workspace");
 await click("offline-entry");await wait(visible("offline-unlock"),"vault activation");
 await submit("offline-unlock",{password,confirm:password});await wait(visible("offline-content")+"&&!document.getElementById('offline-unlock-button').disabled","vault unlocked");
 await evalJS("sessionStorage.setItem('qa-offline','1')");
 await submit("offline-order",{clientName:"Cliente QA ficticio",phone:"",notes:"Dos tazas QA",physicalNote:"00125",total:"450",advance:"100",method:"cash",due:"2027-01-15"});
 await wait("document.getElementById('offline-count').textContent.startsWith('1 ')&&!document.querySelector('#offline-order button').disabled","offline order persisted");
 assert.match(await evalJS("document.getElementById('offline-list').innerText"),/Anticipo recibido sin confirmar/);assert.match(await evalJS("document.getElementById('offline-list').innerText"),/Nota física: 00125/);
 await send("Page.reload");await wait(visible("offline-entry")+"&&"+visible("login"),"reopen with disconnected API");
 await click("offline-entry");await wait(visible("offline-unlock"),"vault after reload");
 await submit("offline-unlock",{password:"incorrecta local 123"});await wait("document.getElementById('offline-status').textContent.includes('incorrecta')&&!document.getElementById('offline-unlock-button').disabled","wrong password rejected");
 assert.equal(await evalJS(visible("offline-content")),false);
 await submit("offline-unlock",{password});await wait("document.getElementById('offline-count').textContent.startsWith('1 ')&&!document.querySelector('#offline-order button').disabled","persisted after reload");
 assert.match(await evalJS("document.getElementById('offline-list').innerText"),/Cliente QA ficticio/);
 await evalJS("document.querySelector('#offline-list details').open=true");
 await wait("!document.querySelector('#offline-list canvas').hidden","provisional note rendered offline");
 await click("offline-close");await evalJS("sessionStorage.removeItem('qa-offline')");
 await submit("login",login);await wait(visible("workspace"),"reconnected");
 await click("offline-entry");await wait(visible("offline-unlock"),"unlock to sync");await submit("offline-unlock",{password});
 await wait("document.getElementById('offline-count').textContent.startsWith('1 ')&&!document.querySelector('#offline-list button').disabled","pending sync");
 await evalJS("document.querySelector('#offline-list article > button').click()");
 await wait("!!document.querySelector('#offline-list .offline-picker select')&&!document.querySelector('#offline-list .offline-picker button').disabled","choose client");
 await evalJS("(()=>{const p=document.querySelector('#offline-list .offline-picker');p.querySelector('select').value='new';[...p.querySelectorAll('button')].find(b=>b.textContent==='Confirmar y enviar').click()})()");
 await wait("document.getElementById('offline-status').textContent.includes('No se confirmó')&&!document.querySelector('#offline-list article > button').disabled","lost response retained");
 assert.equal(await evalJS("Object.keys(JSON.parse(sessionStorage.getItem('qa-commits'))).length"),1);
 await evalJS("document.querySelector('#offline-list article > button').click()");
 await wait("document.getElementById('offline-count').textContent.startsWith('0 ')&&document.getElementById('offline-status').textContent.includes('MP-QA')","same key synced");
 assert.equal(await evalJS("Object.keys(JSON.parse(sessionStorage.getItem('qa-commits'))).length"),1);
 await send("Emulation.setDeviceMetricsOverride",{width:360,height:800,deviceScaleFactor:1,mobile:true});
 await send("Page.navigate",{url:origin+"/admin/costos/"});
 await wait("document.querySelector('#current article')","owner offers");
 await submit("scenario",{product:"taza",qty:"2",manual:"100",labor:"0",extra:"0",overhead:"0",travel:"0"});
 await wait("document.querySelector('#result .price-heading')","cost comparison");
 assert.match(await evalJS("document.querySelector('#result').innerText"),/Pierdes/);
 assert.equal(await evalJS("document.documentElement.scrollWidth<=innerWidth"),true,"quote fits on mobile");
 await evalJS("document.querySelector('#result button.primary').click()");
 await wait("document.querySelector('#new-order')?.elements.total.value==='200.00'","approved price in draft");
 assert.equal(await evalJS("document.querySelector('#new-order').elements.advance.value"),"0");
 await submit("new-order",{clientName:"QA",advance:"20",method:"cash",due:"2027-01-15"});
 await wait("sessionStorage.getItem('qa-linked')&&location.hash==='#pedidos'","linked order authorized");
 await send("Page.navigate",{url:origin+"/admin/finanzas/"});
 await wait("document.querySelector('#report .price-heading')","period report");
 assert.match(await evalJS("document.querySelector('#report').innerText"),/47\.00/);
 assert.equal(await evalJS("document.documentElement.scrollWidth<=innerWidth"),true,"finance fits on mobile");
 await submit("goals",{sales:"1000",target:"200",saved:"50"});
 await wait("document.getElementById('goal-status').textContent.includes('900.00')","targets saved");
 await click("logout");await wait(visible("login"),"logout");
 assert.equal(await evalJS("document.getElementById('report').textContent"),"");
 assert.deepEqual(errors,[],"uncaught browser errors");
 console.log("Browser smoke passed: login, vault, disconnected capture, reload, wrong password, receipt, re-login, ambiguous commit, idempotent retry, mobile estimate, authorized draft, finance, logout.");
}finally{if(ws)ws.close();if(chrome){chrome.kill();await Promise.race([new Promise(r=>chrome.once("exit",r)),delay(2000)]);}server.closeAllConnections();await new Promise(r=>server.close(r));await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100}).catch(()=>{});}
