import {bases} from "../../domain/estimate.js";
import {formatMXN as mx} from "../../domain/quote.js";
import {el,line,button,moneyLine} from "../../shared/operations-ui.js";

const names=["Mínimo","Económico","Recomendado","Mayor margen"];
const vendor=r=>r.offer.supplier_name+" · "+bases[r.offer.basis];
const margin=r=>r.margin.toFixed(1)+"%";
function analysis(root,r,s,authorize){
  root.replaceChildren();
  const title=el("div","","price-heading");
  title.append(el("span","Total recomendado · Estimado","eyebrow"),
    el("strong",mx(r.prices[2].price)),el("span",vendor(r)+" · "+mx(r.prices[2].each)+" por pieza"));
  root.append(title,moneyLine("Costo estimado",r.cost));
  if(r.manual){
    const warning=r.manual.profit<0?"Pierdes "+mx(-r.manual.profit)+" porque tu precio no cubre los costos.":
      r.manual.price<r.prices[2].price?"Tu precio queda por debajo del objetivo de "+s.margins[1]+"%.":"Tu precio alcanza el margen objetivo.";
    root.append(el("p",warning,"notice"),line("Tu precio "+mx(r.manual.price),mx(r.manual.profit)+" · "+margin(r.manual)));
  }
  const regular=r.manual?.price??r.prices[2].price;
  const room=regular-r.prices[1].price;
  if(room>0){
    const discount=Number(BigInt(room)*100n/BigInt(regular));
    if(discount>0)root.append(el("p","Promoción posible · Hasta "+discount+"% sobre "+mx(regular)+
      " para esta cantidad, conservando al menos "+s.margins[0]+"% de margen estimado. Vuelve a calcular si cambia el pedido.","muted"));
  }
  const table=el("div","","price-table");
  table.append(line("Venta total","Ganancia estimada"));
  for(const [i,p] of r.prices.entries()){
    const row=line(names[i]+" · "+mx(p.price),mx(p.profit)+" · "+margin(p));
    table.append(row);
  }
  const details=el("details");
  details.append(el("summary","Desglose y rendimiento"),
    line("Compra",r.units.toLocaleString("es-MX",{maximumFractionDigits:6})+" × "+mx(r.offer.rate_cents)),
    line("Merma · Descuento",r.offer.waste+"% · "+r.discount+"%"),
    line("Mínimo de compra",String(r.offer.minimum_milli/1000)),
    moneyLine("Proveedor",r.material),moneyLine("Envío",r.offer.freight_cents),
    moneyLine("Traslado",r.offer.transit_cents),moneyLine("Trabajo",s.labor),
    moneyLine("Material adicional",s.extra),moneyLine("Operación",s.overhead),moneyLine("Entrega",s.travel));
  if(r.layout)details.append(el("p",r.layout.count+" por planilla · "+r.layout.cols+" columnas × "+r.layout.rows+" filas"+
    (r.layout.rotated?" · Girado":"")+" · "+(r.layout.utilization*100).toFixed(1)+"% de área útil ocupada."));
  if(r.offer.basis==="pack")details.append(el("p",r.offer.pack_size+" piezas por presentación."));
  const choice=el("select");
  choice.setAttribute("aria-label","Precio propuesto");
  r.prices.forEach((p,i)=>choice.add(new Option(names[i]+" · "+mx(p.price),p.price)));
  if(r.manual)choice.add(new Option("Mi precio · "+mx(r.manual.price),r.manual.price));
  choice.selectedIndex=2;
  const label=el("label","Propuesta pendiente de tu autorización");label.append(choice);
  const msg=el("p","","muted");
  async function save(use){
    accept.disabled=keep.disabled=choice.disabled=true;
    try{
      const saved=await authorize(r,choice.selectedIndex,use);
      if(saved)msg.textContent="Propuesta guardada en Historial.";
    }catch(error){msg.textContent=error.message;}
    finally{accept.disabled=keep.disabled=choice.disabled=false;}
  }
  const accept=button("Usar en un borrador",()=>save(true));
  const keep=button("Guardar pendiente",()=>save(false));
  keep.className="secondary full";
  accept.className="primary full";
  root.append(table,details,label,accept,keep,msg,el("p","No cambia tarifas ni registra una venta.","muted"));
}
export function results(root,comparison,authorize){
  const {s,rows,excluded,best}=comparison;
  root.replaceChildren();
  if(best){
    const panel=el("article","","panel");
    const detail=el("section"),select=el("select");
    select.setAttribute("aria-label","Ver costos del proveedor");
    const {cheapest,fastest,profitable,balanced,reference}=best;
    panel.append(el("h2","Opciones para este pedido"),
      line("Menor costo",vendor(cheapest)+" · "+mx(cheapest.cost)),
      line("Más rápido",vendor(fastest)+" · "+fastest.offer.lead_days+" días"),
      line("Mejor resultado a "+mx(reference),vendor(profitable)+" · "+mx(profitable.reference.profit)),
      line("Equilibrio",balanced?vendor(balanced)+" · "+balanced.score.toFixed(1)+"/100":"Faltan calidad y puntualidad"));
    const why=el("details");
    why.append(el("summary","Cómo se eligieron"),el("p","Se comparan costos completos y días de entrega. A igualdad de precio, el menor costo deja mayor ganancia. Para equilibrio se ponderan costo 40%, rapidez 25%, calidad 20% y puntualidad 15%. Solo participan ofertas con ambas evaluaciones."));
    if(balanced)why.append(el("p",mx(balanced.cost)+" · "+balanced.offer.lead_days+" días · Calidad "+balanced.offer.quality+"/5 · Puntualidad "+balanced.offer.reliability+"%."));
    rows.forEach((r,i)=>select.add(new Option(vendor(r)+" · "+mx(r.cost)+" · "+r.offer.lead_days+" días",i)));
    select.selectedIndex=rows.indexOf(balanced||cheapest);
    select.onchange=()=>analysis(detail,rows[select.selectedIndex],s,authorize);
    select.onchange();
    panel.append(why,el("h3","Revisar una oferta"),select,detail);
    root.append(panel);
  }
  if(excluded.length){
    root.append(el("h3","Fuera de comparación"));
    for(const x of excluded)root.append(el("p",vendor(x)+" · "+x.reason));
  }
}
