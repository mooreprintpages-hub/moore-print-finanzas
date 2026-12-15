import {periodReport,demand,addRecord} from "../../data/workshop.js";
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
  seq++;active=null;$("goals").reset();$("report").replaceChildren();$("goal-status").textContent="";
}
export async function report(bid){
  clearReport();if(!bid)return;
  const n=seq,root=$("report"),day=$("day").value,unit=$("period").value;
  root.textContent="Consultando movimientos…";
  try{
    const period=interval(day,unit),previous=interval(day,unit,-1);
    const [p,q]=(await Promise.all([periodReport(bid,period),periodReport(bid,previous)])).map(summarize);
    if(seq!==n)return;
    active={p,bid,period};
    if(p.target){
      const f=$("goals").elements;
      for(const [field,key] of [["sales","sales"],["target","savings"],["saved","reserved"]])f[field].value=(p.target[key]/100).toFixed(2);
      showGoal(p,p.target);
    }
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
    const seasons=el("details","","optional"),body=el("div");
    const year=Number(day.slice(0,4));
    seasons.append(el("summary","Demanda de "+year+" y "+(year-1)),body);
    seasons.ontoggle=async()=>{
      if(!seasons.open||body.childElementCount)return;
      body.textContent="Consultando…";
      try{
        const rows=await demand(bid,year);
        if(n!==seq)return;
        body.textContent=rows.length?"Pedidos registrados por mes. Los meses en curso son parciales.":"Sin pedidos en los dos años.";
        const names="Enero Febrero Marzo Abril Mayo Junio Julio Agosto Septiembre Octubre Noviembre Diciembre".split(" ");
        for(const r of rows)body.append(line(names[r.month_no-1],r.jobs+" vs. "+r.prior_jobs+" · "+mx(r.amount)));
        const peaks=rows.filter(r=>r.jobs>0&&r.prior_jobs>0);
        if(peaks.length>=3){
          const peak=peaks.sort((a,b)=>b.jobs+b.prior_jobs-a.jobs-a.prior_jobs)[0];
          body.append(el("p","Mayor volumen combinado entre meses con actividad en ambos años · "+names[peak.month_no-1]+". Revisa existencias antes de esa temporada.","notice"));
        }
      }catch(error){body.textContent=error.message;}
    };
    root.append(products,seasons);
  }catch(error){if(n===seq)root.textContent=error.message;}
}
function showGoal(p,t){
  $("goal-status").textContent="Faltan "+mx(Math.max(0,t.sales-p.sales))+" en entregas y "+mx(Math.max(0,t.savings-t.reserved))+" por separar.";
}
$("goals").onsubmit=async e=>{
  e.preventDefault();const d=fields(e.target),n=seq,submit=e.target.querySelector("button");
  submit.disabled=true;
  try{
    if(!active)throw Error("Consulta el periodo primero.");
    const {bid,period,p}=active;
    const target={sales:money(d.sales,"meta de ventas"),savings:money(d.target,"meta de ahorro"),reserved:money(d.saved,"ahorro separado")};
    await addRecord("targets",bid,{starts:period.from,until_date:period.until,
      sales_cents:target.sales,savings_cents:target.savings,reserved_cents:target.reserved});
    if(n===seq)showGoal(p,target);
  }catch(error){if(n===seq)$("goal-status").textContent=error.message;}
  finally{submit.disabled=false;}
};
