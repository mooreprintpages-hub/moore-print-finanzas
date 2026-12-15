import {business,membership,quoteVariant} from "../../data/client.js";
import {addRecord,forProduct} from "../../data/workshop.js";
import {bases,compare,normalizeProduct,offerInput} from "../../domain/estimate.js";
import {proposal,authorizedDraft} from "../../domain/proposal.js";
import {draftKey,readDraft,writeDraft} from "../../domain/order-draft.js";
import {formatMXN as mx} from "../../domain/quote.js";
import {setupSession} from "../../shared/session.js";
import {setupNavigation} from "../../shared/navigation.js";
import {financeList} from "../../shared/lists.js";
import {$,el,line,button,options,fields,stamp} from "../../shared/operations-ui.js";
import {results} from "./result.js";

const nav=setupNavigation("calcular"),job=$("scenario"),offer=$("offer"),status=$("quote-status");
let bid=null,user=null,epoch=0,revision=0,lookup=0,searchTimer;
const examples=["DTF textil","DTF UV","Sublimación","Lona","Vinil de corte","Vinil impreso","Microperforado",
  "Playera","Sudadera","Taza","Gorra","Mandil","Frazada","Etiquetas","Stickers","Estireno","Coroplast",
  "Tarjetas de presentación","Notas de remisión","Bandera"];
const vendors=financeList("suppliers",$("vendors"),()=>bid,(root,rows)=>{
  options(offer.elements.supplier,[["","Seleccionar"],...rows.map(v=>[v.id,v.name])]);
  $("new-vendor").open=!rows.length;
  function show(){
    const v=rows.find(x=>x.id===offer.elements.supplier.value);
    root.textContent=[v?.contact,v?.location].filter(Boolean).join(" · ");
  }
  offer.elements.supplier.onchange=show;show();
});
const current=financeList("current",$("current"),()=>bid,(root,rows)=>{
  const all=new Set([...rows.map(r=>r.product),...examples.map(normalizeProduct)]);
  $("jobs").replaceChildren(...Array.from(all,n=>new Option(n,n)));
  for(const r of rows){
    const entry=el("article");
    entry.append(line(r.product+" · "+r.supplier_name,mx(r.rate_cents)+"/"+bases[r.basis]));
    const changed=r.previous_cents&&r.rate_cents>r.previous_cents&&r.previous_pack===r.pack_size
      &&r.previous_width===r.sheet_width&&r.previous_height===r.sheet_height;
    if(changed)entry.append(el("p","Subió de "+mx(r.previous_cents)+" a "+mx(r.rate_cents),"notice"));
    entry.append(el("p",(r.available?r.lead_days+" días":"No disponible")+" · "+stamp(r.created_at),"muted"));
    entry.append(button("Cotizar",()=>{
      job.elements.product.value=r.product;invalidate();loadTerms();job.scrollIntoView();job.elements.qty.focus();
    }),button("Actualizar oferta",()=>revise(r)));
    root.append(entry);
  }
});
const history=financeList("offers",$("history"),()=>bid,(root,rows)=>{
  for(const r of rows){
    const item=el("article");
    item.append(line(r.product+" · "+(r.mp2_suppliers?.name??"Proveedor"),mx(r.rate_cents)+"/"+bases[r.basis]),
      el("p",stamp(r.created_at)+" · "+(r.available?r.lead_days+" días":"No disponible"),"muted"));
    if(r.notes)item.append(el("p",r.notes));
    root.append(item);
  }
},()=>$("search-offers").value);
const proposals=financeList("proposals",$("proposals"),()=>bid,(root,rows)=>{
  for(const r of rows){
    const entry=el("article"),b=r.breakdown;
    const details=el("details");
    details.append(el("summary","Costos guardados"),line("Proveedor y viajes",mx(b.material+b.shipment+b.transit)),
      line("Mano de obra y materiales adicionales",mx(b.labor+b.extra)),
      line("Operación y entrega",mx(b.overhead+b.travel)));
    entry.append(line(r.description,mx(r.sale_cents)),el("p",r.supplier_name+" · "+stamp(r.created_at),"muted"),
      line("Costo estimado",mx(r.cost_cents)),details);
    if(r.order_id)entry.append(el("p","Pedido "+r.folio));
    else{
      const warning=el("p","","muted");
      entry.append(button("Autorizar para un pedido",()=>{
        try{const context=approval(r);if(context)toDraft(r,context);}
        catch(e){warning.textContent=e.message;}
      }),warning);
    }
    root.append(entry);
  }
});
const lists=[current,vendors,history,proposals];
function loadTab(){
  if(!bid)return;
  if(location.hash==="#historial"){history.ensure();proposals.ensure();}
  else if(location.hash==="#proveedores")vendors.ensure();
  else current.ensure();
}
window.addEventListener("hashchange",loadTab);
$("search-offers").oninput=()=>{
  clearTimeout(searchTimer);history.clear();searchTimer=setTimeout(()=>history.load(),300);
};
options(offer.elements.basis,Object.entries(bases));
function basisFields(){
  const basis=offer.elements.basis.value;
  $("pack").hidden=basis!=="pack";
  $("sheet-width").hidden=$("sheet-height").hidden=basis!=="sheet";
}
offer.elements.basis.onchange=basisFields;
async function revise(r){
  const e=epoch;
  await vendors.ensure();if(epoch!==e)return;
  const f=offer.elements;
  if(![...f.supplier.options].some(o=>o.value===r.supplier_id))f.supplier.add(new Option(r.supplier_name,r.supplier_id));
  const values={product:r.product,supplier:r.supplier_id,basis:r.basis,rate:r.rate_cents/100,
    minimum:r.minimum_milli/1000,pack:r.pack_size,sheetWidth:r.sheet_width,sheetHeight:r.sheet_height,
    days:r.lead_days,transit:r.transit_cents/100,freight:r.freight_cents/100,waste:r.waste,
    discount:r.discount,threshold:r.break_milli?r.break_milli/1000:"",quality:r.quality,reliability:r.reliability,
    notes:r.notes,available:r.available?"yes":"no"};
  for(const [k,v] of Object.entries(values))f[k].value=v??"";
  basisFields();f.supplier.onchange?.();nav.go("proveedores");
  $("save-status").textContent="Se conservará la versión anterior.";
}
function invalidate(){
  revision++;status.textContent="";$("result").replaceChildren();
}
job.oninput=invalidate;
const isBanner=product=>/^lonas?( |$)/.test(product);
function dimensions(rows,product){
  const has=(...b)=>rows.some(r=>b.includes(r.basis));
  const area=has("area","sheet")||isBanner(product);
  $("dimensions").hidden=!area&&!has("length");
  $("height").hidden=!area;
  $("layout").hidden=!has("sheet");
  $("volume").hidden=!has("litre");
  job.elements.step.disabled=isBanner(product);
  if(isBanner(product))job.elements.step.value="500";
}
async function loadTerms(){
  const n=++lookup,product=normalizeProduct(job.elements.product.value);
  dimensions([],product);
  if(!product||!bid)return;
  try{
    const rows=await forProduct(bid,product);
    if(n!==lookup)return;
    dimensions(rows,product);
    if(!rows.length)missing(product);
  }catch(e){if(n===lookup)status.textContent=e.message;}
}
function missing(product){
  status.replaceChildren(el("p","Falta el costo de proveedor para “"+product+"”."),
    button("Registrar oferta",()=>{offer.elements.product.value=product;nav.go("proveedores");}));
}
job.elements.product.oninput=()=>{lookup++;};
job.addEventListener("invalid",e=>{
  if($("extras").contains(e.target))$("extras").open=true;
},true);
job.elements.product.onchange=loadTerms;
function approval(r){
  const key=draftKey(user,bid),prev=readDraft(sessionStorage,key);
  if(prev?.pending)throw Error("Confirma el pedido pendiente antes de usar otro precio.");
  if(r.sale_cents<r.cost_cents&&!confirm("La propuesta está por debajo del costo. ¿Usar este precio de todas formas?"))return null;
  if(!confirm("¿Autorizar "+mx(r.sale_cents)+" solo para este borrador?"+(prev?" Se conservará el cliente y se sustituirá el trabajo.":"")))return null;
  return {key,prev};
}
function toDraft(r,{key,prev}){
  writeDraft(sessionStorage,key,authorizedDraft(bid,prev,r));
  location.href="../#nuevo";
}
job.onsubmit=async e=>{
  e.preventDefault();invalidate();
  const n=revision,d=fields(job),product=normalizeProduct(d.product);
  lookup++;
  const submit=job.querySelector("button");
  submit.disabled=true;status.textContent="Consultando ofertas…";
  try{
    const offers=await forProduct(bid,product);
    if(n!==revision)return;
    if(!offers.length){missing(product);return;}
    dimensions(offers,product);
    if(isBanner(product))d.step="500";
    const comparison=compare(offers,d);
    status.textContent=comparison.best?"Propuestas para "+d.qty+" piezas.":"Revisa las medidas y condiciones.";
    const saved=new Map();
    results($("result"),comparison,async(r,index,use)=>{
      if(n!==revision)return false;
      const data=proposal(d,comparison,r,index),key=r.offer.id+":"+index;
      const context=use?approval(data):null;
      if(use&&!context)return false;
      if(!saved.has(key)){
        const row=await addRecord("estimates",bid,data);
        if(n!==revision)return false;
        saved.set(key,row);proposals.clear();
      }
      if(use)toDraft(saved.get(key),context);
      return true;
    });
    status.scrollIntoView();
    if(comparison.best&&["lona","lonas"].includes(product)){
      try{
        const q=await quoteVariant({p_business:bid,p_product:"lona",p_variant:"standard",
          p_quantity:Number(d.qty),p_width:Number(d.width),p_height:Number(d.height)});
        if(n!==revision||!q.total_cents)return;
        const total=Number(q.total_cents);
        status.append(el("p","Tarifa vigente por el pedido "+mx(total)+"."),
          button("Comparar con esta tarifa",()=>{
            job.elements.manual.value=(total/100).toFixed(2);job.requestSubmit();
          }));
      }catch{if(n===revision)status.append(el("p","No se pudo consultar la tarifa vigente."));}
    }
  }catch(error){if(n===revision)status.textContent=error.message;}
  finally{submit.disabled=false;}
};
function save(form,type,build,after){
  form.onsubmit=async e=>{
    e.preventDefault();const n=epoch,b=form.querySelector("button.primary"),msg=$("save-status");
    b.disabled=true;msg.textContent="Guardando…";
    try{
      const row=await addRecord(type,bid,build(fields(form)));
      if(n!==epoch)return;
      form.reset();invalidate();await after(row,n);
      if(n===epoch)msg.textContent="Registro guardado.";
    }catch(error){if(n===epoch){msg.textContent=error.message;msg.scrollIntoView();}}
    finally{b.disabled=false;}
  };
}
save($("supplier"),"suppliers",d=>({name:d.name.trim(),contact:d.contact.trim()||null,location:d.location.trim()||null}),
  async (v,n)=>{
    await vendors.load();if(n!==epoch)return;
    const field=offer.elements.supplier;
    if(![...field.options].some(o=>o.value===v.id))field.add(new Option(v.name,v.id));
    field.value=v.id;field.onchange?.();
  });
save(offer,"offers",offerInput,async row=>{
  basisFields();history.clear();current.clear();job.elements.product.value=row.product;
  nav.go("calcular");loadTerms();loadTab();
});
setupSession(async id=>{
  epoch++;user=id;bid=await business();
  if(await membership(bid)!=="owner")throw Error("Solo el propietario puede consultar costos.");
  $("workspace").hidden=false;nav.refresh();loadTab();
},()=>{
  epoch++;lookup++;bid=user=null;clearTimeout(searchTimer);invalidate();
  for(const list of lists)list.clear();
  for(const form of [job,offer,$("supplier")])form.reset();
  $("jobs").replaceChildren();offer.elements.supplier.replaceChildren();$("search-offers").value="";
  $("save-status").textContent="";basisFields();dimensions([],"");$("workspace").hidden=true;
});
