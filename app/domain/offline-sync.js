// A single event-driven pass. Never starts new-client submissions without consent.
export async function walkQueue(read,decode,visit,active){
 let cursor=null,counts={sent:0,review:0};while(active()){const page=await read(cursor);if(!active())break;for(const box of page.rows){if(!active())return counts;const item=await decode(box);if(!active())return counts;const result=await visit(item);if(result==="sent")counts.sent++;else if(result==="review")counts.review++;else if(result==="stop")return {...counts,stopped:true};}if(!page.more||!page.rows.length)break;const next=page.rows.at(-1).id;if(!next||next===cursor)throw Error("No se pudo continuar la cola.");cursor=next;}return counts;
}
export function automaticOrderReady(record){return Boolean(record?.attempt)&&record.attempt.p_key===record.id&&record.attempt.p_advance===0&&record.attempt.p_method===null;}
export function syncGate(){let running=false;return {busy:()=>running,async run(fn){if(running)return false;running=true;try{return await fn();}finally{running=false;}}};}
