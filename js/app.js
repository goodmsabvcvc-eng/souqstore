(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var state = { config: null, cur: localStorage.getItem("cur") || "usd", cat: "all", product: null, variant: 0 };

  function fmt(price) {
    var c = state.config.currencies;
    if (state.cur === "usd") return "$" + (Math.round(price * 100) / 100);
    var sdg = Math.round(price * c.rate);
    return sdg.toLocaleString("en-US") + " ج.س";
  }
  function waNum() { return (state.config.store.whatsapp || "").replace(/[^0-9]/g, ""); }
  function waLink(text) { return "https://wa.me/" + waNum() + "?text=" + encodeURIComponent(text); }

  function applyBranding() {
    var s = state.config.store;
    document.title = s.name + " — " + s.slogan;
    $("#brandName").textContent = s.name;
    $("#brandBadge").textContent = s.name.trim().charAt(0);
    $("#drawerBrand").textContent = s.name;
    $("#heroName").textContent = s.name;
    $("#heroSlogan").textContent = s.slogan;
    $("#footBrand").textContent = s.name;
    $("#footSlogan").textContent = s.slogan;
    var wa = waLink("السلام عليكم، عندي استفسار عن " + s.name);
    $("#drawerWa").href = wa; $("#footWa").href = wa; $("#waFloat").href = wa;
  }

  function renderChips() {
    var cats = state.config.categories || [];
    var html = '<button class="chip' + (state.cat === "all" ? " active" : "") + '" data-cat="all">الكل</button>';
    cats.forEach(function (c) {
      html += '<button class="chip' + (state.cat === c.id ? " active" : "") + '" data-cat="' + c.id + '">' + esc(c.name) + "</button>";
    });
    $("#chips").innerHTML = html;
    var d = "";
    cats.forEach(function (c) { d += '<button data-cat="' + c.id + '">' + esc(c.name) + "</button>"; });
    $("#drawerCats").innerHTML = d;
  }

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (m) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]; }); }

  function minPrice(p) {
    if (!p.variants || !p.variants.length) return null;
    var m = Infinity;
    p.variants.forEach(function (v) { if (typeof v.price === "number" && v.price < m) m = v.price; });
    return m === Infinity ? null : m;
  }

  function renderGrid() {
    var items = (state.config.products || []).filter(function (p) {
      return state.cat === "all" || p.category === state.cat;
    });
    $("#emptyMsg").hidden = items.length > 0;
    var html = "";
    items.forEach(function (p, i) {
      var mp = minPrice(p);
      html += '<div class="card' + (p.available === false ? " soon" : "") + '" data-id="' + esc(p.id) + '">'
        + '<div class="tile"><span class="ic">' + esc(p.icon || "🛍️") + "</span><b>" + esc(p.tile || "") + "</b></div>"
        + '<div class="card-name">' + esc(p.name) + "</div>"
        + (mp != null ? '<div class="card-price">ابتداءً من ' + fmt(mp) + "</div>" : "")
        + (p.available === false
          ? '<span class="badge-soon">قريبا</span>'
          : '<div class="card-cta">اطلب الآن</div>')
        + "</div>";
    });
    $("#grid").innerHTML = html;
  }

  function openModal(p) {
    state.product = p; state.variant = 0;
    $("#mIcon").textContent = p.icon || "🛍️";
    $("#mTileTxt").textContent = p.tile || "";
    $("#mName").textContent = p.name;
    $("#mNote").textContent = p.note || "";
    renderVariants();
    $("#modal").hidden = false;
    document.body.style.overflow = "hidden";
  }
  function renderVariants() {
    var p = state.product;
    var html = "";
    (p.variants || []).forEach(function (v, i) {
      html += '<button class="variant' + (i === state.variant ? " sel" : "") + '" data-i="' + i + '">'
        + "<span>" + esc(v.name) + '</span><span class="v-price">' + fmt(v.price) + "</span></button>";
    });
    $("#mVariants").innerHTML = html;
    updateOrder();
  }
  function updateOrder() {
    var p = state.product;
    if (!p) return;
    var v = (p.variants || [])[state.variant];
    var curName = state.cur === "usd" ? "دولار" : "جنيه سوداني";
    var msg = "السلام عليكم، أريد طلب:\n" + p.name + (v ? "\nالباقة: " + v.name + "\nالسعر: " + fmt(v.price) + " (" + curName + ")" : "");
    $("#mOrder").href = waLink(msg);
  }
  function closeModal() { $("#modal").hidden = true; state.product = null; document.body.style.overflow = ""; }

  function setCur(cur) {
    state.cur = cur;
    localStorage.setItem("cur", cur);
    $("#curUsd").classList.toggle("active", cur === "usd");
    $("#curSdg").classList.toggle("active", cur === "sdg");
    renderGrid();
    if (state.product) renderVariants();
  }
  function setCat(cat) {
    state.cat = cat;
    renderChips(); renderGrid(); closeDrawer();
  }

  function openDrawer() { $("#drawer").hidden = false; $("#drawerOverlay").hidden = false; }
  function closeDrawer() { $("#drawer").hidden = true; $("#drawerOverlay").hidden = true; }

  function applyConfig(cfg) {
    state.config = cfg;
    applyBranding();
    renderChips();
    renderGrid();
  }

  document.addEventListener("DOMContentLoaded", function () {
    fetch("config.json").then(function (r) { return r.json(); }).then(function (local) {
      applyConfig(local);
      fetch("https://goodmsabvcvc-eng.github.io/souqstore/config.json?t=" + Date.now()).then(function (r) { return r.ok ? r.json() : null; }).then(function (remote) {
        if (remote && remote.products && JSON.stringify(remote) !== JSON.stringify(local)) applyConfig(remote);
      }).catch(function () {});
    });

    $("#curUsd").addEventListener("click", function () { setCur("usd"); });
    $("#curSdg").addEventListener("click", function () { setCur("sdg"); });
    if (state.cur === "sdg") setCur("sdg");

    $("#chips").addEventListener("click", function (e) {
      var b = e.target.closest("[data-cat]");
      if (b) setCat(b.getAttribute("data-cat"));
    });
    $("#drawerCats").addEventListener("click", function (e) {
      var b = e.target.closest("[data-cat]");
      if (b) setCat(b.getAttribute("data-cat"));
    });
    $("#grid").addEventListener("click", function (e) {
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
    $("#modalClose").addEventListener("click", closeModal);
    $("#modal").addEventListener("click", function (e) { if (e.target === $("#modal")) closeModal(); });
    $("#menuBtn").addEventListener("click", openDrawer);
    $("#drawerClose").addEventListener("click", closeDrawer);
    $("#drawerOverlay").addEventListener("click", closeDrawer);
  });
})();
