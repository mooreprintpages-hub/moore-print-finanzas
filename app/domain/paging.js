export const pageSize=50;
export function searchFilter(columns,query){const q=String(query??"").trim().slice(0,100);if(!q)return "";if(!columns.length||columns.some(c=>!/^[a-z_]+$/.test(c)))throw Error("Columnas inválidas.");const escaped=q.replace(/[\\%_*]/g,c=>"\\"+c).replace(/["\\]/g,c=>"\\"+c);return "&or="+encodeURIComponent("("+columns.map(c=>c+'.ilike."%'+escaped+'%"').join(",")+")");}
export function readPage(rows,size=pageSize){if(!Array.isArray(rows)||rows.length>size+1)throw Error("Página inválida.");return {rows:rows.slice(0,size),more:rows.length>size};}
export function mergeById(a,b,key="id"){return [...new Map([...a,...b].map(row=>[row[key],row])).values()];}
export function historyCursor(row){if(!row||!row.created_at||!row.request_id)throw Error("Cursor inválido.");const date=String(row.created_at),id=String(row.request_id);if(!/^[0-9T:+.Z-]+$/.test(date)||!/^[a-f0-9-]{36}$/i.test(id))throw Error("Cursor inválido.");return "&or="+encodeURIComponent("(created_at.lt."+date+",and(created_at.eq."+date+",request_id.lt."+id+"))");}

// Compose independently constrained logical groups instead of duplicate query keys.
export function combineFilters(...groups){const predicates=groups.filter(Boolean).map(g=>{if(!g.startsWith("&or="))throw Error("Filtro inválido.");return "or"+decodeURIComponent(g.slice(4));});return predicates.length?"&and="+encodeURIComponent("("+predicates.join(",")+")"):"";}
