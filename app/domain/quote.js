// Monetary calculations use integer centavos and exact millimeter dimensions.
export function quoteLona(width,height,quantity,rateCents){
  function millimeters(value){
    if(typeof value!=="string"||!/^(?:0|[1-9]\d{0,2})(?:\.\d{1,3})?$/.test(value)) throw new RangeError("Medida en metros: máximo tres decimales.");
    const [whole,fraction=""]=value.split(".");
    const mm=BigInt(whole)*1000n+BigInt(fraction.padEnd(3,"0"));
    if(mm<1n||mm>100000n)throw new RangeError("Medida fuera de rango (0.001 a 100 m).");
    return mm;
  }
  if(!Number.isSafeInteger(quantity)||quantity<1||quantity>10000)throw new RangeError("Cantidad entre 1 y 10,000.");
  if(!Number.isSafeInteger(rateCents)||rateCents<1||rateCents>10000000)throw new RangeError("Tarifa inválida.");
  const raw=millimeters(width)*millimeters(height)*BigInt(rateCents);
  const step=500n*1000000n;
  const piece=((raw+step-1n)/step)*500n;
  const total=piece*BigInt(quantity);
  if(total>BigInt(Number.MAX_SAFE_INTEGER))throw new RangeError("Importe fuera de rango.");
  return {pieceCents:Number(piece),totalCents:Number(total)};
}
export const formatMXN = cents => new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(cents/100);
