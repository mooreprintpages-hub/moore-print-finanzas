import {dailyBrief} from "../data/workshop.js";
import {summarize} from "../domain/period.js";
import {formatMXN} from "../domain/quote.js";
import {units} from "../domain/finance.js";
import {orderHistory} from "../data/client.js";
import {eventLines} from "../domain/work-tracking.js";
import {formatDate} from "../domain/work-queue.js";
import {el,button,stamp} from "./operations-ui.js";

export function daily(root,bid,today,d,owner,filter) {
  root.replaceChildren();
  const [label,count,target]=d.overdue?["entregas atrasadas",d.overdue,"overdue"]:
    d.due_today?["entregas para hoy",d.due_today,"today"]:
    d.blocked?["pedidos detenidos",d.blocked,"blocked"]:
    d.design?["diseños pendientes",d.design,"design"]:["pedidos por terminar",d.active,"active"];
  const singular={overdue:"entrega atrasada",today:"entrega para hoy",blocked:"pedido detenido",design:"diseño pendiente",active:"pedido por terminar"};
  const go=button(count?count+" "+(count===1?singular[target]:label)+"  ›":"Sin pedidos abiertos",()=>filter(target));
  go.className="priority-link";
  root.append(el("span","Prioridad de hoy","eyebrow"),go);
  if(!owner)return;
  const details=el("details"),body=el("div"),cash=el("p","Consultando movimientos…","muted");
  details.append(el("summary","Compras, clientes y avisos"),body);
  root.append(cash,details);
  dailyBrief(bid,today).then(info=>{
    if(!root.contains(cash))return;
    const report=summarize(info.today);
    cash.textContent="Cobrado hoy "+formatMXN(report.received)+" · Flujo "+formatMXN(report.cash);
    const add=t=>body.append(el("p",t));
    add("Entregado hoy "+formatMXN(report.sales)+" · "+(report.missing?"Faltan costos de "+report.missing+" pedidos.":
      "Resultado parcial "+formatMXN(report.operating)+" según lo registrado."));
    if(report.target)add("Meta de entregas de hoy "+formatMXN(report.target.sales)+" · Falta "+
      formatMXN(Math.max(0,report.target.sales-report.sales)));
    add("Por pagar "+formatMXN(info.payable)+" · "+info.due_soon+" vencidos o próximos a 7 días.");
    if(info.supplier||info.material)add("Detenidos por proveedor "+info.supplier+" · Por material "+info.material);
    if(info.low)add(info.low+" insumos en el mínimo o por debajo. Revisa existencias antes de comprar.");
    for(const r of info.materials??[])add(r.name+" · "+r.remaining+" "+Object.fromEntries(units)[r.unit]);
    for(const r of info.service??[])add("Mantenimiento de "+r.machine+" · "+formatDate(r.next_date));
    if(info.increases)add(info.increases+" alzas en precios de proveedores. Revisa tus cotizaciones.");
    for(const r of info.batches??[])add("Revisa si puedes agrupar "+r.jobs+" pedidos de "+r.product_id+" · "+r.variant_id+". Confirma material y entrega.");
    for(const r of info.repeated??[])add(r.name+" · "+r.jobs+" pedidos en 90 días.");
    const link=el("a","Ver finanzas y existencias ›","text-link");link.href="./finanzas/";body.append(link);
  }).catch(()=>{cash.textContent="Resumen de dinero no disponible. Actualiza para reintentar.";details.hidden=true;});
}
export function historyPanel(id){
  const panel=el("details"),body=el("div"),status=el("p","","muted");
  const more=button("Ver cambios anteriores",load);
  let cursor=null,busy=false;
  async function load(){
    if(busy)return;
    busy=true;more.disabled=true;status.textContent="Consultando…";
    try{
      const page=await orderHistory(id,cursor);
      for(const event of page.rows){
        const row=el("div","","history-row");
        row.append(el("p",stamp(event.created_at),"muted"),...eventLines(event).map(t=>el("p",t)));
        body.append(row);cursor=event.id;
      }
      status.textContent=body.childElementCount?"":"Sin cambios registrados.";
      more.hidden=!page.more;
    }catch(e){status.textContent=e.message;more.hidden=false;}
    finally{busy=false;more.disabled=false;}
  }
  more.hidden=true;
  panel.append(el("summary","Historial de cambios"),body,status,more);
  panel.ontoggle=()=>{if(panel.open&&!cursor)load();};
  return panel;
}
