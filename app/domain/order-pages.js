import {pageSize,readPage,searchFilter,historyCursor,combineFilters} from "./paging.js";
const uuid=/^[a-f0-9-]{36}$/i,day=/^\d{4}-\d{2}-\d{2}$/;
export function dueCursor(row){if(!row||!day.test(row.due_date)||!uuid.test(row.request_id))throw Error("Cursor inválido.");return "&or="+encodeURIComponent("(due_date.gt."+row.due_date+",and(due_date.eq."+row.due_date+",request_id.gt."+row.request_id+"))");}
export function orderPageQuery(filter,today,query,phase,cursor){
 if(!["active","design","approved","production","ready","blocked","today","overdue","unpaid","delivered",""].includes(filter)||!day.test(today)||!["open","delivered"].includes(phase))throw Error("Filtro inválido.");
 const open=phase==="open",parts=[open?"&stage=neq.delivered":"&stage=eq.delivered"];
 if(filter==="unpaid")parts.push("&balance_cents=gt.0");
 if(["design","approved","production","ready"].includes(filter))parts.push("&stage=eq."+filter);
 if(filter==="blocked")parts.push("&blocked_reason=not.is.null");
 if(filter==="today")parts.push("&due_date=eq."+today);
 if(filter==="overdue")parts.push("&due_date=lt."+today);
 return parts.join("")+"&order="+(open?"due_date.asc,request_id.asc":"created_at.desc,request_id.desc")+"&limit="+(pageSize+1)+combineFilters(searchFilter(["folio","client_name","client_phone","physical_note","description","product_id"],query),cursor?(open?dueCursor(cursor):historyCursor(cursor)):"");
}
export async function nextOrderPage(read,filter,today,query="",cursor=null){
 const mixed=filter===""||filter==="unpaid";let phase=cursor?.phase??(filter==="delivered"?"delivered":"open");let after=cursor?.after??null;
 for(;;){const p=readPage(await read(orderPageQuery(filter,today,query,phase,after)));const last=p.rows.at(-1);if(p.more)return {rows:p.rows,next:{phase,after:last}};if(mixed&&phase==="open"){if(p.rows.length)return {rows:p.rows,next:{phase:"delivered",after:null}};phase="delivered";after=null;continue;}return {rows:p.rows,next:null};}
}
export function validateDashboard(row){if(!row)throw Error("Resumen no disponible.");const result={};for(const k of ["balance_cents","active","design","approved","production","ready","blocked","due_today","overdue"]){const n=Number(row[k]);if(row[k]===null||row[k]===undefined||!Number.isSafeInteger(n)||n<0)throw Error("Resumen inválido.");result[k]=n;}return result;}
