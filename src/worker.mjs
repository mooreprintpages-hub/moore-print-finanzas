const RATE = 8500;
const MAX_RATE = 10000000;
const folioPattern = /^MP-[A-F0-9]{10}$/;
const keyPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const common = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Cache-Control': 'no-store',
};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...common,'Content-Type':'application/json; charset=utf-8'}});
const err=(error,status)=>json({error},status);
async function getRate(db,id){return (await db.getRate(id))??RATE;}
async function readObject(req){
  if (!req.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return null;
  if(Number(req.headers.get('content-length')||0)>16384 || !req.body) return null;
  const reader=req.body.getReader(); let len=0; const decoder=new TextDecoder(); let buf='';
  for(;;){const {done,value}=await reader.read(); if(done)break; len+=value.byteLength; if(len>16384){await reader.cancel();return null;} buf+=decoder.decode(value,{stream:true});}
  try{const obj=JSON.parse(buf+decoder.decode());return obj && typeof obj==='object' && !Array.isArray(obj) ? obj : null;}catch{return null;}
}
const visibleFields=['folio','product','width','length','unit','quantity','dueDate','printReady','finish','customerName','contact','notes','status','artApproved','payments'];
function viewOrder(row,role){
  const data=JSON.parse(row.payload);
  const view={version:row.version};
  for(const f of visibleFields) if(data[f]!==undefined) view[f]=data[f];
  view.outstandingCents=outstandingCents(data);
  view.quote=data.quote;
  if(role==='employee' && view.quote) view.quote={totalCents:view.quote.totalCents,mode:view.quote.mode};
  return view;
}
function newFolio(){return 'MP-'+Array.from(crypto.getRandomValues(new Uint8Array(5)),i=>i.toString(16).padStart(2,'0')).join('').toUpperCase();}
const allowedRole=role=>role==='owner'||role==='employee';
export default {
 async fetch(req,env){
  const u=new URL(req.url), path=u.pathname, verb=req.method, owner=req.headers.get('oai-authenticated-user-id');
  if(!owner) return err('Abre el enlace e inicia sesión con tu cuenta de ChatGPT.',401);
  if(!path.startsWith('/api/')){
    if(verb!=='GET'&&verb!=='HEAD')return err('Operación no disponible.',405);
    const asset=assets[path==='/'?'/index.html':path];
    if(!asset)return err('Página no encontrada.',404);
    return new Response(verb==='HEAD'?null:(asset[2]?Uint8Array.from(atob(asset[1]), c=>c.charCodeAt(0)):asset[1]),{headers:{...common,'Content-Type':asset[0]}});
  }
  try{
   const key=env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY;
   const requested=Boolean(key||env.SUPABASE_URL);
   if(requested&&(!key||!env.SUPABASE_URL))return err('Falta configurar Supabase.',503);
   const db=requested?new SupabaseStorage(env.SUPABASE_URL,key):env.DB?new D1Storage(env.DB):null;
   if(!db)return err('Base de prueba no disponible.',503);
   let body;
   if(verb==='POST'){
     if(req.headers.get('sec-fetch-site')==='cross-site') return err('Solicitud no permitida.',403);
     body=await readObject(req); if(!body)return err('Datos de prueba inválidos.',400);
   }
   if(path==='/api/rate'&&verb==='GET')return json({sampleRateCents:await getRate(db,owner)});
   if(path==='/api/estimate'&&verb==='POST'){
     // Estimates do not ask for customer details. Only the actual request needs a completed form.
     const draft=createRequest({...body,customerName:'Ejemplo de prueba',contact:'',notes:''});
     if(draft.product==='tazas')return json({totalCents:null});
     const {quote}=createQuote(draft,{sampleRateCents:await getRate(db,owner)});
     return json({totalCents:quote.totalCents,unitPriceCents:quote.unitPriceCents});
   }
   if(path==='/api/requests'&&verb==='POST'){
     if(typeof body.requestKey!=='string'||!keyPattern.test(body.requestKey)) return err('Falta la clave de la solicitud.',400);
     const record=createRequest(body);
     const folio=newFolio();
     const payload=JSON.stringify({...record,folio});
     await db.insert(owner,folio,body.requestKey,payload);
     const row=await db.byRequest(owner,body.requestKey);
     if(!row) return err('No se pudo guardar el folio. Intenta de nuevo.',503);
     const data=JSON.parse(row.payload);
     return json({folio:row.folio,status:data.status,quote:null,product:data.product},row.folio===folio?201:200);
   }
   if(path==='/api/admin/orders'&&verb==='GET'){
     const role=u.searchParams.get('role'); if(!allowedRole(role))return err('Selecciona un rol de prueba.',403);
     const rows=await db.list(owner);
     return json({orders:rows.map(row=>viewOrder(row,role))});
   }
   if(path==='/api/admin/rate'&&verb==='POST'){
     if(body.role!=='owner')return err('Solo el rol dueña de prueba cambia la tarifa.',403);
     const val=body.sampleRateCents;
     if(!Number.isSafeInteger(val)||val<100||val>MAX_RATE)return err('Usa una tarifa válida en pesos.',400);
     await db.setRate(owner,val);
     return json({sampleRateCents:val});
   }
   if(verb==='POST'&&path.startsWith('/api/admin/orders/')){
     const folio=path.slice('/api/admin/orders/'.length);
     if(!folioPattern.test(folio))return err('Folio no válido.',404);
     if(!allowedRole(body.role))return err('Selecciona un rol de prueba.',403);
     if(body.action==='quote'&&body.role!=='owner')return err('Solo el rol dueña de prueba confirma el precio.',403);
     const row=await db.byFolio(owner,folio);
     if(!row)return err('No encontré el pedido.',404);
     if(row.version!==body.version)return err('El pedido cambió. Abre la versión más reciente.',409);
     const previous=JSON.parse(row.payload);
     let next;
     if(body.action==='quote'){next=createQuote(previous,{sampleRateCents:await getRate(db,owner),manualTotalCents:body.amountCents});}
     else if(body.action==='approveArt'){next=approveArt(previous);}
     else if(body.action==='payment'){next=recordPayment(previous,body.amountCents);}
     else if(body.action==='advance'){next=advanceStatus(previous,body.status);}
     else return err('Operación no disponible.',400);
     const updated=await db.cas(owner,folio,row.version,JSON.stringify(next));
     if(!updated)return err('El pedido cambió. Abre la versión más reciente.',409);
     return json({order:viewOrder({payload:JSON.stringify(next),version:row.version+1},body.role)});
   }
   return err('Ruta no disponible.',404);
  }catch(e){
   if(e instanceof DomainError)return json({error:e.message,code:e.code},400);
   console.error('piloto-operation-failed', e.name);
   return err('No se pudo completar esta operación de prueba.',500);
  }
 }
};
