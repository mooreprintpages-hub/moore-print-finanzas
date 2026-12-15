import {periodReport} from "../../data/workshop.js";
import {summarize,interval} from "../../domain/period.js";
import {formatDate} from "../../domain/work-queue.js";
import {formatMXN as mx} from "../../domain/quote.js";
import {money} from "../../domain/estimate.js";
import {$,el,line,moneyLine,fields} from "../../shared/operations-ui.js";

const range=r=>formatDate(r.from)+(r.from===r.last?"":" – "+formatDate(r.last));
const indicators=[
  ["orders","Pedidos registrados"],["sales","Ventas entregadas"],["received","Cobros y anticipos"],
  ["bought","Compras pagadas"],["direct_paid","Gastos directos pagados"],["fixed","Gastos fijos"],
  ["variable","Gastos generales variables"],["personal","Retiros personales"],["equipment","Inversión en equipo"],
  ["cash","Flujo neto"],["costs","Costos de entregas"],["waste","Merma"],
  ["gross","Ganancia bruta parcial"],["operating","Resultado operativo parcial"]
];
let seq=0,active=null;
export function clearReport(){
  seq++;active=null;$("report").replaceChildren();$("goal-status").textContent="";
}
export async function report(bid){
  clearReport();if(!bid)return;
  const n=seq,root=$("report"),day=$("day").value,unit=$("period").value;
  root.textContent="Consultando movimientos…";
  try{
    const period=interval(day,unit),previous=interval(day,unit,-1);
    const [p,q]=(await Promise.all([periodReport(bid,period),periodReport(bid,previous)])).map(summarize);
    if(seq!==n)return;
    active=p;
    const hero=el("div","","price-heading");
    hero.append(el("span","Flujo neto · "+range(period),"eyebrow"),
      el("strong",mx(p.cash)),el("span","Entró "+mx(p.received)+" · Salió "+mx(p.received-p.cash)));
    root.replaceChildren(hero,moneyLine("Ventas entregadas",p.sales),moneyLine("Costo registrado de entregas",p.costs));
    if(p.missing)root.append(el("p","Faltan costos de "+p.missing+" entregas. No se calcula ganancia del periodo.","notice"));
    else root.append(moneyLine("Resultado operativo parcial",p.operating));
    root.append(el("p","No hay utilidad neta confirmada. Las entregas se reconocen por fecha de entrega efectiva. Los costos y gastos pueden estar incompletos.","muted"));
    const comparison=el("details","","optional");
    comparison.append(el("summary","Desglose y periodo anterior"),el("p","Actual "+range(period)+" · Anterior "+range(previous),"muted"));
    const grid=el("div","","comparison");
    grid.append(el("b","Concepto"),el("b","Actual"),el("b","Anterior"));
    for(const [key,title] of indicators){
      const amount=r=>r.missing&&["gross","operating"].includes(key)?"Pendiente":mx(r[key]);
      grid.append(el("span",title),el("span",amount(p)),el("span",amount(q)));
    }
    comparison.append(grid,el("p","Flujo = cobros menos salidas pagadas. Bruta = entregas menos materiales consumidos y gastos directos de esas entregas. Resultado parcial = bruta menos gastos generales y merma. Las compras no se restan dos veces.","muted"));
    if(p.threshold!==null)comparison.append(moneyLine("Punto de equilibrio estimado",p.threshold),
      el("p","Supone el mismo margen de contribución y que los costos directos varían con la venta. No incluye gastos sin registrar.","muted"));
    else comparison.append(el("p","Para estimar el punto de equilibrio hacen falta costos de entrega, gastos fijos y contribución positiva.","muted"));
    if(q.spending&&p.spending>q.spending)comparison.append(el("p","Los gastos pagados superan al periodo anterior en "+mx(p.spending-q.spending)+". Verifica compras extraordinarias y el avance del periodo.","notice"));
    root.append(comparison);
    const products=el("details","","optional");products.append(el("summary","Resultados por producto"));
    if(!p.products.length)products.append(el("p","Sin entregas registradas."));
    for(const r of p.products){
      const name=r.product_id==="libre"?"Pedidos de descripción libre":r.product_id;
      products.append(line(name+" · "+r.jobs+" trabajos",r.missing?"Costos pendientes":mx(r.sales-r.costs)+" brutos"));
      if(r.costs>r.sales)products.append(el("p","Revisa el precio. Los costos directos superan las ventas.","notice"));
    }
    root.append(products);
  }catch(error){if(n===seq)root.textContent=error.message;}
}
$("goals").onsubmit=e=>{
  e.preventDefault();const d=fields(e.target);
  try{
    if(!active)throw Error("Consulta el periodo primero.");
    const sales=money(d.sales,"meta de ventas"),target=money(d.target,"meta de ahorro"),saved=money(d.saved,"ahorro separado");
    $("goal-status").textContent="Faltan "+mx(Math.max(0,sales-active.sales))+" en entregas y "+mx(Math.max(0,target-saved))+" por separar. Simulación sin movimientos.";
  }catch(error){$("goal-status").textContent=error.message;}
};
