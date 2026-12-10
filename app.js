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

  function imgUrl(src) {
    return /^assets\//.test(src) ? "/api/image?p=" + encodeURIComponent(src) : src;
  }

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
  function effPrice(v) { return (v && typeof v.sale === "number" && v.sale > 0 && v.sale < v.price) ? v.sale : (v ? v.price : 0); }
  function onSale(v) { return v && typeof v.sale === "number" && v.sale > 0 && v.sale < v.price; }
  function minPrice(p) {
    if (!p.variants || !p.variants.length) return null;
    var m = Infinity;
    p.variants.forEach(function (v) { var e = effPrice(v); if (e < m) m = e; });
    return m === Infinity ? null : m;
  }
  function minOrig(p) {
    if (!p.variants || !p.variants.length) return null;
    var best = null, m = Infinity;
    p.variants.forEach(function (v) { var e = effPrice(v); if (e < m) { m = e; best = v; } });
    return best && onSale(best) ? best.price : null;
  }

  /* ---------- whatsapp ---------- */
  function waNum() { return (state.config.store.whatsapp || "").replace(/[^0-9]/g, ""); }
  function waLink(text) { return "https://wa.me/" + waNum() + "?text=" + encodeURIComponent(text); }

  /* ---------- branding ---------- */
  function applyBranding() {
    var s = state.config.store;
    document.title = s.name + " — " + s.slogan;
    $("#brandName").textContent = s.name;
    var bt = $("#brandTag"); if (bt) bt.textContent = s.slogan || "";
    $("#brandBadge").textContent = s.name.trim().charAt(0);
    $("#drawerBrand").textContent = s.name;
    $("#footNote").textContent = "جميع الحقوق محفوظة © " + s.name;
    var wa = waLink("السلام عليكم، عندي استفسار عن " + s.name);
    $("#drawerWa").href = wa; $("#footWa").href = wa;
    var sup = (s.support || "").replace(/[^0-9]/g, "");
    ["drawerSupport", "footSupport"].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.hidden = !sup;
      if (sup) el.href = "https://wa.me/" + sup + "?text=" + encodeURIComponent("السلام عليكم، عندي استفسار فني عن " + s.name);
    });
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
    var mo = minOrig(p);
    return '<div class="card' + (p.available === false ? " soon" : "") + '" data-id="' + esc(p.id) + '">'
      + (p.image
        ? '<div class="tile tile-img"><img src="' + esc(imgUrl(p.image)) + '" alt="' + esc(p.name) + '" loading="lazy"></div>'
        : '<div class="tile ' + tileClass(p) + '"><span class="ic">' + esc(p.icon || "🛍️") + "</span><b>" + esc(p.tile || "") + "</b></div>")
      + '<div class="card-name">' + esc(p.name) + "</div>"
      + (mp != null
        ? '<div class="card-price"><span class="p-main">' + fmtMain(mp) + '</span>' + (mo ? '<s class="p-old">' + fmtMain(mo) + "</s>" : "") + '<span class="p-alt">' + fmtAlt(mp) + "</span></div>"
        : "")
      + (mo ? '<span class="badge-sale">خصم ' + Math.round((1 - mp / mo) * 100) + "%</span>" : "")
      + (p.available === false ? '<span class="badge-soon">قريبا</span>' : '<div class="card-cta">اطلب الآن</div>')
      + (p.delivery === "auto" ? '<span class="badge-auto">⚡ تسليم فوري</span>' : '<span class="badge-manual">📲 عبر واتساب</span>')
      + "</div>";
  }

  function renderSections() {
    var cfg = state.config;
    var anyVisible = false;
    var html = "";
    var vis = (cfg.products || []).filter(function (p) { return matches(p); });
    var autos = vis.filter(function (p) { return p.delivery === "auto"; });
    var manuals = vis.filter(function (p) { return p.delivery !== "auto"; });

    function groupByCat(items) {
      var out = "";
      (cfg.categories || []).forEach(function (c) {
        var catItems = items.filter(function (p) { return p.category === c.id; });
        if (!catItems.length) return;
        out += '<div class="cat-block" id="cat-' + esc(c.id) + '"><div class="sub-head">' + esc(c.name) + "</div>" + '<div class="grid">' + catItems.map(cardHtml).join("") + "</div></div>";
      });
      var loose = items.filter(function (p) { return !(cfg.categories || []).some(function (c) { return c.id === p.category; }); });
      if (loose.length) out += '<div class="grid">' + loose.map(cardHtml).join("") + "</div>";
      return out;
    }

    if (autos.length) {
      anyVisible = true;
      html += '<section class="sec" id="sec-auto">'
        + '<div class="sec-head"><span class="sec-title">⚡ التسليم الفوري</span><small class="sec-sub">ادفع برصيدك والكود يصلك لحظيا في حسابك</small></div>'
        + groupByCat(autos) + "</section>";
    }
    if (manuals.length) {
      anyVisible = true;
      html += '<section class="sec" id="sec-manual">'
        + '<div class="sec-head"><span class="sec-title">📲 الطلب عبر واتساب</span><small class="sec-sub">اطلب وبيتم التنفيذ معك يدويا عبر واتساب</small></div>'
        + groupByCat(manuals) + "</section>";
    }
    $("#sections").innerHTML = html;
    $("#emptyMsg").hidden = anyVisible;
    var bs = $("#bestSec");
    if (bs) bs.hidden = !!state.search || !$("#bestRow").children.length;
    var d = "";
    if (autos.length) d += '<button data-sec="sec-auto">⚡ التسليم الفوري</button>';
    if (manuals.length) d += '<button data-sec="sec-manual">📲 الطلب عبر واتساب</button>';
    $("#drawerCats").innerHTML = d;
    observeCards();
  }

  /* ---------- home: category cards + best sellers + wallet card ---------- */
  var CAT_META = {
    topup: { ic: "🎮", sub: "الألعاب المفضلة" },
    giftcards: { ic: "🎁", sub: "آيتونز وجوجل بلاي وأكثر" },
    subs: { ic: "👑", sub: "اشتراكات مميزة" },
    account: { ic: "👤", sub: "شحن لحسابك مباشرة" }
  };
  function renderCatCards() {
    var box = $("#catCards");
    if (!box) return;
    var cats = (state.config.categories || []).filter(function (c) {
      return (state.config.products || []).some(function (p) { return p.category === c.id; });
    });
    box.innerHTML = cats.map(function (c, i) {
      var m = CAT_META[c.id] || { ic: "🛍️", sub: "" };
      return '<button class="cat-card' + (i === 0 ? " gold" : "") + '" data-cat="' + esc(c.id) + '">'
        + '<span class="cc-ic">' + m.ic + "</span>"
        + "<b>" + esc(c.name) + "</b>"
        + (m.sub ? "<small>" + m.sub + "</small>" : "")
        + "</button>";
    }).join("");
  }
  function renderBest() {
    var sec = $("#bestSec"), row = $("#bestRow");
    if (!sec || !row) return;
    var cfg = state.config;
    var prods = (cfg.products || []).filter(function (p) { return p.available !== false; });
    var best = prods.filter(function (p) { return p.featured; });
    if (!best.length) {
      (cfg.categories || []).forEach(function (c) {
        var f = prods.find(function (p) { return p.category === c.id; });
        if (f && best.indexOf(f) === -1) best.push(f);
      });
    }
    best = best.slice(0, 5);
    row.innerHTML = best.map(function (p) {
      var mp = minPrice(p);
      return '<div class="card best-card in" data-id="' + esc(p.id) + '">'
        + (p.image
          ? '<div class="tile tile-img"><img src="' + esc(imgUrl(p.image)) + '" alt="' + esc(p.name) + '" loading="lazy"></div>'
          : '<div class="tile ' + tileClass(p) + '"><span class="ic">' + esc(p.icon || "🛍️") + "</span><b>" + esc(p.tile || "") + "</b></div>")
        + '<div class="card-name">' + esc(p.name) + "</div>"
        + (mp != null ? '<div class="card-price"><span class="p-main">' + fmtMain(mp) + '</span><span class="p-alt">' + fmtAlt(mp) + "</span></div>" : "")
        + '<span class="bc-avail">✓ متوفر الآن</span>'
        + '<div class="card-cta">🛒 أضف للسلة</div>'
        + "</div>";
    }).join("");
    sec.hidden = !!state.search || !best.length;
  }
  function renderHomeWallet() {
    var inEl = $("#hwIn"), outEl = $("#hwOut");
    if (!inEl || !outEl) return;
    var hw = $("#headWallet");
    if (!state.config) { inEl.hidden = true; outEl.hidden = true; if (hw) hw.hidden = true; return; }
    if (acct && acctData) {
      inEl.hidden = false; outEl.hidden = true;
      var rate = state.config.currencies.rate, usd = acctData.balance;
      var main = state.cur === "usd" ? "$" + usd : Math.round(usd * rate).toLocaleString("en-US") + " ج.س";
      var alt = state.cur === "usd" ? Math.round(usd * rate).toLocaleString("en-US") + " ج.س" : "$" + usd;
      $("#hwBal").textContent = main;
      $("#hwAlt").textContent = "= " + alt;
      if (hw) { hw.hidden = false; $("#headBal").textContent = state.cur === "usd" ? "$" + usd : Math.round(usd * rate).toLocaleString("en-US"); }
    } else if (acct) {
      inEl.hidden = false; outEl.hidden = true;
      $("#hwBal").textContent = "…"; $("#hwAlt").textContent = "";
      if (hw) hw.hidden = true;
    } else {
      inEl.hidden = true; outEl.hidden = false;
      if (hw) hw.hidden = true;
    }
  }

  /* ---------- product modal ---------- */
  function openModal(p) {
    state.product = p; state.variant = 0;
    var tile = $("#mTile");
    if (p.image) {
      tile.className = "modal-tile tile-img";
      tile.innerHTML = '<img src="' + esc(imgUrl(p.image)) + '" alt="' + esc(p.name) + '">';
    } else {
      tile.className = "modal-tile " + tileClass(p);
      tile.innerHTML = '<span id="mIcon">' + esc(p.icon || "🛍️") + '</span><b id="mTileTxt">' + esc(p.tile || "") + "</b>";
    }
    $("#mName").textContent = p.name;
    $("#mDesc").textContent = p.note || "";
    $("#mDescWrap").hidden = !(p.note && p.note.trim());
    state.stock = null;
    var hasInput = p.delivery !== "auto" && !!(p.inputLabel && p.inputLabel.trim());
    $("#mInputWrap").hidden = !hasInput;
    if (hasInput) { $("#mInputLabel").textContent = p.inputLabel; $("#mInput").value = ""; $("#mInput").placeholder = p.inputLabel; }
    var isAuto = p.delivery === "auto";
    $("#mAdd").hidden = isAuto;
    $("#mOrder").hidden = isAuto;
    renderVariants();
    updateBuyBtn();
    $("#modal").hidden = false;
    document.body.style.overflow = "hidden";
    if (p.delivery === "auto") {
      walletCall("stock", {}).then(function (res) {
        if (!res.ok || state.product !== p) return;
        var g = (res.counts || {})[p.id] || {};
        state.stock = g;
        renderVariants(); updateBuyBtn();
      }).catch(function () {});
    }
  }

  function variantStock(p, v) {
    if (!state.stock || !v) return null;
    var n = state.stock[v.name];
    return typeof n === "number" ? n : null;
  }
  function renderVariants() {
    var p = state.product;
    var html = "";
    (p.variants || []).forEach(function (v, i) {
      var stock = variantStock(p, v);
      var ep = effPrice(v);
      html += '<button class="variant chip' + (i === state.variant ? " sel" : "") + (stock === 0 ? " out" : "") + '" data-i="' + i + '">'
        + '<span class="v-line1"><span class="v-ic">' + esc(p.icon || "🛍️") + "</span> " + esc(v.name) + "</span>"
        + (stock !== null ? '<span class="v-stock">' + (stock > 0 ? "متبقي " + stock : "نفد") + "</span>" : "")
        + '<span class="v-price2">' + fmtMain(ep) + (onSale(v) ? ' <s>' + fmtMain(v.price) + "</s>" : "") + "</span></button>";
    });
    $("#mVariants").innerHTML = html;
    var v = (p.variants || [])[state.variant];
    if (v) {
      var ep = effPrice(v);
      $("#mPriceMain").textContent = fmtMain(ep);
      $("#mPriceOld").hidden = !onSale(v);
      if (onSale(v)) $("#mPriceOld").textContent = fmtMain(v.price);
      $("#mPriceAlt").textContent = fmtAlt(ep);
      var stock = variantStock(p, v);
      var stockEl = $("#mStock");
      if (p.delivery === "auto" && stock !== null) {
        stockEl.hidden = false;
        stockEl.textContent = (stock > 0 ? "حالة التوفر: متوفر في المخزون (" + stock + ")" : "حالة التوفر: نفد مؤقتا")
          + (acctData ? " · رصيدك: $" + acctData.balance : "");
        stockEl.className = "m-stock " + (stock > 0 ? "in" : "out");
      } else {
        stockEl.hidden = true;
      }
    }
    updateOrder();
    updateBuyBtn();
  }
  function curName() { return state.cur === "usd" ? "دولار" : "جنيه سوداني"; }
  function orderText(p, v, idVal) {
    var msg = "السلام عليكم، أريد طلب:\n" + p.name;
    if (v) msg += "\nالباقة: " + v.name + "\nالسعر: " + fmtMain(effPrice(v)) + " (" + curName() + ")";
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
    state.cart.push({ pid: p.id, name: p.name, icon: p.icon, vname: v.name, price: effPrice(v), ref: idVal });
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
    if (acctData) renderAccount(); else renderHomeWallet();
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
    renderCatCards();
    renderBest();
    renderHomeWallet();
    renderCartBadge();
  }

  /* ---------- account / wallet ---------- */
  var acct = JSON.parse(localStorage.getItem("souq_acct") || "null");
  var acctData = null;
  var authMode = "login";

  function walletCall(action, extra) {
    var payload = Object.assign({ action: action }, extra || {});
    return fetch("/api/wallet", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json(); });
  }

  function refreshAccount() {
    if (!acct) return Promise.resolve();
    return walletCall("login", { phone: acct.phone, pin: acct.pin }).then(function (res) {
      if (res.ok) { acctData = res.account; renderAccount(); updateBuyBtn(); }
      else if (res.error === "auth") { logout(); }
    }).catch(function () {});
  }

  function payMethods() {
    var cfg = state.config;
    var list = Array.isArray(cfg.paymentMethods) ? cfg.paymentMethods : [];
    var out = list.filter(function (m) { return m && m.enabled && m.number; });
    if (!out.length && cfg.store.bankak) out = [{ name: "بنكك", number: cfg.store.bankak, holder: "" }];
    return out;
  }

  var selMethod = 0;

  function renderPayMethods() {
    var ms = payMethods();
    if (selMethod >= ms.length) selMethod = 0;
    var box = $("#tpMethods");
    box.innerHTML = ms.length > 1 ? ms.map(function (m, i) {
      return '<button type="button" class="tp-chip' + (i === selMethod ? " on" : "") + '" data-i="' + i + '">' + esc(m.name) + "</button>";
    }).join("") : "";
    var warn = (state.config.store.topupWarning || "").trim();
    var warnEl = $("#topupWarn");
    warnEl.hidden = !warn;
    if (warn) warnEl.textContent = "⚠️ " + warn;
    var m = ms[selMethod];
    var card = $("#payCard");
    card.hidden = !m;
    if (m) {
      $("#pcName").textContent = m.name;
      $("#pcNumber").textContent = m.number || "—";
      $("#pcHolderWrap").hidden = !(m.holder && m.holder.trim());
      $("#pcHolder").textContent = m.holder || "";
    }
    $("#bankakNote").textContent = "حول المبلغ ثم سجل طلبك هنا — يُضاف رصيدك بعد تأكيد التحويل.";
  }

  function renderAccount() {
    if (!acctData) return;
    $("#acctName").textContent = acctData.name;
    var rate = state.config.currencies.rate;
    var usd = acctData.balance;
    var main = state.cur === "usd" ? "$" + usd : Math.round(usd * rate).toLocaleString("en-US") + " ج.س";
    var alt = state.cur === "usd" ? Math.round(usd * rate).toLocaleString("en-US") + " ج.س" : "$" + usd;
    $("#acctBalance").textContent = main;
    $("#acctBalanceAlt").textContent = alt;
    renderPayMethods();

    var txAll = acctData.transactions || [];
    var dep = 0, spent = 0;
    txAll.forEach(function (t) { if (t.amount >= 0) dep += t.amount; else spent -= t.amount; });
    $("#wStats").innerHTML = txAll.length
      ? '<div class="w-stat"><small>إجمالي الإيداعات</small><b>$' + Math.round(dep * 100) / 100 + '</b></div>'
        + '<div class="w-stat"><small>المشتريات والمدفوعات</small><b>$' + Math.round(spent * 100) / 100 + '</b></div>'
        + '<div class="w-stat"><small>عدد العمليات</small><b>' + txAll.length + '</b></div>'
      : "";
    $("#transferSec").hidden = !acctData.canTransfer;
    var ph = acctData.purchases || [];
    $("#purchasesList").innerHTML = ph.length ? ph.map(function (p) {
      return '<div class="mini-item"><b>' + esc(p.product) + " — " + esc(p.variant) + "</b>"
        + '<span class="code-line">' + esc(p.code) + "</span>"
        + "<small>$" + p.price + " · " + (p.at || "").slice(0, 10) + "</small></div>";
    }).join("") : '<p class="modal-note">لا مشتريات بعد. المنتجات ذات التسليم الفوري ⚡ تظهر أكوادها هنا.</p>';

    var tx = acctData.transactions || [];
    $("#txnList").innerHTML = tx.length ? tx.map(function (t) {
      var pos = t.amount >= 0;
      return '<div class="txn-row"><span class="txn-ic ' + (pos ? "in" : "out") + '">' + (pos ? "🪙" : "🛍️") + '</span>'
        + '<div class="txn-mid"><b>' + esc(t.note) + "</b><small>" + (t.at || "").slice(0, 10) + "</small></div>"
        + '<span class="txn-amt ' + (pos ? "pos" : "neg") + '">' + (pos ? "+" : "−") + " $" + Math.abs(t.amount) + "</span></div>";
    }).join("") : '<p class="modal-note">لا معاملات بعد.</p>';
    renderHomeWallet();
  }

  function openAcct(goto) {
    goto = goto || "wallet";
    var td = $("#topupDone"); if (td) td.hidden = true;
    document.querySelectorAll(".wallet-actions button").forEach(function (x) { x.classList.toggle("on", x.getAttribute("data-goto") === goto); });
    var pw = $("#panelWallet"); if (pw) pw.hidden = goto !== "wallet";
    var pp = $("#panelPurchases"); if (pp) pp.hidden = goto !== "purchases";
    var pt = $("#panelTxns"); if (pt) pt.hidden = goto !== "txns";
    $("#acctAuth").hidden = !!acct;
    $("#acctView").hidden = !acct;
    $("#acctModal").hidden = false;
    document.body.style.overflow = "hidden";
    if (acct) refreshAccount();
  }
  function closeAcct() { $("#acctModal").hidden = true; document.body.style.overflow = ""; }

  function logout() {
    acct = null; acctData = null;
    localStorage.removeItem("souq_acct");
    updateBuyBtn();
    renderHomeWallet();
    closeAcct();
  }

  function setAuthMode(mode) {
    authMode = mode;
    $("#authTitle").textContent = mode === "login" ? "تسجيل الدخول" : "حساب جديد";
    $("#nameWrap").hidden = mode === "login";
    $("#authGo").textContent = mode === "login" ? "دخول" : "تسجيل";
    $("#authSwitch").textContent = mode === "login" ? "ليس لديك حساب؟ سجل الآن" : "لديك حساب؟ ادخل";
    $("#authError").hidden = true;
  }

  function authGo() {
    var phone = $("#aPhone").value.replace(/[^0-9]/g, "");
    var pin = $("#aPin").value.trim();
    var err = $("#authError");
    err.hidden = true;
    if (authMode === "signup") {
      var name = $("#aName").value.trim();
      walletCall("signup", { phone: phone, pin: pin, name: name }).then(function (res) {
        if (res.ok) {
          acct = { phone: phone, pin: pin };
          localStorage.setItem("souq_acct", JSON.stringify(acct));
          closeAcct(); openAcct();
        } else {
          err.textContent = res.error === "exists" ? "هذا الرقم مسجل بالفعل، جرب الدخول." : "تأكد من الاسم والرقم والرقم السري (4 أرقام فأكثر).";
          err.hidden = false;
        }
      }).catch(function () { err.textContent = "فشل الاتصال، حاول مجددا."; err.hidden = false; });
    } else {
      walletCall("login", { phone: phone, pin: pin }).then(function (res) {
        if (res.ok) {
          acct = { phone: phone, pin: pin };
          localStorage.setItem("souq_acct", JSON.stringify(acct));
          acctData = res.account;
          closeAcct(); openAcct(); updateBuyBtn();
        } else {
          err.textContent = "رقم الهاتف أو الرقم السري غير صحيح.";
          err.hidden = false;
        }
      }).catch(function () { err.textContent = "فشل الاتصال، حاول مجددا."; err.hidden = false; });
    }
  }

  var receiptData = null;

  function compressReceipt(file) {
    return new Promise(function (resolve, reject) {
      var rd = new FileReader();
      rd.onload = function () {
        var img = new Image();
        img.onload = function () {
          var max = 900, w = img.width, h = img.height;
          if (Math.max(w, h) > max) { var s = max / Math.max(w, h); w = Math.round(w * s); h = Math.round(h * s); }
          var cv = document.createElement("canvas");
          cv.width = w; cv.height = h;
          cv.getContext("2d").drawImage(img, 0, 0, w, h);
          var q = 0.55, out = cv.toDataURL("image/jpeg", q);
          while (out.length > 400000 && q > 0.25) { q -= 0.1; out = cv.toDataURL("image/jpeg", q); }
          if (out.length > 430000) { reject(new Error("too-big")); return; }
          resolve(out);
        };
        img.onerror = function () { reject(new Error("bad-image")); };
        img.src = rd.result;
      };
      rd.onerror = function () { reject(new Error("read")); };
      rd.readAsDataURL(file);
    });
  }

  function topupGo() {
    var amount = parseFloat($("#topupAmount").value);
    var txn = $("#tpTxn").value.trim();
    var msg = $("#topupMsg");
    if (!(amount > 0)) { msg.textContent = "أدخل مبلغا صحيحا."; msg.hidden = false; return; }
    var hasReceipt = !!($("#tpReceipt").files && $("#tpReceipt").files[0]);
    if (!txn && !hasReceipt) { msg.textContent = "أدخل رقم العملية أو أرفق صورة الإشعار — يكفي أحدهما."; msg.hidden = false; return; }
    var btn = $("#topupGo");
    btn.disabled = true; btn.textContent = "جاري الإرسال...";
    var file = $("#tpReceipt").files[0];
    var prep = file ? compressReceipt(file) : Promise.resolve(null);
    prep.then(function (dataUri) {
      var ms = payMethods();
      var payload = { phone: acct.phone, pin: acct.pin, amount: amount, currency: $("#topupCur").value, txnNo: txn, method: ms[selMethod] ? ms[selMethod].name : "" };
      if (dataUri) payload.receipt = dataUri;
      return walletCall("topup_request", payload);
    }).then(function (res) {
      btn.disabled = false; btn.textContent = "رفع الطلب";
      if (res.ok) {
        msg.textContent = "تم تسجيل طلبك ✓ يُضاف رصيدك بعد تأكيد التحويل.";
        $("#topupAmount").value = ""; $("#tpTxn").value = "";
        var eta = (state.config.store.topupEta || "").trim();
        $("#topupDoneEta").textContent = "طلبك قيد المراجعة — " + (eta ? "بيتم شحن رصيدك خلال " + eta + " بإذن الله." : "بيتم شحن رصيدك بعد تأكيد التحويل.");
        $("#topupDone").hidden = false;
        $("#tpReceipt").value = ""; $("#tpPreview").hidden = true; $("#tpFileName").hidden = true; $("#tpReceiptBox").classList.remove("has-file"); receiptData = null;
        refreshAccount();
      } else {
        msg.textContent = res.error === "amount" ? "المبلغ أكبر من الحد المسموح — قسم الطلب على دفعتين أو تواصل مع الدعم."
          : res.error === "fields" ? "أدخل رقم العملية أو أرفق صورة الإشعار — يكفي أحدهما."
          : res.error === "receipt" ? "صورة الإشعار غير مقبولة — جرب صورة أوضح وأصغر."
          : res.error === "auth" ? "انتهت الجلسة — سجل الدخول مجددا."
          : "تعذر تسجيل الطلب، حاول مجددا.";
      }
      msg.hidden = false;
    }).catch(function (e) {
      btn.disabled = false; btn.textContent = "رفع الطلب";
      msg.textContent = e && e.message === "too-big" ? "الصورة كبيرة جدا، خذ لقطة أوضح وأصغر." : "فشل الاتصال.";
      msg.hidden = false;
    });
  }

  function updateBuyBtn() {
    var btn = $("#mBuy");
    if (!state.product) { btn.hidden = true; return; }
    var v = (state.product.variants || [])[state.variant];
    var auto = state.product.delivery === "auto";
    $("#mFulfill").textContent = auto ? "⚡ تسليم فوري: يصلك الكود لحظيا في حسابك" : "📲 تسليم يدوي: يتم تنفيذ طلبك عبر واتساب";
    $("#mFulfill").className = "fulfill-badge " + (auto ? "auto" : "manual");
    if (!v || !auto) { btn.hidden = true; return; }
    if (!acct) { btn.hidden = false; btn.disabled = false; btn.textContent = "سجل الدخول للشراء الفوري من رصيدك"; return; }
    btn.hidden = false;
    var stock = variantStock(state.product, v);
    if (stock === 0) {
      btn.disabled = true;
      btn.textContent = "نفد المخزون حاليا";
      return;
    }
    var bal = acctData ? acctData.balance : 0;
    if (bal >= effPrice(v)) {
      btn.disabled = false;
      btn.textContent = "شراء فوري من رصيدك — " + fmtMain(effPrice(v));
    } else {
      btn.disabled = true;
      btn.textContent = "رصيدك غير كافٍ للشراء الفوري — اشحن رصيدك";
    }
  }

  function buyNow() {
    if (!acct) { openAcct(); return; }
    var p = state.product;
    var v = (p.variants || [])[state.variant];
    if (!v) return;
    var btn = $("#mBuy");
    btn.disabled = true;
    btn.textContent = "جارٍ تنفيذ الشراء…";
    walletCall("buy", { phone: acct.phone, pin: acct.pin, productId: p.id, variant: state.variant, ref: $("#mInput").value.trim() }).then(function (res) {
      if (res.ok) {
        closeModal();
        $("#codeProduct").textContent = p.name + " — " + v.name;
        $("#codeValue").textContent = res.code;
        $("#codeModal").hidden = false;
        refreshAccount();
      } else {
        btn.textContent = res.error === "nostock" ? "نفد المخزون حاليا" : "تعذر الشراء، حاول مجددا";
        setTimeout(updateBuyBtn, 2500);
      }
    }).catch(function () { btn.textContent = "فشل الاتصال، حاول مجددا"; setTimeout(updateBuyBtn, 2500); });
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
      fetch("/api/config?t=" + Date.now()).then(function (r) { return r.ok ? r.json() : null; }).then(function (remote) {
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
    function goHome(e) {
      if (e) e.preventDefault();
      closeAll(); closeAcct();
      $("#modal").hidden = true; $("#codeModal").hidden = true;
      document.body.style.overflow = "";
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    $("#brandHome").addEventListener("click", goHome);
    $("#drawerHome").addEventListener("click", goHome);
    $("#acctHome").addEventListener("click", goHome);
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

    $("#acctBtn").addEventListener("click", openAcct);
    $("#acctClose").addEventListener("click", closeAcct);
    $("#acctModal").addEventListener("click", function (e) { if (e.target === $("#acctModal")) closeAcct(); });
    $("#authGo").addEventListener("click", authGo);
    $("#authSwitch").addEventListener("click", function () { setAuthMode(authMode === "login" ? "signup" : "login"); });
    $("#acctLogout").addEventListener("click", logout);
    $("#topupGo").addEventListener("click", topupGo);
    $("#topupDoneOk").addEventListener("click", function () { $("#topupDone").hidden = true; });
    $("#pcCopy").addEventListener("click", function () {
      var n = $("#pcNumber").textContent.trim();
      if (!n || n === "—") return;
      var done = function () { toast("تم نسخ رقم الحساب ✓"); };
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(n).then(done).catch(done); }
      else { var t = document.createElement("textarea"); t.value = n; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); } catch (e) {} t.remove(); done(); }
    });
    $("#trGo").addEventListener("click", function () {
      var to = $("#trTo").value.replace(/[^0-9]/g, "");
      var amount = parseFloat($("#trAmount").value);
      var msg = $("#trMsg");
      msg.hidden = true;
      if (!to || !(amount > 0)) { msg.textContent = "اكتب رقم هاتف المستلم والمبلغ."; msg.hidden = false; return; }
      var btn = $("#trGo");
      btn.disabled = true; btn.textContent = "جارٍ الإرسال…";
      walletCall("transfer", { phone: acct.phone, pin: acct.pin, to: to, amount: amount }).then(function (res) {
        btn.disabled = false; btn.textContent = "إرسال التحويل";
        if (res.ok) {
          msg.textContent = "تم التحويل إلى " + (res.toName || to) + " ✓";
          $("#trTo").value = ""; $("#trAmount").value = "";
          refreshAccount();
        } else {
          msg.textContent = res.error === "recipient" ? "الرقم غير مسجل في المتجر." : res.error === "balance" ? "رصيدك غير كافٍ لهذا التحويل." : res.error === "denied" ? "صلاحية التحويل غير مفعلة لحسابك — تواصل مع المتجر." : "تعذر التحويل، حاول مجددا.";
        }
        msg.hidden = false;
      }).catch(function () {
        btn.disabled = false; btn.textContent = "إرسال التحويل";
        msg.textContent = "فشل الاتصال."; msg.hidden = false;
      });
    });
    $("#tpMethods").addEventListener("click", function (e) {
      var b = e.target.closest(".tp-chip");
      if (!b) return;
      selMethod = parseInt(b.getAttribute("data-i"), 10) || 0;
      renderPayMethods();
    });
    ["modalHome", "cartHome", "codeHome", "acctHome2"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener("click", goHome);
    });
    document.querySelectorAll(".wallet-actions button").forEach(function (b) {
      b.addEventListener("click", function () {
        var k = b.getAttribute("data-goto");
        document.querySelectorAll(".wallet-actions button").forEach(function (x) { x.classList.remove("on"); });
        b.classList.add("on");
        $("#panelWallet").hidden = k !== "wallet";
        $("#panelPurchases").hidden = k !== "purchases";
        $("#panelTxns").hidden = k !== "txns";
      });
    });
    document.querySelectorAll(".acct-tab").forEach(function (tab) {
      tab.addEventListener("click", function () {
        document.querySelectorAll(".acct-tab").forEach(function (t) { t.classList.remove("active"); });
        tab.classList.add("active");
        var k = tab.getAttribute("data-tab");
        $("#panelWallet").hidden = k !== "wallet";
        $("#panelPurchases").hidden = k !== "purchases";
        $("#panelTxns").hidden = k !== "txns";
      });
    });
    $("#tpReceipt").addEventListener("change", function () {
      var f = this.files[0];
      if (!f) { $("#tpPreview").hidden = true; $("#tpFileName").hidden = true; $("#tpReceiptBox").classList.remove("has-file"); return; }
      $("#tpFileName").textContent = "✓ " + f.name;
      $("#tpFileName").hidden = false;
      $("#tpReceiptBox").classList.add("has-file");
      compressReceipt(f).then(function (d) { receiptData = d; $("#tpPreview").src = d; $("#tpPreview").hidden = false; })
        .catch(function () { $("#tpPreview").hidden = true; toast("تعذر قراءة الصورة"); });
    });
    $("#mBuy").addEventListener("click", buyNow);
    $("#codeClose").addEventListener("click", function () { $("#codeModal").hidden = true; document.body.style.overflow = ""; });
    $("#codeCopy").addEventListener("click", function () {
      var t = $("#codeValue").textContent;
      if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { toast("تم نسخ الكود ✓"); });
    });
    setAuthMode("login");
    if (acct) refreshAccount();
    renderHomeWallet();

    /* ---------- phase-1 home interactions ---------- */
    $$(".hero-cta").forEach(function (a) {
      a.addEventListener("click", function (e) {
        e.preventDefault();
        var el = document.getElementById("bestSec");
        if (el && !el.hidden) el.scrollIntoView({ behavior: "smooth", block: "start" });
        else window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });
    $("#catCards").addEventListener("click", function (e) {
      var b = e.target.closest("[data-cat]");
      if (!b) return;
      state.search = ""; $("#searchInput").value = "";
      renderSections();
      var el = document.getElementById("cat-" + b.getAttribute("data-cat"));
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    $("#bestRow").addEventListener("click", function (e) {
      var c = e.target.closest("[data-id]");
      if (!c || !state.config) return;
      var p = (state.config.products || []).find(function (x) { return x.id === c.getAttribute("data-id"); });
      if (p && p.available !== false) openModal(p);
    });
    $("#hwTopup").addEventListener("click", function () { openAcct("wallet"); });
    $("#hwTxns").addEventListener("click", function () { openAcct("txns"); });
    $("#hwLogin").addEventListener("click", function () { openAcct("wallet"); });
    $("#headWallet").addEventListener("click", function () { openAcct("wallet"); });
    function bnActivate(id) {
      $$("#bnav .bn-item").forEach(function (x) { x.classList.toggle("on", x.id === id); });
    }
    $("#bnHome").addEventListener("click", function () { bnActivate("bnHome"); goHome(); });
    $("#bnCats").addEventListener("click", function () { bnActivate("bnCats"); closeAll(); $("#drawer").hidden = false; $("#drawerOverlay").hidden = false; });
    $("#bnOrders").addEventListener("click", function () { bnActivate("bnOrders"); openAcct("purchases"); });
    $("#bnWallet").addEventListener("click", function () { bnActivate("bnWallet"); openAcct("wallet"); });
    $("#bnAcct").addEventListener("click", function () { bnActivate("bnAcct"); openAcct("wallet"); });
    $("#cartItems").addEventListener("click", function (e) {
      var b = e.target.closest(".ci-del");
      if (!b) return;
      state.cart.splice(parseInt(b.getAttribute("data-i"), 10), 1);
      saveCart(); renderCart();
    });
  });
})();
