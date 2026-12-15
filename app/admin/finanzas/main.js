import {setupSession} from "../../shared/session.js";
import {business,membership} from "../../data/client.js";
import {addRecord,minimumStock} from "../../data/workshop.js";
import {localDay} from "../../domain/dashboard.js";
import {formatDate} from "../../domain/work-queue.js";
import {formatMXN as mx} from "../../domain/quote.js";
import {money} from "../../domain/estimate.js";
import {parseMoney} from "../../domain/orders.js";
import {methods,units,categories,quantity,totals} from "../../domain/finance.js";
import {financeList} from "../../shared/lists.js";
import {$,el,line,moneyLine,button,stamp,options,fields} from "../../shared/operations-ui.js";
import {report,clearReport} from "./report.js";
import {orderPicker} from "./picker.js";

let bid=null,epoch=0,busy=false;
const account=()=>bid,display=(pairs,key)=>Object.fromEntries(pairs)[key]??key;
const expense=$("expense"),purchase=$("purchase"),usage=$("usage");
const pickers={gastos:orderPicker("expense",account),inventario:orderPicker("usage",account)};
const groups=new Map();
function list(group,type,id,render){
  const entry=financeList(type,$(id),account,render);
  if(!groups.has(group))groups.set(group,[]);
  groups.get(group).push(entry);
}
function minimum(value){
  if(!value)return null;
  return value==="0"?0:quantity(value);
}
function article(root,title,...children){
  const item=el("article");item.append(el("h3",title),...children);root.append(item);return item;
}
function vendors(id,form,group,label){
  list(group,"suppliers",id,(_,rows)=>{
    options($(form).elements.supplier,[["",label],...rows.map(x=>[x.id,x.name])]);
  });
}
vendors("purchase-vendors","purchase","inventario","Elige proveedor");
vendors("payable-vendors","payable","cuentas","Sin asignar");
list("inventario","materials","stock",(root,rows)=>{
  options(purchase.elements.material,[["","Seleccionar"],...rows.map(x=>[x.id,x.name+" · "+display(units,x.unit)])]);
  for(const r of rows){
    const item=article(root,r.name,line("Disponible",r.remaining+" "+display(units,r.unit)));
    if(r.reorder_at!==null&&r.remaining<=r.reorder_at)item.append(el("p","Revisar compra · Mínimo "+r.reorder_at,"notice"));
    const control=el("input");control.value=r.reorder_at??"";control.inputMode="numeric";
    const details=el("details"),label=el("label","Avisar en esta cantidad o menos. Vacío quita el aviso.");
    label.append(control);
    const save=button("Guardar mínimo",()=>perform(save,()=>minimumStock(bid,r.id,minimum(control.value))));
    details.append(el("summary","Mínimo · "+(r.reorder_at??"Sin configurar")),label,save);item.append(details);
  }
});
list("inventario","lots","lots",(root,rows)=>{
  options(usage.elements.lot,[["","Elegir lote"],...rows.filter(x=>x.remaining_quantity>0)
    .map(x=>[x.id,x.material_name+" · "+x.id.slice(0,8)+" · "+x.remaining_quantity+" disponibles"])]);
  for(const r of rows)article(root,r.material_name+" · "+r.id.slice(0,8),
    el("span",r.supplier_name+" · "+stamp(r.created_at),"muted"),
    line("Comprado",r.quantity+" "+display(units,r.unit)+" · "+mx(r.cost_cents)),
    line("Disponible",r.remaining_quantity+" · "+mx(r.remaining_cost_cents)));
});
list("gastos","expenses","expense-list",(root,rows)=>{
  for(const r of rows)article(root,r.description,
    line(display(categories,r.category),mx(r.amount_cents)),
    el("span",stamp(r.created_at)+" · "+display(methods,r.method),"muted"));
});
list("rentabilidad","margins","margins",(root,rows)=>{
  for(const r of rows){
    const item=article(root,r.product_id,el("span",r.folio,"muted"),moneyLine("Acordado",r.total_cents),
      moneyLine("Material",r.material_cost_cents),moneyLine("Gasto directo",r.direct_expense_cents));
    if(r.estimated_cents){
      item.append(moneyLine("Estimado · "+r.supplier_name,r.estimated_cents));
      const excess=r.material_cost_cents+r.direct_expense_cents-r.estimated_cents;
      if(excess>0)item.append(el("p","Ya rebasaste el costo estimado por "+mx(excess)+". Revisa tu siguiente cotización.","notice"));
    }
    item.append(r.material_cost_cents||r.direct_expense_cents?
      moneyLine("Contribución parcial",r.contribution_cents):el("p","Faltan costos directos.","notice"));
  }
});
list("maquinas","service_log","services",(root,rows)=>{
  for(const r of rows)article(root,r.machine,el("p",r.description),line("Próxima revisión",formatDate(r.next_date)),
    el("span",stamp(r.created_at),"muted"));
});
list("caja","counts","counts",(root,rows)=>{
  for(const r of rows)article(root,stamp(r.created_at),moneyLine("Fondo",r.opening_cents),
    moneyLine("Esperado",r.expected_cents),moneyLine("Contado",r.counted_cents),
    moneyLine("Diferencia",r.counted_cents-r.expected_cents));
});
list("caja","flow","flow",(root,rows)=>{
  const total=totals(rows);
  const sum=key=>rows.reduce((s,x)=>s+x[key],0);
  for(const r of [{...total,method:"Todos",personal_cents:sum("personal_cents"),equipment_cents:sum("equipment_cents")},...rows]){
    article(root,display(methods,r.method),moneyLine("Cobrado",r.received_cents),moneyLine("Compras",r.purchases_cents),
      moneyLine("Gastos de negocio",r.expenses_cents),moneyLine("Retiros personales",r.personal_cents),
      moneyLine("Equipo",r.equipment_cents),moneyLine("Flujo",r.net_flow_cents));
  }
});
list("cuentas","pending","pending",(root,rows)=>{
  for(const r of rows){
    const overdue=r.due_date<localDay(new Date());
    const item=article(root,r.description,
      el("p",(r.supplier_name??"Sin proveedor")+" · "+(overdue?"Venció ":"Vence ")+formatDate(r.due_date),overdue?"notice":"muted"),
      moneyLine("Saldo",r.amount_cents));
    const detail=el("details"),form=el("form");
    detail.append(el("summary","Registrar liquidación"),form);
    for(const [name,title,pairs] of [["category","Categoría",categories.filter(([v])=>!["personal","equipment"].includes(v))],
        ["method","Método",methods],["fixed","Tipo",[["no","Variable"],["yes","Fijo"]]]]){
      const select=el("select"),label=el("label",title);select.name=name;options(select,pairs);
      label.append(select);form.append(label);
    }
    const pay=el("button","Confirmar pago registrado","primary");form.append(pay);item.append(detail);
    form.onsubmit=e=>{
      e.preventDefault();const d=fields(form);
      if(!confirm("¿Ya pagaste "+mx(r.amount_cents)+" por "+r.description+"? Se registrará una sola salida."))return;
      perform(pay,()=>addRecord("expenses",bid,{payable_id:r.id,amount_cents:r.amount_cents,description:r.description,
        category:d.category,method:d.method,fixed:d.fixed==="yes",order_id:null}));
    };
  }
});
async function openSection(id,force=false){
  const entries=groups.get(id);
  if(!bid||!entries||!$(id).open)return;
  await Promise.all([...entries.map(list=>force?list.load():list.ensure()),pickers[id]?.load()]);
}
for(const id of groups.keys())$(id).ontoggle=()=>openSection(id);
function followHash(){
  const id=location.hash.slice(1);
  if(bid&&groups.has(id)){$(id).open=true;$(id).scrollIntoView();}
}
window.addEventListener("hashchange",followHash);
for(const link of document.querySelectorAll(".actions a"))link.onclick=()=>{if(link.hash===location.hash)followHash();};
function refresh(){
  return Promise.all([report(bid),...Array.from(groups.keys(),id=>openSection(id,true))]);
}
function notify(text,control){
  const msg=$("message");
  const group=control?.closest("details.panel");
  if(group)group.querySelector("summary").after(msg);else $("resumen").before(msg);
  msg.textContent=text;msg.scrollIntoView({block:"nearest"});
}
async function perform(control,fn){
  if(busy||!bid)return;
  const e=epoch;
  busy=true;control.disabled=true;
  try{
    await fn();
    if(e!==epoch)return;
    notify("Registro confirmado.",control);
    await refresh();
  }catch(error){
    if(e===epoch)notify(error.status===409?"Ya existe un registro equivalente. Actualiza para revisar el historial.":error.message,control);
  }finally{if(e===epoch)busy=false;control.disabled=false;}
}
function bind(id,type,build){
  const form=$(id);
  form.onsubmit=e=>{
    e.preventDefault();const data=fields(form),n=epoch;
    perform(form.querySelector("button.primary"),async()=>{
      const payload=build(data);
      await addRecord(type,bid,payload);
      if(n!==epoch)return;
      form.reset();
      if(id==="usage")pickers.inventario.reset();
      if(id==="expense"){pickers.gastos.reset();expenseMode();}
    });
  };
}
options(expense.elements.category,categories);
options(expense.elements.method,methods);
options(purchase.elements.method,methods);
options($("material").elements.unit,units);
function expenseMode(){
  const category=expense.elements.category.value;
  const special=["personal","equipment"].includes(category);
  $("fixed-label").hidden=special;
  $("expense-destination").hidden=special||expense.elements.fixed.value==="yes";
}
expense.elements.category.onchange=()=>{
  expense.elements.fixed.value=expense.elements.category.value==="rent"?"yes":"no";expenseMode();
};
expense.elements.fixed.onchange=expenseMode;
bind("material","materials",d=>({name:d.name.trim(),unit:d.unit,reorder_at:minimum(d.minimum)}));
bind("purchase","purchases",d=>({supplier_id:d.supplier,material_id:d.material,quantity:quantity(d.qty),cost_cents:parseMoney(d.cost),method:d.method}));
bind("usage","usage",d=>({purchase_id:d.lot,order_id:d.order||null,kind:d.order?"order":"waste",quantity:quantity(d.qty)}));
bind("expense","expenses",d=>({order_id:$("expense-destination").hidden?null:d.order||null,
  category:d.category,description:d.description.trim(),amount_cents:parseMoney(d.amount),method:d.method,
  fixed:!$("fixed-label").hidden&&d.fixed==="yes"}));
bind("payable","payables",d=>({supplier_id:d.supplier||null,description:d.description.trim(),amount_cents:parseMoney(d.amount),due_date:d.due}));
bind("count","counts",d=>({opening_cents:money(d.opening,"fondo inicial"),counted_cents:money(d.counted,"efectivo contado")}));
bind("service","service_log",d=>({machine:d.machine.trim(),description:d.description.trim(),next_date:d.next}));
$("refresh").onclick=()=>{if(!busy)refresh();};
$("day").onchange=$("period").onchange=()=>report(bid);
setupSession(async()=>{
  epoch++;const id=await business();
  if(await membership(id)!=="owner")throw Error("Solo el propietario puede acceder a finanzas.");
  bid=id;$("day").value=localDay(new Date());$("workspace").hidden=false;expenseMode();
  await refresh();followHash();
},()=>{
  epoch++;busy=false;bid=null;clearReport();
  for(const list of Array.from(groups.values()).flat())list.clear();
  for(const picker of Object.values(pickers))picker.reset();
  for(const form of $("workspace").querySelectorAll("form"))form.reset();
  for(const id of ["purchase","payable","usage"])for(const select of $(id).querySelectorAll("select:not([name=method])"))select.replaceChildren();
  $("message").textContent="";$("workspace").hidden=true;
});
