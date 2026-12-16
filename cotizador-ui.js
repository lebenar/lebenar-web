/* ===========================================================================
   LEBENAR — Interfaz del cotizador (Etapa 1)
   Usa Google Maps para medir km reales y LEBENAR_COTIZADOR para el precio.
   La API key de Google Maps se carga desde index.html.
   =========================================================================== */
(function () {
  "use strict";

  var COT = window.LEBENAR_COTIZADOR;
  var ds = null;                 // DirectionsService
  var autocompletes = {};
  var estado = { servicio: "", categoria: "", kmCache: null };

  // ── Helpers UI ──
  function $(id) { return document.getElementById(id); }
  function fmt(n) { return "$ " + Math.round(n).toLocaleString("es-AR"); }
  function setMsg(txt, tipo) {
    var e = $("cot-msg"); if (!e) return;
    e.textContent = txt || "";
    e.className = "cot-msg" + (tipo ? " " + tipo : "");
  }

  // ── Pintado de la interfaz: corre apenas carga el DOM, no espera a Maps ──
  function montarUI() {
    pintarServicios();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", montarUI);
  } else {
    montarUI();
  }

  // ── Inicialización de Maps (la llama el callback de Google Maps) ──
  window.initCotizador = function () {
    ds = new google.maps.DirectionsService();
    ["cot-origen", "cot-destino"].forEach(function (id) {
      var el = $(id);
      if (el && google.maps.places) {
        autocompletes[id] = new google.maps.places.Autocomplete(el, {
          componentRestrictions: { country: "ar" }
        });
      }
    });
    var b = $("cot-btn"); if (b) b.disabled = false;
    setMsg("");
  };

  // ── Paso 1: elegir servicio ──
  function pintarServicios() {
    var cont = $("cot-servicios");
    if (!cont) return;
    cont.innerHTML =
      '<button type="button" class="cot-svc" data-svc="Pasajeros">🧍 Pasajeros</button>' +
      '<button type="button" class="cot-svc" data-svc="Logística">📦 Logística</button>';
    cont.querySelectorAll(".cot-svc").forEach(function (b) {
      b.addEventListener("click", function () {
        estado.servicio = b.getAttribute("data-svc");
        estado.categoria = "";
        estado.kmCache = null;
        cont.querySelectorAll(".cot-svc").forEach(function (x) { x.classList.remove("activo"); });
        b.classList.add("activo");
        pintarCategorias();
        $("cot-paso-2").style.display = "block";
        ocultarResultado();
      });
    });
  }

  // ── Paso 2: elegir categoría (según servicio) ──
  function pintarCategorias() {
    var cont = $("cot-categorias");
    if (!cont) return;
    var cats = COT.categoriasDisponibles(estado.servicio);
    cont.innerHTML = cats.map(function (c) {
      return '<button type="button" class="cot-cat" data-cat="' + c.nombre + '">' +
             '<span class="ic">' + c.icono + '</span>' +
             '<span class="nm">' + c.nombre + '</span></button>';
    }).join("");
    cont.querySelectorAll(".cot-cat").forEach(function (b) {
      b.addEventListener("click", function () {
        estado.categoria = b.getAttribute("data-cat");
        cont.querySelectorAll(".cot-cat").forEach(function (x) { x.classList.remove("activo"); });
        b.classList.add("activo");
        if (estado.kmCache) calcularYmostrar(); // si ya tenía ruta, recalcula
      });
    });
  }

  // ── Añadir / quitar paradas intermedias ──
  window.cotAgregarParada = function () {
    var cont = $("cot-paradas");
    var div = document.createElement("div");
    div.className = "cot-parada";
    div.innerHTML =
      '<input type="text" class="cot-parada-input" placeholder="Dirección de parada intermedia">' +
      '<button type="button" class="cot-x" aria-label="Quitar parada">✕</button>';
    cont.appendChild(div);
    var input = div.querySelector(".cot-parada-input");
    if (google.maps && google.maps.places) {
      new google.maps.places.Autocomplete(input, { componentRestrictions: { country: "ar" } });
    }
    div.querySelector(".cot-x").addEventListener("click", function () {
      div.remove();
      estado.kmCache = null;
    });
    estado.kmCache = null;
  };

  // ── Promesa para medir un tramo con Google Directions ──
  function medirTramo(origen, destino, waypoints) {
    return new Promise(function (resolve, reject) {
      ds.route({
        origin: origen,
        destination: destino,
        waypoints: waypoints || [],
        travelMode: google.maps.TravelMode.DRIVING
      }, function (res, status) {
        if (status === "OK" && res.routes[0]) {
          var m = 0;
          res.routes[0].legs.forEach(function (l) { m += l.distance.value; });
          resolve(m / 1000);
        } else {
          reject(status);
        }
      });
    });
  }

  // ── Botón "Cotizar" ──
  window.cotCotizar = function () {
    if (!ds) { setMsg("El cotizador se activa en cuanto se cargue la clave de Google Maps.", "info"); return; }
    if (!estado.servicio) { setMsg("Elegí el tipo de servicio.", "aviso"); return; }
    if (!estado.categoria) { setMsg("Elegí la categoría de vehículo.", "aviso"); return; }
    var origen = $("cot-origen").value.trim();
    var destino = $("cot-destino").value.trim();
    if (!origen || !destino) { setMsg("Ingresá origen y destino.", "aviso"); return; }

    var btn = $("cot-btn");
    btn.disabled = true; btn.textContent = "Calculando ruta…";
    setMsg("Midiendo distancias con Google Maps…", "info");

    var paradas = [];
    document.querySelectorAll(".cot-parada-input").forEach(function (i) {
      if (i.value.trim()) paradas.push({ location: i.value.trim(), stopover: true });
    });
    var base = COT.CONFIG.base;

    // 3 tramos: base->origen (posicionamiento), origen->destino (servicio, con paradas), destino->base (retorno)
    Promise.all([
      medirTramo(base, origen, []),
      medirTramo(origen, destino, paradas),
      medirTramo(destino, base, [])
    ]).then(function (r) {
      estado.kmCache = { tramo1: r[0], tramo2: r[1], tramo3: r[2], cantParadas: paradas.length };
      btn.disabled = false; btn.textContent = "Cotizar mi viaje";
      calcularYmostrar();
    }).catch(function (err) {
      btn.disabled = false; btn.textContent = "Cotizar mi viaje";
      setMsg("No se pudo calcular la ruta (" + err + "). Revisá las direcciones.", "error");
    });
  };

  // ── Calcula tarifa y muestra el resultado ──
  function calcularYmostrar() {
    if (!estado.kmCache) return;
    var demora = parseFloat($("cot-demora") ? $("cot-demora").value : 0) || 0;
    var peajes = parseFloat($("cot-peajes") ? $("cot-peajes").value : 0) || 0;
    var requiereIva = $("cot-factura") && $("cot-factura").checked;

    var res = COT.calcularTarifa(estado.categoria, estado.servicio, {
      tramo1: estado.kmCache.tramo1,
      tramo2: estado.kmCache.tramo2,
      tramo3: estado.kmCache.tramo3,
      demoraMin: demora,
      cantParadas: estado.kmCache.cantParadas,
      peajes: peajes
    }, { requiereIva: requiereIva, descuento: 0 });

    if (!res.exito) { setMsg(res.mensaje, "error"); return; }
    setMsg("");

    var d = res.desglose;
    $("cot-precio").textContent = fmt(res.total);
    $("cot-precio-cat").textContent = estado.servicio + " · " + estado.categoria;

    var filas = [
      ["Tramo del servicio", d.kmServicio.toFixed(1) + " km"],
      ["Posicionamiento y retorno", d.kmEnlace.toFixed(1) + " km"],
      ["Recorrido operativo total", d.kmTotal.toFixed(1) + " km"]
    ];
    if (d.costoDemora > 0) filas.push(["Demora (" + d.demoraMin + " min)", fmt(d.costoDemora)]);
    if (d.esLogistica && d.costoParadas > 0) filas.push(["Paradas (" + d.cantParadas + ")", fmt(d.costoParadas)]);
    if (d.costoPeajes > 0) filas.push(["Peajes (sin IVA)", fmt(d.costoPeajes)]);
    if (d.iva > 0) filas.push(["IVA incluido", fmt(d.iva)]);

    $("cot-desglose").innerHTML = filas.map(function (f) {
      return '<div class="cot-fila"><span>' + f[0] + '</span><b>' + f[1] + '</b></div>';
    }).join("");

    $("cot-resultado").style.display = "block";
    $("cot-resultado").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function ocultarResultado() {
    var r = $("cot-resultado"); if (r) r.style.display = "none";
  }

  // Recalcular en vivo si cambian demora, peajes o factura (sin volver a medir ruta)
  document.addEventListener("input", function (e) {
    if (["cot-demora", "cot-peajes"].indexOf(e.target.id) > -1 && estado.kmCache) calcularYmostrar();
  });
  document.addEventListener("change", function (e) {
    if (e.target.id === "cot-factura" && estado.kmCache) calcularYmostrar();
  });

  // ── Reservar: por ahora abre correo con el detalle (Etapa 3 lo hará con login) ──
  window.cotReservar = function () {
    if (!estado.kmCache) return;
    var origen = $("cot-origen").value.trim();
    var destino = $("cot-destino").value.trim();
    var precio = $("cot-precio").textContent;
    var cuerpo = [
      "Hola LEBENAR, quiero reservar este viaje cotizado:",
      "",
      "Servicio: " + estado.servicio,
      "Vehículo: " + estado.categoria,
      "Origen: " + origen,
      "Destino: " + destino,
      "Precio estimado: " + precio,
      "",
      "Mi nombre / contacto: "
    ].join("\n");
    location.href = "mailto:lebenar.business@gmail.com?subject=" +
      encodeURIComponent("Reserva de viaje — " + precio) +
      "&body=" + encodeURIComponent(cuerpo);
  };
})();
