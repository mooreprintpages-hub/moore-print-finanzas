---
name: mooreprint-precios-costos
description: "Implementa o revisa reglas de cotización, tarifas, redondeos, costos de producción, mínimos y márgenes de Moore Print."
---

# mooreprint-precios-costos

- Usa importes en centavos MXN, convierte unidades al servidor, valida medidas y cantidades y guarda la regla aplicada en la cotización. Una tarifa nueva no reescribe un precio acordado.
- Distingue estimado, cotización aceptada y costo interno. Sin regla vigente aprobada, deja «Por cotizar». La referencia anterior de lona de $85/m² es de prueba hasta confirmar tarifa, mínimos, redondeo, impuestos si aplican y alcance con la dueña.
- Para la regla histórica de lona, redondea hacia arriba al siguiente múltiplo de $5 por pieza y después multiplica, si la dueña confirma que sigue vigente. Prueba equivalencia cm/m y varias piezas. Trata acabados, estructura, diseño y envío según reglas aprobadas.
- Separa costo real de compra mínima, consumo imputado al trabajo y sobrante utilizable confirmado. No conviertas un cálculo de costo o una cotización previa en tarifa general; una IA tampoco fija precios.
- Si falta una tasa o excepción, registra la duda y no inventes descuentos, márgenes ni importes.
