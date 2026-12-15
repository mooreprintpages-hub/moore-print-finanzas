export const draftFields=Object.freeze({client:36,clientName:100,phone:30,notes:500,total:24,advance:24,method:16,due:10,physicalNote:40});
export function cleanDraft(fields){const out={};for(const [key,max] of Object.entries(draftFields))out[key]=String(fields?.[key]??"").slice(0,max);return out;}
export function hasDraft(fields){const f=cleanDraft(fields);return Boolean(f.client||f.clientName||f.phone||f.notes||f.physicalNote||f.total||f.due||(f.advance&&Number(f.advance)!==0));}
export function draftKey(user,business){if(!user||!business)throw Error("Sesión no disponible.");return "mp2-order-draft-v1:"+user+":"+business;}
export function makeDraft(fields,calculated=null,pending=null){return {version:1,fields:cleanDraft(fields),calculated,pending};}
export function readDraft(storage,key){const raw=storage.getItem(key);if(!raw)return null;const value=JSON.parse(raw);if(value.version!==1||!value.fields)throw Error("Borrador inválido.");return makeDraft(value.fields,value.calculated??null,value.pending??null);}
export function writeDraft(storage,key,draft){if(!hasDraft(draft.fields)&&!draft.pending){storage.removeItem(key);return false;}storage.setItem(key,JSON.stringify(draft));return true;}
export function clientMatches(rows,search,selected){const normal=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("es-MX");const query=normal(String(search??"").trim());return rows.filter(c=>c.id===selected||normal(c.name+" "+(c.phone??"")).includes(query));}

export function repeatOrder(order){
  if (!order.client_id) throw Error("Falta el cliente del pedido.");
  const details=order.description||order.product_id;
  const measures=[order.width_mm,order.height_mm].filter(Boolean);
  const spec=order.product_id==="libre"?"":[order.quantity+" pzas.",order.product_id,order.variant_id,
    measures.length?measures.join(" × ")+" mm":""].filter(Boolean).join(" · ")+" — ";
  return cleanDraft({client:order.client_id,notes:spec+details,advance:"0",method:"cash"});
}
