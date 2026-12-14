---
name: mooreprint-admin-operacion
description: "Construye y revisa el panel Admin, su uso en mostrador y el recorrido de solicitudes, diseños, cobros y entregas."
---

# mooreprint-admin-operacion

- Vista Hoy: primero las nuevas solicitudes, lo vencido y lo que se entrega. Busca por folio y conserva el mismo folio al pasar de solicitud a pedido.
- Separa el estado de taller (solicitud, cotizada, confirmada, diseño, producción, lista, entregada) del estado de pago. Un saldo no marca ni desmarca una entrega; cualquier excepción de entrega con saldo usa una regla aprobada.
- Si aplica arte, registra qué versión se aprobó antes de producir. Conserva responsables, fecha acordada, historial y evidencia opcional privada. No des por confirmada una entrega solo porque esté lista.
- Roles: Dueña decide precios, descuentos excepcionales, costos, márgenes y accesos. Mostrador y Taller reciben solo permisos aprobados; no asumas que Karla puede registrar anticipos o editar precios. Etiqueta la simulación y no la confundas con cuentas reales.
- Anota abonos sin duplicarlos al reintentar, registra método/fecha/responsable cuando la versión lo soporte, y no alteres el total original al registrar el saldo.
