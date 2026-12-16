/* ===========================================================================
   LEBENAR — Cotizador Fiel (Etapa 1)
   Replica el motor de tarifas del ERP v23 (calcularTarifaServidor).
   Datos tomados de la hoja "LEBENAR_v23_Categorias" (15/12/2026).
   Cálculo:
     costoKm = (NAFTA/9 + SEGURO/KMMES + PATENTE/KMMES + SERVICE/10000 + NEUMATICOS/50000) * MULTI
     servicio = km_servicio * costoKm
     posicionamiento = (km_base_a_origen + km_destino_a_base) * costoKm * %vacio
     subtotal = servicio + posicionamiento + demora + paradas
     base = max(subtotal, piso)  ->  (con descuento si corresponde)
     total = redondeo_arriba_1000(base + IVA?)  +  peajes (sin IVA)
   =========================================================================== */
(function (global) {
  "use strict";

  // ── Configuración global (hoja "Configuración Sistema") ──
  var CONFIG = {
    base: "Obelisco, Avenida Corrientes, CABA, Argentina", // KM 0
    porcentajeVacio: 0.50,   // 50% para tramos de posicionamiento/retorno
    piso: 33000,             // tarifa mínima
    iva: 0.15                // 15% (solo si pide factura)
  };

  // ── Categorías (hoja "Categorías"). Cada una tiene tabla PAX y LOG. ──
  // svcPax / svcLog: si la categoría sirve ese servicio.
  var CATEGORIAS = [
    { nombre: "Moto",      rango: 1, icono: "🏍️", svcPax: false, svcLog: true,
      pax: null,
      log: { nafta:2300, multi:2.5, seguro:120000, patente:40000,  service:80000,  neumaticos:60000,   kmMes:5000, demoraMin:150, parada:3000 } },
    { nombre: "Auto",      rango: 2, icono: "🚗", svcPax: true, svcLog: true,
      pax: { nafta:2300, multi:2.8, seguro:260000, patente:120000, service:250000, neumaticos:1100000, kmMes:4000, demoraMin:250 },
      log: { nafta:2300, multi:3.0, seguro:260000, patente:120000, service:250000, neumaticos:1100000, kmMes:4000, demoraMin:250, parada:5000 } },
    { nombre: "SUV",       rango: 3, icono: "🚙", svcPax: true, svcLog: true,
      pax: { nafta:2300, multi:2.8, seguro:370000, patente:180000, service:350000, neumaticos:1500000, kmMes:4000, demoraMin:300 },
      log: { nafta:2300, multi:3.0, seguro:370000, patente:179996, service:350000, neumaticos:1500000, kmMes:4000, demoraMin:300, parada:6000 } },
    { nombre: "Camioneta", rango: 4, icono: "🛻", svcPax: false, svcLog: true,
      pax: null,
      log: { nafta:3000, multi:3.5, seguro:500000, patente:250000, service:480000, neumaticos:280000,  kmMes:3500, demoraMin:300, parada:7000 } },
    { nombre: "Minibús",   rango: 5, icono: "🚐", svcPax: true, svcLog: true,
      pax: { nafta:3200, multi:3.5, seguro:600000, patente:300000, service:550000, neumaticos:350000,  kmMes:3000, demoraMin:350 },
      log: { nafta:3200, multi:4.0, seguro:600000, patente:300000, service:550000, neumaticos:350000,  kmMes:3000, demoraMin:350, parada:9000 } }
  ];

  // ── Cálculo del costo por km de una tabla ──
  function costoKm(t) {
    return ((t.nafta / 9) + (t.seguro / t.kmMes) + (t.patente / t.kmMes) +
            (t.service / 10000) + (t.neumaticos / 50000)) * t.multi;
  }

  // ── Cálculo de tarifa (replica calcularTarifaServidor) ──
  // kmData: { tramo1 (base->origen), tramo2 (servicio), tramo3 (destino->base),
  //           demoraMin, cantParadas, peajes }
  function calcularTarifa(categoriaNombre, servicio, kmData, opts) {
    opts = opts || {};
    var cat = CATEGORIAS.filter(function (c) { return c.nombre === categoriaNombre; })[0];
    if (!cat) return { exito: false, mensaje: "Categoría no encontrada." };
    var esLog = (servicio === "Logística");
    var t = esLog ? cat.log : cat.pax;
    if (!t) return { exito: false, mensaje: "Esta categoría no presta el servicio seleccionado." };

    var precioKmFull = costoKm(t);

    var cServ = kmData.tramo2 * precioKmFull;
    var cPos  = kmData.tramo1 * precioKmFull * CONFIG.porcentajeVacio;
    var cRet  = kmData.tramo3 * precioKmFull * CONFIG.porcentajeVacio;
    var cDemora = (kmData.demoraMin || 0) * (t.demoraMin || 0);
    var cParadas = 0;
    if (esLog && t.parada) cParadas = (kmData.cantParadas || 0) * t.parada;
    var cPeajes = parseFloat(kmData.peajes) || 0;

    var subtotal = cServ + cPos + cRet + cDemora + cParadas;
    var base = Math.max(subtotal, CONFIG.piso);
    var descuento = opts.descuento || 0;
    if (descuento > 0) base = base - (base * (descuento / 100));
    var iva = opts.requiereIva ? (base * CONFIG.iva) : 0;
    var totalServicio = Math.ceil((base + iva) / 1000) * 1000;
    var total = totalServicio + cPeajes;

    return {
      exito: true,
      total: total,
      desglose: {
        precioKm: Math.round(precioKmFull),
        kmServicio: kmData.tramo2,
        kmEnlace: kmData.tramo1 + kmData.tramo3,
        kmTotal: kmData.tramo1 + kmData.tramo2 + kmData.tramo3,
        costoServicio: Math.round(cServ),
        costoPosicionamiento: Math.round(cPos + cRet),
        costoDemora: Math.round(cDemora),
        costoParadas: Math.round(cParadas),
        costoPeajes: Math.round(cPeajes),
        iva: Math.round(iva),
        cantParadas: kmData.cantParadas || 0,
        demoraMin: kmData.demoraMin || 0,
        esLogistica: esLog
      }
    };
  }

  // ── Categorías disponibles según servicio ──
  function categoriasDisponibles(servicio) {
    var esLog = (servicio === "Logística");
    return CATEGORIAS.filter(function (c) {
      return esLog ? c.svcLog : c.svcPax;
    }).sort(function (a, b) { return a.rango - b.rango; });
  }

  global.LEBENAR_COTIZADOR = {
    CONFIG: CONFIG,
    CATEGORIAS: CATEGORIAS,
    calcularTarifa: calcularTarifa,
    categoriasDisponibles: categoriasDisponibles
  };
})(window);
