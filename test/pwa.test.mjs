import {test} from 'node:test'; import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
test('manifiesto e iconos de la app se sirven con los tipos correctos',async()=>{
 const call=path=>worker.fetch(new Request('https://example.test'+path,{headers:{'oai-authenticated-user-id':'owner-test'}}),{});
 const r=await call('/manifest.webmanifest');assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/application\/manifest\+json/);
 const m=await r.json();assert.equal(m.start_url,'/');assert.equal(m.display,'standalone');
 for(const icon of m.icons){
   if(icon.type!=='image/png')continue;
   const res=await call(new URL(icon.src,'https://example.test').pathname);assert.equal(res.headers.get('content-type'),'image/png');
   const png=Buffer.from(await res.arrayBuffer());const [w,h]=icon.sizes.split('x').map(Number);
   assert.equal(png.readUInt32BE(16),w);assert.equal(png.readUInt32BE(20),h);
 }
 const h=await call('/');assert.match(h.headers.get('cache-control'),/no-store/);assert.match(await h.text(),/rel="manifest"/);
});
