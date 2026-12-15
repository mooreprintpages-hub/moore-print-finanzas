const uuid=/^[a-f0-9-]{36}$/i;
const text=(v,max)=>String(v??"").slice(0,max);
export function cacheRecord(kind,row,downloaded=new Date().toISOString()){
 if(!["clients","orders"].includes(kind))throw Error("Tipo de descarga inválido.");
 const id=kind==="clients"?row.id:row.request_id;if(!uuid.test(id))throw Error("Registro inválido.");
 if(!Number.isFinite(Date.parse(downloaded)))throw Error("Fecha inválida.");
 if(kind==="clients")return {id,kind,downloaded,name:text(row.name,100),phone:text(row.phone,30)};
 const total=Number(row.total_cents),balance=Number(row.balance_cents);if(!Number.isSafeInteger(total)||!Number.isSafeInteger(balance)||total<0||balance<0||balance>total)throw Error("Importes inválidos.");
 return {id,kind,downloaded,folio:text(row.folio,100),physicalNote:text(row.physical_note,40),client:text(row.client_name,100),description:text(row.description??row.product_id,500),due:text(row.due_date,10),stage:text(row.stage,30),total,balance,blocked:Boolean(row.blocked_reason),updatedAt:text(row.updated_at,80)};
}
export function cacheKey(kind,id){if(!["clients","orders"].includes(kind)||!uuid.test(id))throw Error("Registro inválido.");return kind+":"+id;}
export function cacheMatches(row,query){const normal=x=>String(x??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("es-MX");return normal([row.name,row.phone,row.client,row.folio,row.physicalNote,row.description].filter(Boolean).join(" ")).includes(normal(query).trim());}
export async function searchCache(read,decode,query,cursor=null,size=50,predicate=()=>true){
 if(!Number.isInteger(size)||size<1||size>50)throw Error("Página inválida.");
 const found=[];let after=cursor;
 for(;;){const page=await read(after);if(!page.rows.length)return {rows:found,next:null};
 for(const encrypted of page.rows){const row=await decode(encrypted);if(cacheMatches(row,query)&&predicate(row)){if(found.length===size)return {rows:found,next:after};found.push(row);}after=encrypted.id;}
 if(!page.more)return {rows:found,next:null};}
}
