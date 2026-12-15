const iso=d=>d.toISOString().slice(0,10);
export function interval(day,unit,offset=0) {
  const d=new Date(day+"T00:00:00Z");
  if(iso(d)!==day)throw Error("Fecha no válida.");
  const move=n=>{
    if(unit==="year")d.setUTCFullYear(d.getUTCFullYear()+n,0,1);
    else if(unit==="month")d.setUTCMonth(d.getUTCMonth()+n,1);
    else if(unit==="week")d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7+7*n);
    else if(unit==="day")d.setUTCDate(d.getUTCDate()+n);
    else throw Error("Periodo no válido.");
  };
  move(offset);const from=iso(d);move(1);
  const until=iso(d);d.setUTCDate(d.getUTCDate()-1);
  return {from,until,last:iso(d)};
}
export function summarize(p) {
  const {orders,received,bought,personal,equipment,fixed,variable,direct_paid,waste,sales,costs,missing}=p;
  const input=[orders,received,bought,personal,equipment,fixed,variable,direct_paid,waste,sales,costs,missing];
  if(!input.every(n=>Number.isSafeInteger(n)&&n>=0))throw Error("Informe incompleto o importes fuera de rango.");
  const spending=direct_paid+fixed+variable;
  const cash=received-bought-spending-personal-equipment;
  const gross=sales-costs,contribution=gross-variable-waste;
  const operating=contribution-fixed;
  if (![spending,cash,operating].every(Number.isSafeInteger))throw Error("Importe fuera de rango.");
  const threshold=contribution>0&&fixed>0&&!missing
    ? Number((BigInt(fixed)*BigInt(sales)+BigInt(contribution)-1n)/BigInt(contribution)):null;
  return {...p,spending,cash,gross,operating,threshold:Number.isSafeInteger(threshold)?threshold:null};
}
