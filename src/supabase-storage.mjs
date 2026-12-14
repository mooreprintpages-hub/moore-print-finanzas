const mpEq = value => 'eq."'+String(value).replace(/\\/g,'\\\\').replace(/"/g,'\\"')+'"';
const mpRow = item => item ? {...item,payload:JSON.stringify(item.payload)} : null;
const mpFields = 'folio,payload,version';
export class SupabaseStorage {
 constructor(url, key, fetchImpl=globalThis.fetch) {
   const origin = new URL(url);
   if ((origin.protocol !== 'https:' && !(origin.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(origin.hostname))) || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) throw new Error('Invalid Supabase server origin');
   if (typeof key !== 'string' || !(key.startsWith('sb_secret_') || /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key))) throw new Error('Missing Supabase server key');
   this.origin = origin.origin; this.key = key; this.fetchImpl = fetchImpl;
 }
 async #call(table, query, {method='GET',body,prefer}={}) {
   const url = new URL('/rest/v1/'+table,this.origin);
   for (const [name,value] of Object.entries(query)) url.searchParams.set(name,value);
   const headers = {apikey:this.key,Accept:'application/json'};
   if (!this.key.startsWith('sb_secret_')) headers.Authorization = 'Bearer '+this.key;
   if (body !== undefined) headers['Content-Type']='application/json';
   if (prefer) headers.Prefer=prefer;
   const res = await this.fetchImpl(url,{method,headers,redirect:'error',body:body===undefined?undefined:JSON.stringify(body)});
   if (!res.ok) throw new Error('Supabase storage request failed ('+res.status+')');
   if (res.status===204 || res.status===201 && !(prefer??'').includes('return=representation')) return [];
   const items = await res.json();
   if (!Array.isArray(items)) throw new Error('Invalid Supabase storage response');
   return items;
 }
 async getRate(owner) { const items=await this.#call('mp_v2_settings',{owner_id:mpEq(owner),select:'rate_cents',limit:'1'}); return items[0]?.rate_cents??null; }
 async setRate(owner,rate) { await this.#call('mp_v2_settings',{on_conflict:'owner_id'},{method:'POST',body:{owner_id:owner,rate_cents:rate},prefer:'resolution=merge-duplicates,return=minimal'}); }
 async insert(owner,folio,requestKey,payload) { await this.#call('mp_v2_orders',{on_conflict:'owner_id,request_key'},{method:'POST',body:{owner_id:owner,folio,request_key:requestKey,payload:JSON.parse(payload)},prefer:'resolution=ignore-duplicates,return=minimal'}); }
 async byRequest(owner,requestKey) { const items=await this.#call('mp_v2_orders',{owner_id:mpEq(owner),request_key:'eq.'+requestKey,select:mpFields,limit:'1'}); return mpRow(items[0]); }
 async list(owner) { const items=await this.#call('mp_v2_orders',{owner_id:mpEq(owner),select:mpFields,order:'created_at.desc,folio.desc',limit:'100'}); return items.map(mpRow); }
 async byFolio(owner,folio) { const items=await this.#call('mp_v2_orders',{owner_id:mpEq(owner),folio:mpEq(folio),select:mpFields,limit:'1'}); return mpRow(items[0]); }
 async cas(owner,folio,version,payload) { const items=await this.#call('mp_v2_orders',{owner_id:mpEq(owner),folio:mpEq(folio),version:'eq.'+version,select:'version'},{method:'PATCH',body:{payload:JSON.parse(payload),version:version+1},prefer:'return=representation'}); return items.length===1; }
}
