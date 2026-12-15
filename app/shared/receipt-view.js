import {receiptModel,receiptText,wrapReceipt,paymentDate,modelText} from "../domain/order-receipt.js";
import {paymentHistory} from "../data/client.js";
import {formatMXN} from "../domain/quote.js";
const logoUrl=new URL("./mooreprint-logo.png",import.meta.url).href;
let logoPromise,port=null,seq=0,pending=new Map();
window.addEventListener("message",event=>{if(event.data!=="mooreprint-receipt-share-v1"||event.ports.length!==1)return;if(port)port.close();port=event.ports[0];port.onmessage=e=>{try{const r=JSON.parse(e.data),p=pending.get(r.id);if(p){pending.delete(r.id);clearTimeout(p.timer);r.ok?p.resolve():p.reject(Error("No se pudo preparar el archivo."));}}catch{}};port.start();});
function logo(){if(!logoPromise)logoPromise=new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>{logoPromise=null;reject(Error("No se pudo cargar el logo."));};img.src=logoUrl;});return logoPromise;}
export async function drawReceipt(canvas,r){const brand=await logo(),ctx=canvas.getContext("2d"),W=1080,M=76,C=W/2,INNER=W-2*M;
 const font=(size,bold=false)=>ctx.font=(bold?"700 ":"400 ")+size+"px sans-serif";
 font(35);const blocks=r.fields.map(([label,value])=>{const size=label.includes("Folio")||label.includes("Referencia")?29:35;font(size);const measure=x=>ctx.measureText(x).width;let lines=wrapReceipt(value,measure,INNER-8);if(lines.length>30)lines=wrapReceipt(String(value).replace(/\s+/g," "),measure,INNER-8);return {label,size,lines};});
 const H=365+blocks.reduce((n,b)=>n+58+b.lines.length*45,0)+269+r.amounts.length*62;if(H>6000)throw Error("El contenido excede el tamaño del comprobante.");canvas.width=W;canvas.height=H;
 ctx.fillStyle="#080808";ctx.fillRect(0,0,W,H);ctx.strokeStyle="#363636";ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(30,30,W-60,H-60,28);ctx.stroke();
 ctx.fillStyle="#181818";ctx.beginPath();ctx.roundRect(M,65,INNER,180,23);ctx.fill();const lw=INNER-168,lh=lw*brand.naturalHeight/brand.naturalWidth;ctx.drawImage(brand,C-lw/2,90,lw,lh);
 function text(s,x,y,size,bold=false,color="#f4f4f4",align="left"){font(size,bold);ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline="top";ctx.fillText(s,x,y);}
 function rule(y){ctx.strokeStyle="#3a3a3a";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(M,y);ctx.lineTo(W-M,y);ctx.stroke();}
 text("IMPRESIONES Y PERSONALIZACIÓN",C,208,25,false,"#eeeeee","center");text(r.title,C,277,49,true,"#ffffff","center");let y=355;rule(y);y+=24;
 for(const b of blocks){text(b.label+":",M,y,27,true,"#bcbcbc");y+=35;for(const line of b.lines){text(line,M,y,b.size);y+=45;}y+=23;}
 rule(y);y+=25;for(const [label,value,accent] of r.amounts){text(label,M,y,36,accent);text(value,W-M,y,36,accent,accent?"#ffd62a":"#ffffff","right");y+=62;}
 rule(y);y+=28;text("¡Gracias por confiar en nosotros!",C,y,31,false,"#f4f4f4","center");y+=51;text("WhatsApp: "+r.contact,C,y,30,false,"#f4f4f4","center");y+=53;text(r.disclaimer,C,y,26,false,"#a9a9a9","center");
}
function canvasBlob(canvas){return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("No se pudo crear la imagen.")),"image/png"));}
async function sendFile(canvas,format,folio){if(port){const id=++seq,data=canvas.toDataURL("image/png");if(data.length>3000000)throw Error("Comprobante demasiado grande.");await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(Error("Android no confirmó la preparación."));},18000);pending.set(id,{resolve,reject,timer});try{port.postMessage(JSON.stringify({id,format,png:data.slice(data.indexOf(",")+1)}));}catch(e){pending.delete(id);clearTimeout(timer);reject(e);}});return "Archivo preparado. Elige dónde compartirlo.";}
 if(format==="pdf")throw Error("Compartir PDF requiere la app Android.");
 const b=await canvasBlob(canvas),file=new File([b],"MoorePrint-"+folio.replace(/[^a-zA-Z0-9-]/g,"")+".png",{type:"image/png"});if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file]});return "Archivo preparado.";}const url=URL.createObjectURL(b),link=document.createElement("a");link.href=url;link.download=file.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);return "Imagen preparada para descargar.";
}
export function receiptPanel(order){return buildReceiptPanel({order});}
export function offlineReceiptPanel(makeModel,isUnlocked){return buildReceiptPanel({makeModel,isUnlocked});}
function buildReceiptPanel({order,makeModel,isUnlocked=()=>true}){
 const el=(tag,text="")=>{const x=document.createElement(tag);x.textContent=text;return x;};
 const details=el("details"),summary=el("summary",makeModel?"Nota sin conexión":"Comprobantes"),canvas=el("canvas"),status=el("p"),actions=el("div"),copy=el("button","Copiar texto"),png=el("button","Compartir imagen"),pdf=el("button","Compartir PDF"),kind=el("select"),paymentSelect=el("select"),paymentLabel=el("label","Selecciona el pago registrado"),plain=el("textarea");
 details.append(summary);let model;try{model=makeModel?makeModel():receiptModel(order);}catch(e){details.append(el("p",e.message));return details;}
 const choices=[["note","Nota de pedido"]];if(!makeModel){if(Number(order.paid_cents)>0)choices.push(["payment","Recibo de pago"]);if(Number(order.balance_cents)===0&&Number(order.total_cents)>0)choices.push(["settled","Pedido liquidado"]);}
 for(const [value,title] of choices){const o=el("option",title);o.value=value;kind.append(o);}
 kind.setAttribute("aria-label","Tipo de comprobante");kind.hidden=Boolean(makeModel);paymentLabel.append(paymentSelect);paymentLabel.hidden=true;canvas.className="receipt-preview";canvas.hidden=true;canvas.setAttribute("role","img");canvas.setAttribute("aria-label","Vista previa del comprobante");status.className="muted";status.setAttribute("role","status");plain.readOnly=true;plain.rows=8;plain.hidden=true;plain.setAttribute("aria-label","Texto del comprobante");actions.className="receipt-actions";const buttons=[copy,png,pdf];for(const b of buttons){b.type="button";b.className=b===png?"primary":"secondary";b.disabled=true;actions.append(b);}
 details.append(kind,paymentLabel,canvas,actions,status,plain);let revision=0,ready=false,payments=null,loading=null;
 async function loadPayments(){if(payments)return payments;if(!loading)loading=paymentHistory(order.request_id).then(rows=>{payments=rows;return rows;}).finally(()=>{loading=null;});return loading;}
 async function render(){const rev=++revision,choice=kind.value;ready=false;for(const b of buttons)b.disabled=true;canvas.hidden=true;plain.hidden=true;paymentLabel.hidden=choice!=="payment";status.textContent="Preparando comprobante…";try{
  let p=null;if(!makeModel&&choice==="payment"){const rows=await loadPayments();if(rev!==revision)return;if(!rows.length)throw Error("No hay pagos confirmados. Actualiza el pedido.");const selected=paymentSelect.value;paymentSelect.replaceChildren();for(const row of rows){const op=el("option",formatMXN(row.amount_cents)+" · "+paymentDate(row.created_at));op.value=row.id;paymentSelect.append(op);}if(rows.some(x=>x.id===selected))paymentSelect.value=selected;p=rows.find(x=>x.id===paymentSelect.value);}
  const next=makeModel?makeModel():receiptModel(order,choice,p),text=makeModel?modelText(next):receiptText(order,choice,p),buffer=el("canvas");await drawReceipt(buffer,next);if(rev!==revision||!isUnlocked()||!details.isConnected)return;
  canvas.width=buffer.width;canvas.height=buffer.height;canvas.getContext("2d").drawImage(buffer,0,0);model=next;plain.value=text;canvas.hidden=false;ready=true;for(const b of buttons)b.disabled=false;status.textContent="";
 }catch(e){if(rev===revision)status.textContent=e.message;}}
 details.addEventListener("toggle",()=>{if(details.open&&!ready)render();});kind.onchange=render;paymentSelect.onchange=render;
 copy.onclick=async()=>{if(!ready||!isUnlocked()||!details.isConnected)return;try{await navigator.clipboard.writeText(plain.value);status.textContent="Texto copiado. No se envió ningún mensaje.";}catch{plain.hidden=false;plain.focus();plain.select();status.textContent="Copia el texto manualmente.";}};
 for(const [b,format] of [[png,"png"],[pdf,"pdf"]])b.onclick=async()=>{if(!ready||!isUnlocked()||!details.isConnected)return;const rev=revision;b.disabled=true;try{status.textContent=await sendFile(canvas,format,model.folio);}catch(e){status.textContent=e.name==="AbortError"?"Acción cancelada.":e.message;}finally{if(rev===revision)b.disabled=false;}};
 return details;
}
