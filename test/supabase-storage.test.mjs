import {test} from 'node:test'; import assert from 'node:assert/strict';
import {SupabaseStorage} from '../src/supabase-storage.mjs';
test('Supabase: filtros de propietario, clave servidor y control de versión',async()=>{
 const calls=[];
 const db=new SupabaseStorage('https://example.test','sb_secret_fake',async (url,init)=>{
  calls.push([url,init]);
  if(init.method==='PATCH') return Response.json(url.searchParams.get('version')==='eq.3'?[{version:4}]:[]);
  return Response.json([{version:3,folio:'MP-0123456789',payload:{ok:true}}]);
 });
 assert.deepEqual(await db.list('owner-test'),[{version:3,folio:'MP-0123456789',payload:'{"ok":true}'}]);
 const [url,init]=calls[0];
 assert.equal(url.pathname,'/rest/v1/mp_v2_orders');
 assert.match(url.searchParams.get('owner_id'),/owner-test/);
 assert.equal(url.searchParams.get('order'),'created_at.desc,folio.desc');
 assert.equal(init.headers.apikey,'sb_secret_fake');
 assert.equal(init.headers.Authorization,undefined);
 assert.equal(init.redirect,'error');
 assert.equal(await db.cas('owner-test','MP-0123456789',3,'{}'),true);
 assert.equal(await db.cas('owner-test','MP-0123456789',1,'{}'),false);
 assert.deepEqual(JSON.parse(calls[1][1].body),{payload:{},version:4});
});
