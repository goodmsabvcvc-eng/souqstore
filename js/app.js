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
    return /^assets\/p-/.test(src) ? "/api/image?p=" + encodeURIComponent(src) : src;
  }

  /* ---------- line icons (no emojis) ---------- */
  var ICONS = {
    game: '<path d="M6 9h4M8 7v4M15 8h.01M17 10h.01M17.5 5h-11A4.5 4.5 0 0 0 2 9.5v5A4.5 4.5 0 0 0 6.5 19h11a4.5 4.5 0 0 0 4.5-4.5v-5A4.5 4.5 0 0 0 17.5 5Z"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
    crown: '<path d="m3 8 4 4 5-6 5 6 4-4-1.5 11h-15L3 8Z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5"/>',
    bag: '<path d="M6 7h12l1 13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L6 7Z"/><path d="M9 10V6a3 3 0 0 1 6 0v4"/>',
    bolt: '<path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.2L4 21l1.8-5.4A8 8 0 1 1 21 12Z"/>',
    cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="17" cy="20" r="1.5"/><path d="M3 4h2l2.6 11.4a1.5 1.5 0 0 0 1.5 1.1h7.9a1.5 1.5 0 0 0 1.5-1.2L20 8H6"/>',
    check: '<path d="m4 12.5 5 5L20 6.5"/>',
    warn: '<path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 10v4M12 17.2h.01"/>',
    coin: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v9M15 9.5c-.7-1-1.8-1.5-3-1.5-1.7 0-3 .9-3 2.3 0 3.2 6 1.4 6 4.4 0 1.4-1.3 2.3-3 2.3-1.2 0-2.3-.5-3-1.5"/>',
    sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5 5l1.8 1.8M17.2 17.2 19 19M19 5l-1.8 1.8M6.8 17.2 5 19"/>',
    moon: '<path d="M20 13.5A8 8 0 1 1 10.5 4 6.5 6.5 0 0 0 20 13.5Z"/>',
    flame: '<path d="M12 3s5 4.5 5 9.5a5 5 0 0 1-10 0c0-2 1-3.8 1-3.8s.5 1.3 1.8 1.8C9.5 8 12 3 12 3Z"/>',
    card: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>',
    receipt: '<path d="M5 3h14v18l-2.5-1.5L14 21l-2-1.5L10 21l-2.5-1.5L5 21V3Z"/><path d="M9 8h6M9 12h6"/>'
  };
  function ic(name) {
    return '<svg class="si" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || ICONS.bag) + "</svg>";
  }

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (m) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]; }); }

  /* ---------- prices ---------- */
  function curList() { var c = state.config && state.config.currencies; return (c && Array.isArray(c.list)) ? c.list : []; }
  function rateOf(code) {
    if (code === "usd") return 1;
    if (code === "sdg") { var r = state.config.currencies.rate; return r > 0 ? r : 1; }
    var f = curList().filter(function (x) { return x.code === code; })[0];
    return f && f.rate > 0 ? f.rate : 1;
  }
  function curSuffix(code) {
    if (code === "sdg") return " ج.س";
    var f = curList().filter(function (x) { return x.code === code; })[0];
    return f ? " " + (f.name || f.code) : "";
  }
  function fmtCur(price, code) {
    if (code === "usd") return "$" + (Math.round(price * 100) / 100);
    return Math.round(price * rateOf(code)).toLocaleString("en-US") + curSuffix(code);
  }
  function fmtMain(price) { return fmtCur(price, state.cur); }
  function fmtAlt(price) { return state.cur === "usd" ? fmtCur(price, "sdg") : fmtCur(price, "usd"); }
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
    var fw = document.getElementById("footWa"); if (fw) fw.href = wa;
    var sup = (s.support || "").replace(/[^0-9]/g, "");
    var dSup = document.getElementById("dSupport");
    if (dSup) dSup.href = sup ? "https://wa.me/" + sup + "?text=" + encodeURIComponent("السلام عليكم، أحتاج مساعدة خدمة العملاء في " + s.name) : wa;
    ["footSupport"].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.hidden = !sup;
      if (sup) el.href = "https://wa.me/" + sup + "?text=" + encodeURIComponent("السلام عليكم، عندي استفسار فني عن " + s.name);
    });
    var fg = document.getElementById("authForgot");
    if (fg) {
      var fgBase = sup ? "https://wa.me/" + sup : wa.split("?")[0];
      fg.href = fgBase + "?text=" + encodeURIComponent("السلام عليكم، نسيت كلمة المرور لحسابي في " + s.name + ". بيانات حسابي (الإيميل أو رقم الهاتف): ");
    }
  }

  function updateAuthUI() {
    var dAuth = document.getElementById("dAuthBtn");
    if (dAuth) dAuth.textContent = acct ? "تسجيل الخروج" : "تسجيل الدخول";
    var hr = document.getElementById("headRegister");
    if (hr) hr.hidden = !!acct;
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
      + '<div class="tile tile-img"><img src="' + esc(prodImg(p)) + '" alt="' + esc(p.name) + '" loading="lazy"></div>'
      + '<div class="card-name">' + esc(p.name) + "</div>"
      + (mp != null
        ? '<div class="card-price"><span class="p-main">' + fmtMain(mp) + '</span>' + (mo ? '<s class="p-old">' + fmtMain(mo) + "</s>" : "") + '<span class="p-alt">' + fmtAlt(mp) + "</span></div>"
        : "")
      + (mo ? '<span class="badge-sale">خصم ' + Math.round((1 - mp / mo) * 100) + "%</span>" : "")
      + (p.available === false ? '<span class="badge-soon">قريبا</span>' : '<div class="card-cta">اطلب الآن</div>')
      + (p.delivery === "auto" ? '<span class="badge-auto">' + ic("bolt") + ' تسليم فوري</span>' : '<span class="badge-manual">' + ic("chat") + ' عبر واتساب</span>')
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
        + '<div class="sec-head"><span class="sec-title">' + ic("bolt") + ' التسليم الفوري</span><small class="sec-sub">ادفع برصيدك والكود يصلك لحظيا في حسابك</small></div>'
        + groupByCat(autos) + "</section>";
    }
    if (manuals.length) {
      anyVisible = true;
      html += '<section class="sec" id="sec-manual">'
        + '<div class="sec-head"><span class="sec-title">' + ic("chat") + ' الطلب عبر واتساب</span><small class="sec-sub">اطلب وبيتم التنفيذ معك يدويا عبر واتساب</small></div>'
        + groupByCat(manuals) + "</section>";
    }
    $("#sections").innerHTML = html;
    $("#emptyMsg").hidden = anyVisible;
    var bs = $("#bestSec");
    if (bs) bs.hidden = !!state.search || !$("#bestRow").children.length;
    var d = "";
    ((state.config && state.config.categories) || []).forEach(function (c) {
      d += '<button type="button" data-cat="' + esc(c.id) + '">' + esc(c.name) + "</button>";
    });
    $("#dGamesSub").innerHTML = d;
    observeCards();
  }

  /* ---------- home: category cards + best sellers + wallet card ---------- */
  var CAT_META = {
    topup: { svg: "game", sub: "الألعاب المفضلة", img: "assets/cat-topup.jpg" },
    giftcards: { svg: "gift", sub: "آيتونز وجوجل بلاي وأكثر", img: "assets/cat-giftcards.jpg" },
    subs: { svg: "crown", sub: "اشتراكات مميزة", img: "assets/cat-subs.jpg" },
    account: { svg: "user", sub: "شحن لحسابك مباشرة", img: "assets/cat-account.jpg" },
    _default: { svg: "bag", sub: "", img: "assets/cat-default.jpg" }
  };
  function catMeta(id) { return CAT_META[id] || CAT_META._default; }
  /* photo fallback chain: product image -> category cover -> default category photo */
  function prodImg(p) {
    if (p.image) return imgUrl(p.image);
    var cats = (state.config && state.config.categories) || [];
    for (var i = 0; i < cats.length; i++) {
      if (cats[i].id === p.category && cats[i].image) return imgUrl(cats[i].image);
    }
    return catMeta(p.category).img;
  }
  function renderCatCards() {
    var box = $("#catCards");
    if (!box) return;
    var cats = (state.config.categories || []).filter(function (c) {
      return (state.config.products || []).some(function (p) { return p.category === c.id; });
    });
    box.innerHTML = cats.map(function (c, i) {
      var m = catMeta(c.id);
      return '<button class="cat-card' + (i === 0 ? " gold" : "") + '" data-cat="' + esc(c.id) + '">'
        + '<img class="cc-img" src="' + esc(c.image ? imgUrl(c.image) : m.img) + '" alt="' + esc(c.name) + '" loading="lazy">'
        + '<span class="cc-shade"></span>'
        + '<span class="cc-ic">' + ic(m.svg) + "</span>"
        + '<span class="cc-txt"><b>' + esc(c.name) + "</b>"
        + (m.sub ? "<small>" + m.sub + "</small>" : "")
        + "</span></button>";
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
        + '<div class="tile tile-img"><img src="' + esc(prodImg(p)) + '" alt="' + esc(p.name) + '" loading="lazy"></div>'
        + '<div class="card-name">' + esc(p.name) + "</div>"
        + (mp != null ? '<div class="card-price"><span class="p-main">' + fmtMain(mp) + '</span><span class="p-alt">' + fmtAlt(mp) + "</span></div>" : "")
        + '<span class="bc-avail">' + ic("check") + ' متوفر الآن</span>'
        + '<div class="card-cta">' + ic("cart") + ' أضف للسلة</div>'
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
      var usd = acctData.balance;
      var main = fmtMain(usd);
      var alt = fmtAlt(usd);
      $("#hwBal").textContent = main;
      $("#hwAlt").textContent = "= " + alt;
      if (hw) { hw.hidden = false; $("#headBal").textContent = fmtCur(usd, state.cur); }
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
  var COND_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4.5 12.5 5 5 10-11"/></svg>';
  var DEFAULT_CONDITIONS = [
    "شحن آمن 100% — بياناتك في أمان تام",
    "تسليم فوري للمنتجات التلقائية، والطلبات اليدوية خلال 24 ساعة",
    "تأكد من بياناتك (الآيدي/الرقم) — لا استرجاع بعد تنفيذ الشحن"
  ];
  function storeConditions() {
    var c = state.config && state.config.store && state.config.store.conditions;
    return (Array.isArray(c) && c.filter(function (x) { return x && x.trim(); }).length) ? c.filter(function (x) { return x && x.trim(); }) : DEFAULT_CONDITIONS;
  }
  function renderConditions() {
    var bar = $("#condBar");
    if (bar) {
      bar.innerHTML = storeConditions().map(function (c) { return '<div class="cond-item">' + COND_ICON + '<span>' + esc(c) + "</span></div>"; }).join("");
      bar.hidden = false;
    }
  }
  function openModal(p) {
    state.product = p; state.variant = 0;
    var tile = $("#mTile");
    tile.className = "modal-tile tile-img";
    tile.innerHTML = '<img src="' + esc(prodImg(p)) + '" alt="' + esc(p.name) + '">';
    $("#mName").textContent = p.name;
    $("#mDesc").textContent = p.note || "";
    $("#mDescWrap").hidden = !(p.note && p.note.trim());
    var mc = $("#mCond");
    if (mc) { mc.innerHTML = storeConditions().map(function (c) { return '<div class="cond-item">' + COND_ICON + '<span>' + esc(c) + "</span></div>"; }).join(""); mc.hidden = false; }
    var sim = $("#mSim"), simRow = $("#mSimRow");
    if (sim && simRow && state.config) {
      var sims = (state.config.products || []).filter(function (x) { return x.id !== p.id && x.available !== false && x.category === p.category; }).slice(0, 8);
      if (sims.length) {
        simRow.innerHTML = sims.map(function (x) {
          var mp = minPrice(x);
          return '<div class="sim-card" data-pid="' + esc(x.id) + '">' + (x.image ? '<img class="sim-img" src="' + esc(prodImg(x)) + '" alt="">' : '<div class="sim-img"></div>') + '<b>' + esc(x.name) + '</b>' + (mp != null ? '<small>' + fmtMain(mp) + "</small>" : "") + "</div>";
        }).join("");
        sim.hidden = false;
      } else sim.hidden = true;
    }
    history.pushState({ souqLayer: "modal" }, "");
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
        + '<span class="v-line1">' + esc(v.name) + "</span>"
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
  function curName() {
    if (state.cur === "usd") return "دولار";
    if (state.cur === "sdg") return "جنيه سوداني";
    var f = curList().filter(function (x) { return x.code === state.cur; })[0];
    return f ? f.name : state.cur;
  }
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
  function hideLayers() {
    $("#cartDrawer").hidden = true; $("#drawer").hidden = true; $("#drawerOverlay").hidden = true;
    $("#modal").hidden = true; state.product = null; document.body.style.overflow = "";
  }
  function closeModal() { if (history.state && history.state.souqLayer) { history.back(); } else hideLayers(); }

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
    closeModal(); toast("أضيف إلى السلة");
  }
  function renderCart() {
    var html = "";
    if (!state.cart.length) html = '<p class="cart-empty">السلة فارغة حاليا.</p>';
    state.cart.forEach(function (it, i) {
      html += '<div class="cart-item"><span class="ci-ic">' + ic("bag") + '</span>'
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
  function openCart() { renderCart(); $("#cartDrawer").hidden = false; $("#drawerOverlay").hidden = false; history.pushState({ souqLayer: "cart" }, ""); }
  function closeAll() { if (history.state && history.state.souqLayer) { history.back(); } else hideLayers(); }

  function toast(msg) {
    var t = $("#toast");
    t.textContent = msg; t.hidden = false;
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.hidden = true; }, 1700);
  }

  /* ---------- currency ---------- */
  function renderCurToggle() {
    var box = document.querySelector(".cur-toggle");
    if (!box || !state.config) return;
    box.querySelectorAll(".cur-btn[data-extra]").forEach(function (b) { b.remove(); });
    curList().forEach(function (c) {
      var b = document.createElement("button");
      b.className = "cur-btn"; b.type = "button"; b.setAttribute("data-code", c.code); b.setAttribute("data-extra", "1");
      b.textContent = c.code;
      box.appendChild(b);
    });
    var codes = ["usd", "sdg"].concat(curList().map(function (c) { return c.code; }));
    if (codes.indexOf(state.cur) < 0) state.cur = "usd";
    box.querySelectorAll(".cur-btn").forEach(function (b) { b.classList.toggle("active", b.getAttribute("data-code") === state.cur); });
    var tp = $("#topupCur");
    if (tp) {
      var keep = tp.value;
      tp.innerHTML = '<option value="SDG">ج.س</option><option value="USD">$</option>' + curList().map(function (c) { return '<option value="' + c.code + '">' + c.code + '</option>'; }).join("");
      tp.value = keep && tp.querySelector('option[value="' + keep + '"]') ? keep : "SDG";
    }
  }
  function setCur(cur) {
    state.cur = cur;
    localStorage.setItem("cur", cur);
    if (!state.config) return;
    document.querySelectorAll(".cur-toggle .cur-btn").forEach(function (b) { b.classList.toggle("active", b.getAttribute("data-code") === cur); });
    renderSections();
    renderBest();
    if (state.product) renderVariants();
    renderCart();
    if (acctData) renderAccount(); else renderHomeWallet();
  }

  /* ---------- hero slider (admin-driven, photo slides) ---------- */
  var DEFAULT_HERO = [
    { title: "شحن ألعاب فوري", sub: "ببجي، فري فاير وأكثر — رصيدك يصلك لحظيا", cta: "تسوق الآن", image: "assets/hero-1.jpg" },
    { title: "بطاقات هدايا رسمية", sub: "آيتونز، جوجل بلاي، بلايستيشن وأكثر", cta: "اكتشف البطاقات", image: "assets/hero-2.jpg" },
    { title: "اشتراكاتك المفضلة", sub: "نتفليكس، شاهد، يوتيوب بريميوم وأكثر", cta: "تصفح الاشتراكات", image: "assets/hero-3.jpg" }
  ];
  function heroSlides() {
    var h = state.config && state.config.hero;
    var slides = h && Array.isArray(h.slides) ? h.slides.filter(function (s) { return s && (s.title || s.image); }) : [];
    return slides.length ? slides : DEFAULT_HERO;
  }
  function renderHero() {
    var box = $("#slider");
    if (!box) return;
    box.innerHTML = heroSlides().map(function (s, i) {
      var img = s.image ? imgUrl(s.image) : DEFAULT_HERO[i % DEFAULT_HERO.length].image;
      return '<div class="slide' + (i === 0 ? " on" : "") + '" style="background-image:url(\'' + esc(img) + '\')">'
        + '<div class="slide-shade"></div>'
        + '<div class="slide-content"><h2>' + esc(s.title || "") + "</h2>"
        + (s.sub ? "<p>" + esc(s.sub) + "</p>" : "")
        + '<a class="hero-cta" href="#">' + esc(s.cta || "تسوق الآن") + "</a></div></div>";
    }).join("");
    initSlider();
  }

  /* ---------- slider ---------- */
  var slideI = 0, slideTimer = null;
  function heroGo(i) {
    var slides = $$("#slider .slide");
    if (!slides.length) return;
    slideI = ((i % slides.length) + slides.length) % slides.length;
    slides.forEach(function (s, j) { s.classList.toggle("on", j === slideI); });
    $$("#dots i").forEach(function (d, j) { d.classList.toggle("on", j === slideI); });
  }
  function heroAuto() {
    if (slideTimer) clearInterval(slideTimer);
    slideTimer = setInterval(function () { heroGo(slideI + 1); }, 4500);
  }
  function initSlider() {
    var slides = $$("#slider .slide");
    var dots = $("#dots");
    if (!dots) return;
    if (!slides.length) { dots.innerHTML = ""; return; }
    dots.innerHTML = slides.map(function (_, i) { return '<i data-i="' + i + '"></i>'; }).join("");
    heroGo(0);
    heroAuto();
  }

  /* ---------- config ---------- */
  function applyConfig(cfg) {
    state.config = cfg;
    applyBranding();
    renderCurToggle();
    setCur(state.cur);
    renderConditions();
    renderHero();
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

  function acctCred() {
    return acct && acct.email ? { email: acct.email, pin: acct.pin } : { phone: acct ? acct.phone : "", pin: acct ? acct.pin : "" };
  }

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
    return walletCall("login", acctCred()).then(function (res) {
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
    if (warn) { warnEl.innerHTML = ic("warn") + " <span></span>"; warnEl.querySelector("span").textContent = warn; }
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
    var noEl = $("#acctNo");
    if (noEl) { noEl.hidden = !acctData.acctNo; noEl.textContent = acctData.acctNo ? "رقم الحساب: " + acctData.acctNo : ""; }
    var usd = acctData.balance;
    var main = fmtMain(usd);
    var alt = fmtAlt(usd);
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
    }).join("") : '<p class="modal-note">لا مشتريات بعد. المنتجات ذات التسليم الفوري تظهر أكوادها هنا.</p>';

    var tx = acctData.transactions || [];
    $("#txnList").innerHTML = tx.length ? tx.map(function (t) {
      var pos = t.amount >= 0;
      return '<div class="txn-row"><span class="txn-ic ' + (pos ? "in" : "out") + '">' + ic(pos ? "coin" : "bag") + '</span>'
        + '<div class="txn-mid"><b>' + esc(t.note) + "</b><small>" + (t.at || "").slice(0, 10) + "</small></div>"
        + '<span class="txn-amt ' + (pos ? "pos" : "neg") + '">' + (pos ? "+" : "−") + " $" + Math.abs(t.amount) + "</span></div>";
    }).join("") : '<p class="modal-note">لا معاملات بعد.</p>';
    var prof = $("#profileList");
    if (prof) {
      var pr = '<div class="mini-item"><b>' + esc(acctData.name) + "</b><small>الاسم</small></div>";
      if (acctData.email) pr += '<div class="mini-item"><b class="ltr">' + esc(acctData.email) + "</b><small>الإيميل</small></div>";
      if (acctData.phone) pr += '<div class="mini-item"><b class="ltr">' + esc(acctData.phone) + "</b><small>رقم الهاتف</small></div>";
      if (acctData.acctNo) pr += '<div class="mini-item"><b>' + esc(acctData.acctNo) + "</b><small>رقم الحساب</small></div>";
      prof.innerHTML = pr;
    }
    renderHomeWallet();
  }

  function openAcct(goto) {
    goto = goto || "wallet";
    var td = $("#topupDone"); if (td) td.hidden = true;
    document.querySelectorAll(".wallet-actions button").forEach(function (x) { x.classList.toggle("on", x.getAttribute("data-goto") === goto); });
    var pw = $("#panelWallet"); if (pw) pw.hidden = goto !== "wallet";
    var pp = $("#panelPurchases"); if (pp) pp.hidden = goto !== "purchases";
    var pt = $("#panelTxns"); if (pt) pt.hidden = goto !== "txns";
    var ppr = $("#panelProfile"); if (ppr) ppr.hidden = goto !== "profile";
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
    updateAuthUI();
    closeAcct();
  }

  /* ---------- Google sign-in (GIS) ---------- */
  var googleReady = false;
  function initGoogle() {
    var cid = state.config && state.config.integrations && state.config.integrations.googleClientId;
    var wrap = $("#googleWrap");
    if (!wrap) return;
    if (!cid) { wrap.hidden = true; return; }
    wrap.hidden = false;
    if (googleReady || !window.google || !google.accounts) return;
    googleReady = true;
    google.accounts.id.initialize({ client_id: cid, callback: onGoogleCred });
    google.accounts.id.renderButton($("#googleBtn"), { theme: "outline", size: "large", width: 280, text: "continue_with", locale: "ar" });
  }
  function onGoogleCred(resp) {
    var err = $("#authError");
    err.hidden = true;
    walletCall("google_auth", { idToken: resp.credential }).then(function (res) {
      if (res.ok) {
        acct = { email: res.email, pin: res.pin };
        localStorage.setItem("souq_acct", JSON.stringify(acct));
        acctData = res.account;
        updateAuthUI();
        closeAcct(); openAcct(); updateBuyBtn();
      } else {
        err.textContent = res.error === "disabled" ? "الدخول بقوقل غير مفعل بعد." : "تعذر الدخول بقوقل، حاول مجددا.";
        err.hidden = false;
      }
    }).catch(function () { err.textContent = "فشل الاتصال، حاول مجددا."; err.hidden = false; });
  }

  function setAuthMode(mode) {
    authMode = mode;
    $("#authTitle").textContent = mode === "login" ? "تسجيل الدخول" : "حساب جديد";
    $("#nameWrap").hidden = mode === "login";
    $("#rowLoginId").hidden = mode !== "login";
    $("#rowEmail").hidden = mode !== "signup";
    $("#rowPhone").hidden = mode !== "signup";
    $("#aPinLabel").textContent = mode === "login" ? "كلمة المرور / الرقم السري" : "كلمة المرور (4 أحرف فأكثر)";
    $("#authGo").textContent = mode === "login" ? "دخول" : "تسجيل";
    $("#authSwitch").textContent = mode === "login" ? "ليس لديك حساب؟ سجل الآن" : "لديك حساب؟ ادخل";
    var tl = $("#tabLogin"), ts = $("#tabSignup");
    if (tl) tl.classList.toggle("on", mode === "login");
    if (ts) ts.classList.toggle("on", mode === "signup");
    $("#authError").hidden = true;
  }

  function authGo() {
    var pin = $("#aPin").value.trim();
    var err = $("#authError");
    err.hidden = true;
    if (authMode === "signup") {
      var name = $("#aName").value.trim();
      var email = $("#aEmail").value.trim().toLowerCase();
      var phone = $("#aPhone").value.replace(/[^0-9]/g, "");
      walletCall("signup", { name: name, email: email, phone: phone, pin: pin }).then(function (res) {
        if (res.ok) {
          acct = { email: email, pin: pin };
          localStorage.setItem("souq_acct", JSON.stringify(acct));
          updateAuthUI();
          closeAcct(); openAcct();
        } else {
          err.textContent = res.error === "exists" ? "هذا الإيميل مسجل بالفعل، جرب الدخول." : (res.error === "exists_phone" ? "رقم الهاتف مسجل بحساب آخر." : "تأكد من الاسم والإيميل وكلمة المرور (4 أحرف فأكثر).");
          err.hidden = false;
        }
      }).catch(function () { err.textContent = "فشل الاتصال، حاول مجددا."; err.hidden = false; });
    } else {
      var login = $("#aLogin").value.trim();
      walletCall("login", { login: login, pin: pin }).then(function (res) {
        if (res.ok) {
          acct = login.indexOf("@") > -1 ? { email: login.toLowerCase(), pin: pin } : { phone: login.replace(/[^0-9]/g, ""), pin: pin };
          localStorage.setItem("souq_acct", JSON.stringify(acct));
          acctData = res.account;
          updateAuthUI();
          closeAcct(); openAcct(); updateBuyBtn();
        } else {
          err.textContent = "بيانات الدخول غير صحيحة.";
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
      var payload = Object.assign(acctCred(), { amount: amount, currency: $("#topupCur").value, txnNo: txn, method: ms[selMethod] ? ms[selMethod].name : "" });
      if (dataUri) payload.receipt = dataUri;
      return walletCall("topup_request", payload);
    }).then(function (res) {
      btn.disabled = false; btn.textContent = "رفع الطلب";
      if (res.ok) {
        msg.textContent = "تم تسجيل طلبك. يُضاف رصيدك بعد تأكيد التحويل.";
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
    $("#mFulfill").textContent = auto ? "تسليم فوري: يصلك الكود لحظيا في حسابك" : "تسليم يدوي: يتم تنفيذ طلبك عبر واتساب";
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
    walletCall("buy", Object.assign(acctCred(), { productId: p.id, variant: state.variant, ref: $("#mInput").value.trim() })).then(function (res) {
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
    if (btn) btn.innerHTML = theme === "light" ? ic("moon") : ic("sun");
  }

  document.addEventListener("DOMContentLoaded", function () {
    applyTheme(localStorage.getItem("theme") || "light");
    $("#themeBtn").addEventListener("click", function () {
      applyTheme(document.body.classList.contains("light") ? "dark" : "light");
    });
    $("#dots").addEventListener("click", function (e) {
      var d = e.target.closest("i"); if (!d) return;
      heroGo(parseInt(d.getAttribute("data-i"), 10) || 0);
      heroAuto();
    });
    $("#slider").addEventListener("click", function (e) {
      var a = e.target.closest(".hero-cta"); if (!a) return;
      e.preventDefault();
      var el = document.getElementById("bestSec");
      if (el && !el.hidden) el.scrollIntoView({ behavior: "smooth", block: "start" });
      else window.scrollTo({ top: 0, behavior: "smooth" });
    });

    fetch("config.json").then(function (r) { return r.json(); }).then(function (local) {
      applyConfig(local);
      initGoogle();
      fetch("/api/config?t=" + Date.now()).then(function (r) { return r.ok ? r.json() : null; }).then(function (remote) {
        if (remote && remote.products && JSON.stringify(remote) !== JSON.stringify(local)) { applyConfig(remote); initGoogle(); }
      }).catch(function () {});
    });

    document.querySelector(".cur-toggle").addEventListener("click", function (e) {
      var b = e.target.closest(".cur-btn");
      if (b) setCur(b.getAttribute("data-code"));
    });
    window.addEventListener("popstate", function () { hideLayers(); });
    var simRowEl = $("#mSimRow");
    if (simRowEl) simRowEl.addEventListener("click", function (e) {
      var c = e.target.closest(".sim-card");
      if (!c) return;
      var p = (state.config.products || []).find(function (x) { return x.id === c.getAttribute("data-pid"); });
      if (p) openModal(p);
    });
    if (state.cur !== "usd") setCur(state.cur);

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

    $("#menuBtn").addEventListener("click", function () { $("#drawer").hidden = false; $("#drawerOverlay").hidden = false; history.pushState({ souqLayer: "drawer" }, ""); });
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
    updateAuthUI();
    $("#tabLogin").addEventListener("click", function () { setAuthMode("login"); });
    $("#tabSignup").addEventListener("click", function () { setAuthMode("signup"); });
    var gsi = document.createElement("script");
    gsi.src = "https://accounts.google.com/gsi/client"; gsi.async = true; gsi.defer = true;
    gsi.onload = function () { initGoogle(); };
    document.head.appendChild(gsi);
    $("#drawerOverlay").addEventListener("click", closeAll);
    var dAcctBtn = $("#dAcctBtn"), dAcctSub = $("#dAcctSub");
    if (dAcctBtn) dAcctBtn.addEventListener("click", function () {
      var open = dAcctSub.hidden;
      dAcctSub.hidden = !open;
      dAcctBtn.setAttribute("aria-expanded", open ? "true" : "false");
      dAcctBtn.classList.toggle("open", open);
    });
    if (dAcctSub) dAcctSub.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      if (b.id === "dAuthBtn") {
        closeAll();
        if (acct) logout(); else openAcct();
        return;
      }
      var g = b.getAttribute("data-goto");
      if (g) { closeAll(); openAcct(g); }
    });
    var dGamesBtn = $("#dGamesBtn"), dGamesSub = $("#dGamesSub");
    if (dGamesBtn) dGamesBtn.addEventListener("click", function () {
      var open = dGamesSub.hidden;
      dGamesSub.hidden = !open;
      dGamesBtn.setAttribute("aria-expanded", open ? "true" : "false");
      dGamesBtn.classList.toggle("open", open);
    });
    if (dGamesSub) dGamesSub.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-cat]");
      if (!b) return;
      closeAll();
      goHome();
      var el = document.getElementById("cat-" + b.getAttribute("data-cat"));
      if (el) setTimeout(function () { el.scrollIntoView({ behavior: "smooth", block: "start" }); }, 60);
    });
    var mm = $("#modalMenu");
    if (mm) mm.addEventListener("click", function () {
      hideLayers();
      $("#drawer").hidden = false; $("#drawerOverlay").hidden = false;
      history.pushState({ souqLayer: "drawer" }, "");
    });
    var hrBtn = $("#headRegister");
    if (hrBtn) hrBtn.addEventListener("click", function () { setAuthMode("signup"); openAcct(); });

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
      var done = function () { toast("تم نسخ رقم الحساب"); };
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
      walletCall("transfer", Object.assign(acctCred(), { to: to, amount: amount })).then(function (res) {
        btn.disabled = false; btn.textContent = "إرسال التحويل";
        if (res.ok) {
          msg.textContent = "تم التحويل إلى " + (res.toName || to) + ".";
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
      $("#tpFileName").textContent = f.name;
      $("#tpFileName").hidden = false;
      $("#tpReceiptBox").classList.add("has-file");
      compressReceipt(f).then(function (d) { receiptData = d; $("#tpPreview").src = d; $("#tpPreview").hidden = false; })
        .catch(function () { $("#tpPreview").hidden = true; toast("تعذر قراءة الصورة"); });
    });
    $("#mBuy").addEventListener("click", buyNow);
    $("#codeClose").addEventListener("click", function () { $("#codeModal").hidden = true; document.body.style.overflow = ""; });
    $("#codeCopy").addEventListener("click", function () {
      var t = $("#codeValue").textContent;
      if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { toast("تم نسخ الكود"); });
    });
    setAuthMode("login");
    if (acct) refreshAccount();
    renderHomeWallet();

    /* deep links from the info pages: ?go=wallet|purchases|profile|login, #cat-<id> */
    var q = new URLSearchParams(location.search);
    var go = q.get("go");
    if (go) {
      if (go === "login") { setAuthMode("login"); openAcct(); }
      else openAcct(go);
    }
    if (location.hash && location.hash.indexOf("#cat-") === 0) {
      var catId = location.hash.slice(1), tries = 0;
      var catTimer = setInterval(function () {
        var t = document.getElementById(catId);
        if (t) { clearInterval(catTimer); t.scrollIntoView({ behavior: "smooth", block: "start" }); }
        else if (++tries > 20) clearInterval(catTimer);
      }, 250);
    }

    /* ---------- phase-1 home interactions ---------- */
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
    $("#bnCats").addEventListener("click", function () { bnActivate("bnCats"); closeAll(); $("#drawer").hidden = false; $("#drawerOverlay").hidden = false; history.pushState({ souqLayer: "drawer" }, ""); });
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
