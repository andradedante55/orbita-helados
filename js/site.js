/* =========================================================
   Órbita · Interacciones del sitio
   - Menú en celular, barra que se esconde al bajar, barra de progreso
   - Animaciones al hacer scroll (aparecer, título palabra por palabra, contadores)
   - Tarjetas de sabores que giran
   - Asistente "Luna": recomienda formato y sabores y arma el pedido para WhatsApp
   ========================================================= */
(function () {
  "use strict";

  var WHATSAPP = "56900000000"; // Número de ejemplo (cámbialo por el real del cliente)
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var pocoMovimiento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Menú del celular ---------- */
  function initMenu() {
    var btn = $("[data-menu-btn]"), nav = $("#menu");
    if (!btn || !nav) return;
    function cerrar() { nav.classList.remove("is-open"); btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-label", "Abrir menú"); }
    btn.addEventListener("click", function () {
      var abierto = nav.classList.toggle("is-open");
      btn.setAttribute("aria-expanded", abierto ? "true" : "false");
      btn.setAttribute("aria-label", abierto ? "Cerrar menú" : "Abrir menú");
    });
    $$("a", nav).forEach(function (a) { a.addEventListener("click", cerrar); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") cerrar(); });
    document.addEventListener("click", function (e) { if (!e.target.closest(".top")) cerrar(); });
  }

  /* ---------- Barra superior + progreso de lectura ---------- */
  function initScroll() {
    var top = $("[data-top]"), barra = $(".scroll-bar span"), ultimo = 0, pendiente = false;
    function actualizar() {
      pendiente = false;
      var y = window.scrollY, max = document.documentElement.scrollHeight - window.innerHeight;
      if (barra) barra.style.setProperty("--p", max > 0 ? (y / max).toFixed(4) : 0);
      var menuAbierto = $("#menu.is-open");
      if (top && !menuAbierto) top.classList.toggle("is-hidden", y > ultimo && y > 300);
      ultimo = y;
    }
    window.addEventListener("scroll", function () { if (!pendiente) { pendiente = true; requestAnimationFrame(actualizar); } }, { passive: true });
    actualizar();

    // Marcar en el menú la sección que se está viendo
    var links = $$(".nav a");
    if (!("IntersectionObserver" in window)) return;
    var obs = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (en) {
        if (!en.isIntersecting) return;
        links.forEach(function (a) { a.classList.toggle("is-active", a.getAttribute("href") === "#" + en.target.id); });
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    $$("section[id]").forEach(function (s) { obs.observe(s); });
  }

  /* ---------- Título de portada: palabras que suben una a una ---------- */
  function initSplit() {
    $$("[data-split]").forEach(function (h) {
      var i = 0;
      function partir(nodo) {
        Array.prototype.slice.call(nodo.childNodes).forEach(function (n) {
          if (n.nodeType === 3) {
            var frag = document.createDocumentFragment();
            n.textContent.split(/(\s+)/).forEach(function (parte) {
              if (!parte) return;
              if (/^\s+$/.test(parte)) { frag.appendChild(document.createTextNode(" ")); return; }
              var w = document.createElement("span"), s = document.createElement("span");
              w.className = "w"; s.textContent = parte;
              s.style.setProperty("--d", (0.15 + i++ * 0.09) + "s");
              w.appendChild(s); frag.appendChild(w);
            });
            nodo.replaceChild(frag, n);
          } else if (n.nodeType === 1) { partir(n); }
        });
      }
      partir(h);
      requestAnimationFrame(function () { requestAnimationFrame(function () { h.classList.add("is-split"); }); });
    });
  }

  /* ---------- Aparecer al bajar (con pequeño desfase entre hermanos) ---------- */
  function initReveal() {
    var items = $$(".reveal");
    if (!("IntersectionObserver" in window) || pocoMovimiento) { items.forEach(function (el) { el.classList.add("is-in"); }); return; }
    // Desfase escalonado dentro de cada grupo
    var grupos = new Map();
    items.forEach(function (el) {
      var padre = el.parentElement, n = grupos.get(padre) || 0;
      el.style.setProperty("--d", Math.min(n * 0.08, 0.5) + "s");
      grupos.set(padre, n + 1);
    });
    var obs = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("is-in"); obs.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    items.forEach(function (el) { obs.observe(el); });
  }

  /* ---------- Contadores de la portada ---------- */
  function initContadores() {
    $$("[data-count]").forEach(function (el) {
      var fin = Number(el.getAttribute("data-count"));
      if (pocoMovimiento || fin === 0) return;
      var inicio = null;
      el.textContent = "0";
      function paso(t) {
        if (!inicio) inicio = t;
        var k = Math.min((t - inicio) / 1600, 1), e = 1 - Math.pow(1 - k, 3);
        el.textContent = Math.round(fin * e);
        if (k < 1) requestAnimationFrame(paso);
      }
      setTimeout(function () { requestAnimationFrame(paso); }, 700);
    });
  }

  /* ---------- Tarjetas de sabores que giran ---------- */
  function initSabores() {
    $$(".flavor").forEach(function (card) {
      function girar() { card.classList.toggle("is-flipped"); }
      card.addEventListener("click", girar);
      card.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); girar(); } });
    });
  }

  /* =========================================================
     Asistente "Luna"
     Lee los formatos y sabores directamente del HTML, así si cambias
     un precio o un sabor en la página, el asistente se actualiza solo.
     ========================================================= */
  function initBot() {
    var box = $("[data-chat]"); if (!box) return;
    var log = $(".chat-log", box), opts = $(".chat-opts", box);
    var precioCLP = function (n) { return "$" + n.toLocaleString("es-CL"); };

    var formatos = $$(".format").map(function (el) {
      return {
        nombre: el.getAttribute("data-nombre"),
        min: Number(el.getAttribute("data-min")), max: Number(el.getAttribute("data-max")),
        precio: Number(el.getAttribute("data-precio")), sabores: Number(el.getAttribute("data-sabores")),
        desde: el.getAttribute("data-desde") === "si",
        para: el.querySelector(".format-size").textContent.trim()
      };
    }).sort(function (a, b) { return a.min - b.min; });

    var sabores = $$(".flavor").map(function (el) {
      return { nombre: el.querySelector("h3").textContent.trim(), tipo: el.getAttribute("data-tipo"), vegano: el.getAttribute("data-vegano") === "si" };
    });

    var estado, turno = 0;

    function scrollAbajo() { log.scrollTop = log.scrollHeight; }
    function limpiarOpciones() { opts.innerHTML = ""; }

    function agregar(texto, quien) {
      var m = document.createElement("div");
      m.className = "msg msg-" + quien;
      m.textContent = texto;
      log.appendChild(m); scrollAbajo();
      return m;
    }

    // El bot "escribe" un momento antes de responder
    function botDice(textos, luego) {
      var miTurno = ++turno, lista = [].concat(textos), i = 0;
      function siguiente() {
        if (miTurno !== turno) return;
        if (i >= lista.length) { if (luego) luego(); return; }
        var t = document.createElement("div");
        t.className = "msg msg-bot msg-typing";
        t.setAttribute("aria-label", "Luna está escribiendo");
        t.innerHTML = "<i></i><i></i><i></i>";
        log.appendChild(t); scrollAbajo();
        var item = lista[i++];
        setTimeout(function () {
          if (miTurno !== turno) return;
          t.remove();
          if (typeof item === "string") agregar(item, "bot"); else { log.appendChild(item); scrollAbajo(); }
          siguiente();
        }, pocoMovimiento ? 150 : 650);
      }
      siguiente();
    }

    function preguntar(textos, opciones) {
      limpiarOpciones();
      botDice(textos, function () {
        opciones.forEach(function (o, k) {
          // El botón de WhatsApp es un enlace real (los celulares no lo bloquean)
          var b = document.createElement(o.href ? "a" : "button");
          if (o.href) { b.href = o.href; b.target = "_blank"; b.rel = "noopener"; } else { b.type = "button"; }
          b.className = "opt" + (o.principal ? " opt-main" : "");
          b.textContent = o.texto;
          b.style.setProperty("--d", (k * 0.06) + "s");
          b.addEventListener("click", function () {
            if (o.href) { o.accion(); return; } // dejar que el enlace abra WhatsApp
            if (!o.sinEco) agregar(o.texto, "user");
            limpiarOpciones();
            o.accion();
          });
          opts.appendChild(b);
        });
      });
    }

    /* --- Preguntas --- */
    function empezar() {
      turno++; log.innerHTML = ""; limpiarOpciones();
      estado = { ocasion: "", personas: 1, gusto: "", vegano: false, idx: 0 };
      preguntar(["¡Hola! Soy Luna 🌙", "Te ayudo a elegir tu helado. ¿Para qué ocasión es?"], [
        { texto: "Un antojo para mí", accion: function () { estado.ocasion = "Antojo personal"; estado.personas = 1; pregGusto(); } },
        { texto: "Para compartir en pareja", accion: function () { estado.ocasion = "Para compartir en pareja"; estado.personas = 2; pregGusto(); } },
        { texto: "Junta con familia o amigos", accion: function () { estado.ocasion = "Junta con familia o amigos"; pregGrupo(); } },
        { texto: "Evento o cumpleaños", accion: function () { estado.ocasion = "Evento o cumpleaños"; pregEvento(); } }
      ]);
    }
    function pregGrupo() {
      preguntar("¡Buena! ¿Cuántos son, más o menos?", [
        { texto: "3 personas", accion: function () { estado.personas = 3; pregGusto(); } },
        { texto: "4 a 6", accion: function () { estado.personas = 6; pregGusto(); } },
        { texto: "7 a 12", accion: function () { estado.personas = 12; pregGusto(); } }
      ]);
    }
    function pregEvento() {
      preguntar("¡Qué entretenido! ¿Cuántos invitados esperas?", [
        { texto: "Hasta 12", accion: function () { estado.personas = 12; pregGusto(); } },
        { texto: "13 a 40", accion: function () { estado.personas = 40; pregGusto(); } },
        { texto: "41 a 80", accion: function () { estado.personas = 80; pregGusto(); } },
        { texto: "Más de 80", accion: function () { estado.personas = 150; pregGusto(); } }
      ]);
    }
    function pregGusto() {
      preguntar("¿Qué te tinca más?", [
        { texto: "🍓 Frutal y fresco", accion: function () { estado.gusto = "frutal"; pregVegano(); } },
        { texto: "🍮 Cremoso y clásico", accion: function () { estado.gusto = "cremoso"; pregVegano(); } },
        { texto: "🍫 Intenso (cacao o café)", accion: function () { estado.gusto = "intenso"; pregVegano(); } },
        { texto: "✨ Sorpréndeme", accion: function () { estado.gusto = "todo"; pregVegano(); } }
      ]);
    }
    function pregVegano() {
      preguntar("Última: ¿alguien necesita opción vegana o sin lactosa?", [
        { texto: "Sí, incluir veganos 🌱", accion: function () { estado.vegano = true; recomendar(); } },
        { texto: "No es necesario", accion: function () { estado.vegano = false; recomendar(); } }
      ]);
    }

    /* --- Elegir formato y sabores --- */
    function elegirFormato() {
      for (var i = 0; i < formatos.length; i++) if (estado.personas <= formatos[i].max) return i;
      return formatos.length - 1;
    }
    function elegirSabores(cant) {
      var orden = sabores.slice();
      // Primero los del gusto elegido; si pidió veganos, los veganos van adelante
      orden.sort(function (a, b) {
        var pa = (estado.gusto === "todo" || a.tipo === estado.gusto ? 0 : 2) + (estado.vegano && !a.vegano ? 1 : 0);
        var pb = (estado.gusto === "todo" || b.tipo === estado.gusto ? 0 : 2) + (estado.vegano && !b.vegano ? 1 : 0);
        return pa - pb;
      });
      if (estado.gusto === "todo") orden.sort(function () { return Math.random() - 0.5; });
      var lista = orden.slice(0, cant);
      // Si pidió veganos, asegurar al menos uno
      if (estado.vegano && !lista.some(function (s) { return s.vegano; })) {
        var v = sabores.filter(function (s) { return s.vegano; })[0];
        if (v) lista[lista.length - 1] = v;
      }
      return lista;
    }

    function recomendar() {
      estado.idx = elegirFormato();
      mostrar(true);
    }

    function mostrar(primera) {
      var f = formatos[estado.idx];
      var elegidos = elegirSabores(f.sabores);
      var nombresSab = elegidos.map(function (s) { return s.nombre + (s.vegano ? " 🌱" : ""); });
      var precio = (f.desde ? "desde " : "") + precioCLP(f.precio);

      var card = document.createElement("div");
      card.className = "reco";
      card.innerHTML = "<small>Mi recomendación</small><h4></h4><p class='reco-para'></p><p class='reco-sab'></p><p class='reco-price'></p>";
      card.querySelector("h4").textContent = f.nombre;
      card.querySelector(".reco-para").textContent = "Para " + f.para.toLowerCase() + " · " + f.sabores + " sabores";
      card.querySelector(".reco-sab").textContent = "Sabores: " + nombresSab.join(", ");
      card.querySelector(".reco-price").textContent = precio;

      var mensaje = [
        "¡Hola Órbita! 🍦 Quiero hacer un pedido:",
        "• Formato: " + f.nombre + " (" + precio + ")",
        "• Para: " + f.para.toLowerCase(),
        "• Sabores: " + elegidos.map(function (s) { return s.nombre; }).join(", "),
        "• Ocasión: " + estado.ocasion + (estado.vegano ? " (con opción vegana)" : ""),
        f.desde ? "¿Me pueden cotizar? La fecha sería: ____" : "¿Tienen disponible hoy?",
        "(Recomendado por el asistente de la web)"
      ].join("\n");
      var enlace = "https://wa.me/" + WHATSAPP + "?text=" + encodeURIComponent(mensaje);

      var intro = primera ? "¡Listo! Con lo que me contaste, te recomiendo esto:" : "Aquí va otra opción:";
      var opciones = [
        { texto: "Pedir por WhatsApp", principal: true, sinEco: true, href: enlace, accion: function () { setTimeout(mostrarOpciones, 400); } }
      ];
      if (estado.idx < formatos.length - 1) opciones.push({ texto: "Ver algo más grande", accion: function () { estado.idx++; mostrar(false); } });
      if (estado.idx > 0) opciones.push({ texto: "Ver algo más chico", accion: function () { estado.idx--; mostrar(false); } });
      opciones.push({ texto: "Empezar de nuevo", accion: empezar });

      preguntar([intro, card, f.desde ? "Para eventos te confirmamos el valor final según fecha y comuna." : "Los sabores puedes cambiarlos al escribirnos 😉"], opciones);

      function mostrarOpciones() {
        preguntar("¡Te abrí WhatsApp con el pedido listo! Si no se abrió, toca el botón de nuevo.", opciones);
      }
    }

    $("[data-reset]", box).addEventListener("click", empezar);

    // Empieza cuando el chat aparece en pantalla (así se ve la animación)
    if ("IntersectionObserver" in window) {
      var obs = new IntersectionObserver(function (en) {
        if (en[0].isIntersecting) { obs.disconnect(); empezar(); }
      }, { threshold: 0.3 });
      obs.observe(box);
    } else { empezar(); }
  }

  /* ---------- Arranque ---------- */
  document.documentElement.classList.add("js");
  initMenu();
  initScroll();
  initSplit();
  initReveal();
  initContadores();
  initSabores();
  initBot();
})();
