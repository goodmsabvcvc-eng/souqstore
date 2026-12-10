(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var state = {
    config: null,
    cur: localStorage.getItem("cur") || "usd",
    product: null, variant: 0, search: "",
    cart: JSON.parse(localStorage.getItem("cart") || "[]")
  };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (m) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]; }); }

  /* ---------- prices ---------- */
  function priceParts(price) {
    var rate = state.config.currencies.rate;
    return {
      usd: "$" + (Math.round(price * 100) / 100),
      sdg: Math.round(price * rate).toLocaleString("en-US") + " ج.س"
    };
  }
  function fmtMain(price) { var p = priceParts(price); return state.cur === "usd" ? p.usd : p.sdg; }
  function fmtAlt(price) { var p = priceParts(price); return state.cur === "usd" ? p.sdg : p.usd; }
  function minPrice(p) {
    if (!p.variants || !p.variants.length) return null;
    var m = Infinity;
    p.variants.forEach(function (v) { if (typeof v.price === "number" && v.price < m) m = v.price; });
    return m === Infinity ? null : m;
  }

  /* ---------- whatsapp ---------- */
  function waNum() { return (state.config.store.whatsapp || "").replace(/[^0-9]/g, ""); }
  function waLink(text) { return "https://wa.me/" + waNum() + "?text=" + encodeURIComponent(text); }

  /* ---------- branding ---------- */
  function applyBranding() {
    var s = state.config.store;
    document.title = s.name + " — " + s.slogan;
    $("#brandName").textContent = s.name;
    $("#brandBadge").textContent = s.name.trim().charAt(0);
    $("#drawerBrand").textContent = s.name;
    $("#footNote").textContent = "جميع الحقوق محفوظة © " + s.name;
    var wa = waLink("السلام عليكم، عندي استفسار عن " + s.name);
    $("#drawerWa").href = wa; $("#footWa").href = wa;
  }

  /* ---------- sections + grid ---------- */
  var observer = null;
  function observeCards() {
    if (!("IntersectionObserver" in window)) { $$(".card").forEach(function (c) { c.classList.add("in"); }); return; }
    if (!observer) {
      observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("in"); observer.unobserve(en.target); } });
      }, { threshold: 0.08 });
    }
    $$(".card:not(.in)").forEach(function (c) { observer.observe(c); });
  }

  function tileClass(p) { return "t" + (Math.abs(hash(p.id)) % 6); }
  function hash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }

  function matches(p) {
    if (!state.search) return true;
    var q = state.search.trim();
    return (p.name && p.name.indexOf(q) !== -1) || (p.tile && p.tile.toLowerCase().indexOf(q.toLowerCase()) !== -1);
  }

  function cardHtml(p) {
    var mp = minPrice(p);
    return '<div class="card' + (p.available === false ? " soon" : "") + '" data-id="' + esc(p.id) + '">'
      + '<div class="tile ' + tileClass(p) + '"><span class="ic">' + esc(p.icon || "🛍️") + "</span><b>" + esc(p.tile || "") + "</b></div>"
      + '<div class="card-name">' + esc(p.name) + "</div>"
      + (mp != null
        ? '<div class="card-price"><span class="p-main">' + fmtMain(mp) + '</span><span class="p-alt">' + fmtAlt(mp) + "</span></div>"
        : "")
      + (p.available === false ? '<span class="badge-soon">قريبا</span>' : '<div class="card-cta">اطلب الآن</div>')
      + "</div>";
  }

  function renderSections() {
    var cfg = state.config;
    var anyVisible = false;
    var html = "";
    (cfg.categories || []).forEach(function (c) {
      var items = (cfg.products || []).filter(function (p) { return p.category === c.id && matches(p); });
      if (!items.length) return;
      anyVisible = true;
      html += '<section class="sec" id="sec-' + esc(c.id) + '">'
        + '<div class="sec-head"><span class="sec-title">' + esc(c.name) + "</span></div>"
        + '<div class="grid">' + items.map(cardHtml).join("") + "</div></section>";
    });
    if (state.search) {
      var loose = (cfg.products || []).filter(function (p) { return matches(p) && !(cfg.categories || []).some(function (c) { return c.id === p.category; }); });
      if (loose.length) {
        anyVisible = true;
        html += '<section class="sec"><div class="sec-head"><span class="sec-title">نتائج أخرى</span></div><div class="grid">' + loose.map(cardHtml).join("") + "</div></section>";
      }
    }
    $("#sections").innerHTML = html;
    $("#emptyMsg").hidden = anyVisible;
    var d = "";
    (cfg.categories || []).forEach(function (c) { d += '<button data-sec="sec-' + esc(c.id) + '">' + esc(c.name) + "</button>"; });
    $("#drawerCats").innerHTML = d;
    observeCards();
  }

  /* ---------- product modal ---------- */
  function openModal(p) {
    state.product = p; state.variant = 0;
    var tile = $("#mTile");
    tile.className = "modal-tile " + tileClass(p);
    $("#mIcon").textContent = p.icon || "🛍️";
    $("#mTileTxt").textContent = p.tile || "";
    $("#mName").textContent = p.name;
    $("#mNote").textContent = p.note || "";
    var hasInput = !!(p.inputLabel && p.inputLabel.trim());
    $("#mInputWrap").hidden = !hasInput;
    if (hasInput) { $("#mInputLabel").textContent = p.inputLabel; $("#mInput").value = ""; $("#mInput").placeholder = p.inputLabel; }
    renderVariants();
    $("#modal").hidden = false;
    document.body.style.overflow = "hidden";
  }
  function renderVariants() {
    var p = state.product;
    var html = "";
    (p.variants || []).forEach(function (v, i) {
      html += '<button class="variant' + (i === state.variant ? " sel" : "") + '" data-i="' + i + '">'
        + "<span>" + esc(v.name) + '</span><span class="v-price">' + fmtMain(v.price) + '</span><span class="v-alt">' + fmtAlt(v.price) + "</span></button>";
    });
    $("#mVariants").innerHTML = html;
    updateOrder();
  }
  function curName() { return state.cur === "usd" ? "دولار" : "جنيه سوداني"; }
  function orderText(p, v, idVal) {
    var msg = "السلام عليكم، أريد طلب:\n" + p.name;
    if (v) msg += "\nالباقة: " + v.name + "\nالسعر: " + fmtMain(v.price) + " (" + curName() + ")";
    if (idVal) msg += "\n" + (p.inputLabel || "المعرف") + ": " + idVal;
    return msg;
  }
  function updateOrder() {
    var p = state.product;
    if (!p) return;
    var v = (p.variants || [])[state.variant];
    $("#mOrder").href = waLink(orderText(p, v, $("#mInput").value.trim()));
  }
  function closeModal() { $("#modal").hidden = true; state.product = null; document.body.style.overflow = ""; }

  /* ---------- cart ---------- */
  function saveCart() { localStorage.setItem("cart", JSON.stringify(state.cart)); renderCartBadge(); }
  function renderCartBadge() {
    var n = state.cart.length;
    $("#cartCount").hidden = n === 0;
    $("#cartCount").textContent = n;
  }
  function addToCart() {
    var p = state.product;
    var v = (p.variants || [])[state.variant];
    if (!v) return;
    var idVal = $("#mInput").value.trim();
    if (p.inputLabel && !idVal) { $("#mInput").focus(); return; }
    state.cart.push({ pid: p.id, name: p.name, icon: p.icon, vname: v.name, price: v.price, ref: idVal });
    saveCart(); renderCart();
    closeModal(); toast("أضيف إلى السلة ✓");
  }
  function renderCart() {
    var html = "";
    if (!state.cart.length) html = '<p class="cart-empty">السلة فارغة حاليا.</p>';
    state.cart.forEach(function (it, i) {
      html += '<div class="cart-item"><span class="ci-ic">' + esc(it.icon || "🛍️") + '</span>'
        + '<div class="ci-info"><b>' + esc(it.name) + "</b><small>" + esc(it.vname) + (it.ref ? " — " + esc(it.ref) : "") + "</small></div>"
        + '<span class="ci-price">' + fmtMain(it.price) + '</span>'
        + '<button class="ci-del" data-i="' + i + '">✕</button></div>';
    });
    $("#cartItems").innerHTML = html;
    var total = state.cart.reduce(function (s, it) { return s + it.price; }, 0);
    $("#cartTotal").textContent = state.cart.length ? fmtMain(total) + " (" + fmtAlt(total) + ")" : "—";
    var lines = ["السلام عليكم، أريد إتمام طلب من " + state.config.store.name + ":"];
    state.cart.forEach(function (it, i) {
      lines.push((i + 1) + ") " + it.name + " — " + it.vname + " — " + fmtMain(it.price) + (it.ref ? " (" + it.ref + ")" : ""));
    });
    if (state.cart.length) lines.push("الإجمالي: " + fmtMain(total) + " (" + curName() + ")");
    $("#cartCheckout").href = waLink(lines.join("\n"));
  }
  function openCart() { renderCart(); $("#cartDrawer").hidden = false; $("#drawerOverlay").hidden = false; }
  function closeAll() { $("#cartDrawer").hidden = true; $("#drawer").hidden = true; $("#drawerOverlay").hidden = true; }

  function toast(msg) {
    var t = $("#toast");
    t.textContent = msg; t.hidden = false;
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.hidden = true; }, 1700);
  }

  /* ---------- currency ---------- */
  function setCur(cur) {
    state.cur = cur;
    localStorage.setItem("cur", cur);
    $("#curUsd").classList.toggle("active", cur === "usd");
    $("#curSdg").classList.toggle("active", cur === "sdg");
    renderSections();
    if (state.product) renderVariants();
    renderCart();
  }

  /* ---------- slider ---------- */
  var slideI = 0, slideTimer = null;
  function initSlider() {
    var slides = $$(".slide");
    var dots = $("#dots");
    dots.innerHTML = slides.map(function (_, i) { return '<i data-i="' + i + '"></i>'; }).join("");
    function go(i) {
      slideI = i % slides.length;
      slides.forEach(function (s, j) { s.classList.toggle("on", j === slideI); });
      $$("#dots i").forEach(function (d, j) { d.classList.toggle("on", j === slideI); });
    }
    dots.addEventListener("click", function (e) {
      var d = e.target.closest("i"); if (!d) return;
      go(parseInt(d.getAttribute("data-i"), 10));
      clearInterval(slideTimer); slideTimer = setInterval(function () { go(slideI + 1); }, 4500);
    });
    go(0);
    slideTimer = setInterval(function () { go(slideI + 1); }, 4500);
  }

  /* ---------- config ---------- */
  function applyConfig(cfg) {
    state.config = cfg;
    applyBranding();
    renderSections();
    renderCartBadge();
  }

  function applyTheme(theme) {
    document.body.classList.toggle("light", theme === "light");
    localStorage.setItem("theme", theme);
    var btn = $("#themeBtn");
    if (btn) btn.textContent = theme === "light" ? "🌙" : "☀️";
  }

  document.addEventListener("DOMContentLoaded", function () {
    applyTheme(localStorage.getItem("theme") || "light");
    $("#themeBtn").addEventListener("click", function () {
      applyTheme(document.body.classList.contains("light") ? "dark" : "light");
    });
    initSlider();

    fetch("config.json").then(function (r) { return r.json(); }).then(function (local) {
      applyConfig(local);
      fetch("https://goodmsabvcvc-eng.github.io/souqstore/config.json?t=" + Date.now()).then(function (r) { return r.ok ? r.json() : null; }).then(function (remote) {
        if (remote && remote.products && JSON.stringify(remote) !== JSON.stringify(local)) applyConfig(remote);
      }).catch(function () {});
    });

    $("#curUsd").addEventListener("click", function () { setCur("usd"); });
    $("#curSdg").addEventListener("click", function () { setCur("sdg"); });
    if (state.cur === "sdg") setCur("sdg");

    var searchT = null;
    $("#searchInput").addEventListener("input", function (e) {
      clearTimeout(searchT);
      searchT = setTimeout(function () { state.search = e.target.value; renderSections(); }, 180);
    });

    $("#sections").addEventListener("click", function (e) {
      var c = e.target.closest(".card");
      if (!c) return;
      var p = (state.config.products || []).find(function (x) { return x.id === c.getAttribute("data-id"); });
      if (p && p.available !== false) openModal(p);
    });
    $("#mVariants").addEventListener("click", function (e) {
      var b = e.target.closest(".variant");
      if (!b) return;
      state.variant = parseInt(b.getAttribute("data-i"), 10) || 0;
      renderVariants();
    });
    $("#mInput").addEventListener("input", updateOrder);
    $("#mAdd").addEventListener("click", addToCart);
    $("#modalClose").addEventListener("click", closeModal);
    $("#modal").addEventListener("click", function (e) { if (e.target === $("#modal")) closeModal(); });

    $("#menuBtn").addEventListener("click", function () { $("#drawer").hidden = false; $("#drawerOverlay").hidden = false; });
    $("#drawerClose").addEventListener("click", closeAll);
    $("#drawerOverlay").addEventListener("click", closeAll);
    $("#drawerCats").addEventListener("click", function (e) {
      var b = e.target.closest("[data-sec]");
      if (!b) return;
      closeAll();
      var el = document.getElementById(b.getAttribute("data-sec"));
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    $("#cartBtn").addEventListener("click", openCart);
    $("#cartClose").addEventListener("click", closeAll);
    $("#cartItems").addEventListener("click", function (e) {
      var b = e.target.closest(".ci-del");
      if (!b) return;
      state.cart.splice(parseInt(b.getAttribute("data-i"), 10), 1);
      saveCart(); renderCart();
    });
  });
})();
