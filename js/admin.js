(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var password = "";
  var config = null;

  function imgUrl(src) {
    return /^assets\/p-/.test(src) ? "/api/image?p=" + encodeURIComponent(src) : src;
  }

  /* shared image upload: compress client-side, store as repo asset */
  function uploadImg(file, pid, maxW, done) {
    var img = new Image();
    img.onload = function () {
      var sc = Math.min(1, maxW / Math.max(img.width, img.height));
      var cv = document.createElement("canvas");
      cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc);
      cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
      var dataUri = cv.toDataURL("image/jpeg", 0.74);
      status("جارٍ رفع الصورة...", "");
      fetch("/api/upload-image", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: password, productId: pid, image: dataUri })
      }).then(function (r) { return r.json(); }).then(function (res) {
        if (res.ok) { done(res.path); status("تم رفع الصورة — لا تنسَ حفظ التعديلات", "ok"); }
        else { status("فشل رفع الصورة", "bad"); }
      }).catch(function () { status("فشل رفع الصورة", "bad"); });
    };
    img.src = URL.createObjectURL(file);
  }
  function bustUrl(path) {
    var u = imgUrl(path);
    return u + (u.indexOf("?") !== -1 ? "&t=" : "?t=") + Date.now();
  }

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (m) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]; }); }
  function status(msg, cls) {
    var el = $("#saveStatus");
    el.textContent = msg || "";
    el.className = "admin-status" + (cls ? " " + cls : "");
  }

  var role = "owner", perms = { topups: true, stock: true, view: true, accounts: true };

  function applyRole() {
    var at = document.getElementById("secAgentTransfer");
    if (at) at.hidden = !(role === "agent" && perms.transfer);
    if (role === "owner") return;
    ["secSettings", "secCurrency", "secDesign", "secCats", "secProducts", "secAgents"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.hidden = true;
    });
    if (!perms.topups) { var t = document.getElementById("secTopups"); if (t) t.hidden = true; }
    if (!perms.stock) { var k = document.getElementById("secStock"); if (k) k.hidden = true; }
    var sb = document.getElementById("saveBtn");
    if (sb) sb.hidden = true;
  }

  function login() {
    password = $("#passInput").value;
    walletAdmin("admin_state").then(function (res) {
      if (res.ok) {
        role = res.role || "owner";
        perms = res.perms || perms;
        window._wallet = res;
        $("#loginView").hidden = true;
        $("#editorView").hidden = false;
        applyRole();
        if (role === "owner") loadConfig();
        else {
          status("دخلت كوكيل" + (res.agentName ? " (" + res.agentName + ")" : "") + " — صلاحياتك محددة من صاحب المتجر", "ok");
          renderStats(res.stats || {});
          renderTopups(res.topups || []);
          renderAccounts(res.accounts || []);
          renderSales(res.purchases || []);
          window._stock = res.stock || {};
          loadConfigForStock();
        }
      } else {
        $("#loginError").hidden = false;
        password = "";
      }
    }).catch(function () { $("#loginError").hidden = false; });
  }

  // Agents need the product list only for the stock form.
  function loadConfigForStock() {
    fetch("/api/config?t=" + Date.now()).then(function (r) { return r.ok ? r.json() : fetch("config.json").then(function (r2) { return r2.json(); }); }).then(function (cfg) {
      config = cfg;
      renderStockForm();
      var tc = $("#trCur");
      if (tc) tc.innerHTML = curOptsHtml("USD");
    }).catch(function () {});
  }

  function getMethods(cfg) {
    if (Array.isArray(cfg.paymentMethods) && cfg.paymentMethods.length) return cfg.paymentMethods;
    return [
      { id: "bankak", name: "بنكك", number: cfg.store.bankak || "", holder: "", enabled: !!cfg.store.bankak },
      { id: "fawry", name: "فوري", number: "", holder: "", enabled: false },
      { id: "kashi", name: "كاشي", number: "", holder: "", enabled: false },
      { id: "ocash", name: "أوكاش", number: "", holder: "", enabled: false },
      { id: "bravo", name: "برافو", number: "", holder: "", enabled: false }
    ];
  }

  function renderPayMethods() {
    $("#pmEditor").innerHTML = config.paymentMethods.map(function (m, i) {
      return '<div class="pm-row">'
        + '<label class="pm-on"><input type="checkbox" class="pm-enabled" data-i="' + i + '"' + (m.enabled ? " checked" : "") + "> فعّالة</label>"
        + '<input class="admin-input pm-name" data-i="' + i + '" value="' + esc(m.name || "") + '" placeholder="اسم الطريقة (بنكك)">'
        + '<input class="admin-input pm-number" data-i="' + i + '" value="' + esc(m.number || "") + '" placeholder="رقم الحساب / المحفظة" dir="ltr">'
        + '<input class="admin-input pm-holder" data-i="' + i + '" value="' + esc(m.holder || "") + '" placeholder="اسم صاحب الحساب">'
        + '<button class="mini-btn danger pm-del" data-i="' + i + '" type="button">✕</button>'
        + "</div>";
    }).join("");
  }

  function collectMethods() {
    var rows = document.querySelectorAll("#pmEditor .pm-row");
    var out = [];
    rows.forEach(function (r) {
      var name = r.querySelector(".pm-name").value.trim();
      var number = r.querySelector(".pm-number").value.trim();
      var holder = r.querySelector(".pm-holder").value.trim();
      var enabled = r.querySelector(".pm-enabled").checked;
      if (!name && !number) return;
      out.push({ id: name.toLowerCase().replace(/\s+/g, "-").slice(0, 24) || "m" + out.length, name: name, number: number, holder: holder, enabled: enabled && !!number });
    });
    return out;
  }

  function loadConfig() {
    fetch("/api/config?t=" + Date.now()).then(function (r) { return r.ok ? r.json() : fetch("config.json").then(function (r2) { return r2.json(); }); }).catch(function () {
      return fetch("config.json").then(function (r) { return r.json(); });
    }).then(function (cfg) {
      config = cfg;
      $("#edName").value = cfg.store.name || "";
      $("#edSlogan").value = cfg.store.slogan || "";
      $("#edWa").value = cfg.store.whatsapp || "";
      $("#edSupport").value = cfg.store.support || "";
      $("#edTopupWarn").value = cfg.store.topupWarning || "";
      $("#edTopupEta").value = cfg.store.topupEta || "";
      var conds = Array.isArray(cfg.store.conditions) ? cfg.store.conditions : [];
      $("#edCond1").value = conds[0] || "شحن آمن 100% — بياناتك في أمان تام";
      $("#edCond2").value = conds[1] || "تسليم فوري للمنتجات التلقائية، والطلبات اليدوية خلال 24 ساعة";
      $("#edCond3").value = conds[2] || "تأكد من بياناتك (الآيدي/الرقم) — لا استرجاع بعد تنفيذ الشحن";
      config.paymentMethods = getMethods(cfg);
      renderPayMethods();
      $("#edRate").value = cfg.currencies.rate || "";
      _curList = (cfg.currencies && Array.isArray(cfg.currencies.list)) ? cfg.currencies.list : [];
      renderCurList();
      if (!config.hero || !Array.isArray(config.hero.slides) || !config.hero.slides.length) config.hero = { slides: defaultHero() };
      renderHero();
      renderCats();
      renderProducts();
      renderStockForm();
      loadWallet();
      if (role === "owner") walletAdmin("admin_agents").then(function (res) { if (res.ok) { window._agents = res.agents; var box = document.querySelector("#agentsList"); if (box) box.innerHTML = agentsHtml(res.agents); } });
      status("تم تحميل المحتوى الحالي", "ok");
    });
  }

  /* ---------- extra currencies ---------- */
  var _curList = [];
  function renderCurList() {
    var box = $("#curList");
    if (!box) return;
    box.innerHTML = _curList.length ? _curList.map(function (c, i) {
      return '<div class="pm-row"><b style="flex:1" dir="ltr">' + esc(c.code) + '</b><small style="flex:2;color:var(--muted)">' + esc(c.name) + ' · 1$ = ' + esc(c.rate) + '</small>'
        + '<button class="mini-btn danger cur-del" data-i="' + i + '" type="button">حذف</button></div>';
    }).join("") : '<p class="admin-hint">لا عملات إضافية — الدولار والجنيه متاحان دائما.</p>';
  }
  function curOptsHtml(sel) {
    var opts = [['USD', '$ دولار'], ['SDG', 'ج.س جنيه']];
    var list = (config && config.currencies && Array.isArray(config.currencies.list)) ? config.currencies.list : [];
    list.forEach(function (c) { opts.push([c.code, c.code + ' ' + c.name]); });
    return opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === sel ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join("");
  }

  /* ---------- agents list (owner) ---------- */
  function agentsHtml(list) {
    return (list && list.length) ? list.map(function (g) {
      var ps = [];
      if (g.perms && g.perms.topups) ps.push("طلبات الشحن");
      if (g.perms && g.perms.stock) ps.push("المخزون");
      if (g.perms && g.perms.transfer) ps.push("تحويل رصيد");
      return '<div class="pm-row"><b style="flex:1">' + esc(g.name) + (g.public !== false ? ' <small style="color:var(--green)">• يظهر بوكلاءنا</small>' : ' <small style="color:var(--muted)">• مخفي من الموقع</small>') + '</b><small style="flex:2;color:var(--muted)">' + (g.phone ? esc(g.phone) + ' · ' : '') + (ps.join(" + ") || "بدون صلاحيات") + '</small>'
        + '<button class="mini-btn ag-edit" data-id="' + esc(g.id) + '" type="button">تعديل</button>'
        + '<button class="mini-btn danger ag-del" data-id="' + esc(g.id) + '" type="button">حذف</button></div>';
    }).join("") : '<p class="admin-hint">لا وكلاء بعد.</p>';
  }

  /* ---------- hero slides editor ---------- */
  function defaultHero() {
    return [
      { title: "شحن ألعاب فوري", sub: "ببجي، فري فاير وأكثر — رصيدك يصلك لحظيا", cta: "تسوق الآن", image: "assets/hero-1.jpg" },
      { title: "بطاقات هدايا رسمية", sub: "آيتونز، جوجل بلاي، بلايستيشن وأكثر", cta: "اكتشف البطاقات", image: "assets/hero-2.jpg" },
      { title: "اشتراكاتك المفضلة", sub: "نتفليكس، شاهد، يوتيوب بريميوم وأكثر", cta: "تصفح الاشتراكات", image: "assets/hero-3.jpg" }
    ];
  }
  function renderHero() {
    var html = config.hero.slides.map(function (s, i) {
      return '<div class="hero-ed" data-i="' + i + '">'
        + '<label class="admin-label">الشريحة ' + (i + 1) + '</label>'
        + '<input class="admin-input h-title" data-i="' + i + '" value="' + esc(s.title || "") + '" placeholder="العنوان الرئيسي">'
        + '<input class="admin-input h-sub" data-i="' + i + '" value="' + esc(s.sub || "") + '" placeholder="وصف قصير (اختياري)">'
        + '<input class="admin-input h-cta" data-i="' + i + '" value="' + esc(s.cta || "") + '" placeholder="نص الزر (مثال: تسوق الآن)">'
        + '<div class="prod-row">'
        + '<div style="flex:2"><input class="admin-input h-image" data-i="' + i + '" value="' + esc(s.image || "") + '" placeholder="رابط الصورة أو ارفع صورة" dir="ltr"></div>'
        + '<div style="flex:1"><button class="mini-btn h-upimg" data-i="' + i + '" type="button">رفع صورة</button><input type="file" class="h-imgfile" data-i="' + i + '" accept="image/*" hidden></div>'
        + "</div>"
        + (s.image ? '<img class="p-imgprev h-imgprev" data-i="' + i + '" src="' + esc(imgUrl(s.image)) + '" alt="">' : "")
        + "</div>";
    }).join("");
    $("#heroEditor").innerHTML = html;
  }

  function renderCats() {
    var html = "";
    config.categories.forEach(function (c, i) {
      html += '<div class="cat-row">'
        + '<input class="admin-input cat-name" data-i="' + i + '" value="' + esc(c.name) + '">'
        + '<input class="admin-input cat-image" data-i="' + i + '" value="' + esc(c.image || "") + '" placeholder="صورة الغلاف (اختياري)" dir="ltr" style="flex:1.3">'
        + '<button class="mini-btn cat-upimg" data-i="' + i + '" type="button">رفع صورة</button>'
        + '<input type="file" class="cat-imgfile" data-i="' + i + '" accept="image/*" hidden>'
        + '<span class="cat-id">' + esc(c.id) + "</span>"
        + '<button class="mini-btn danger cat-del" data-i="' + i + '">حذف</button>'
        + "</div>"
        + (c.image ? '<img class="p-imgprev cat-imgprev" data-i="' + i + '" src="' + esc(imgUrl(c.image)) + '" alt="">' : "");
    });
    $("#catsEditor").innerHTML = html;
  }

  function variantsText(p) {
    return (p.variants || []).map(function (v) { return v.name + " | " + v.price + (typeof v.sale === "number" && v.sale > 0 ? " | " + v.sale : ""); }).join("\n");
  }

  function renderProducts() {
    var html = "";
    config.products.forEach(function (p, i) {
      var catOpts = config.categories.map(function (c) {
        return '<option value="' + esc(c.id) + '"' + (c.id === p.category ? " selected" : "") + ">" + esc(c.name) + "</option>";
      }).join("");
      html += '<details class="prod-editor" data-i="' + i + '">'
        + "<summary>" + esc(p.name) + ' <span class="prod-state' + (p.available === false ? " off" : "") + '">' + (p.available === false ? "غير متاح" : "متاح") + "</span></summary>"
        + '<label class="admin-label">اسم المنتج</label><input class="admin-input p-name" value="' + esc(p.name) + '">'
        + '<label class="admin-label">القسم</label><select class="admin-input p-cat">' + catOpts + "</select>"
        + '<label class="admin-label">طريقة التسليم</label><select class="admin-input p-delivery">'
        + '<option value="manual"' + (p.delivery === "auto" ? "" : " selected") + '>يدوي — الطلب عبر واتساب</option>'
        + '<option value="auto"' + (p.delivery === "auto" ? " selected" : "") + '>تلقائي — كود فوري من المخزون</option></select>'
        + '<label class="admin-label">صورة المنتج (اختياري — إن تركتها فارغة تظهر صورة القسم)</label>'
        + '<div class="prod-row">'
        + '<div style="flex:2"><input class="admin-input p-image" value="' + esc(p.image || "") + '" placeholder="رابط صورة أو ارفع صورة"></div>'
        + '<div style="flex:1"><button class="mini-btn p-upimg" type="button">رفع صورة</button><input type="file" class="p-imgfile" accept="image/*" hidden></div>'
        + "</div>"
        + (p.image ? '<img class="p-imgprev" src="' + esc(imgUrl(p.image)) + '" alt="">' : "")
        + '<label class="admin-label">ملاحظة تظهر للعميل (اختياري)</label><input class="admin-input p-note" value="' + esc(p.note || "") + '">'
        + '<label class="admin-label">حقل إدخال يطلبه من العميل (مثل: اكتب الايدي هنا) — اتركه فارغا لإخفائه</label><input class="admin-input p-inputlabel" value="' + esc(p.inputLabel || "") + '">'
        + '<label class="admin-label">الباقات (الفئات) والأسعار بالدولار</label>'
        + '<div class="var-head"><span>اسم الفئة (مثال: 110 جوهرة)</span><span>السعر $</span><span>المخفض $</span></div>'
        + '<div class="p-variants">' + (p.variants || []).map(function (v) {
            return '<div class="var-row">'
              + '<input class="admin-input v-name" value="' + esc(v.name || "") + '" placeholder="اسم الفئة">'
              + '<input class="admin-input v-price" inputmode="decimal" dir="ltr" value="' + esc(String(v.price != null ? v.price : "")) + '" placeholder="0.99">'
              + '<input class="admin-input v-sale" inputmode="decimal" dir="ltr" value="' + (typeof v.sale === "number" && v.sale > 0 ? esc(String(v.sale)) : "") + '" placeholder="بدون خصم">'
              + '<button class="mini-btn danger var-del" type="button">✕</button>'
              + "</div>";
          }).join("") + "</div>"
        + '<button class="mini-btn var-add" type="button">+ إضافة فئة</button>'
        + '<label class="check-row"><input type="checkbox" class="p-available"' + (p.available === false ? "" : " checked") + "> متاح للطلب</label>"
        + '<div class="prod-actions">'
        + '<button class="mini-btn p-up">↑ أعلى</button>'
        + '<button class="mini-btn p-down">↓ أسفل</button>'
        + '<button class="mini-btn danger p-del">حذف المنتج</button>'
        + "</div>"
        + "</details>";
    });
    $("#productsEditor").innerHTML = html;
  }

  function collectConfig() {
    var cfg = JSON.parse(JSON.stringify(config));
    cfg.store.name = $("#edName").value.trim();
    cfg.store.slogan = $("#edSlogan").value.trim();
    cfg.store.whatsapp = $("#edWa").value.replace(/[^0-9]/g, "");
    cfg.store.support = $("#edSupport").value.replace(/[^0-9]/g, "");
    cfg.store.topupWarning = $("#edTopupWarn").value.trim().slice(0, 200);
    cfg.store.topupEta = $("#edTopupEta").value.trim().slice(0, 60);
    cfg.store.conditions = [$("#edCond1").value.trim(), $("#edCond2").value.trim(), $("#edCond3").value.trim()].filter(function (x) { return x; }).slice(0, 3);
    cfg.paymentMethods = collectMethods();
    var firstOn = cfg.paymentMethods.filter(function (m) { return m.enabled; })[0];
    cfg.store.bankak = firstOn ? firstOn.number : "";
    cfg.currencies.rate = parseFloat($("#edRate").value) || 0;
    cfg.currencies.list = _curList;
    document.querySelectorAll(".cat-name").forEach(function (el) {
      var i = parseInt(el.getAttribute("data-i"), 10);
      cfg.categories[i].name = el.value.trim();
    });
    document.querySelectorAll(".cat-image").forEach(function (el) {
      var i = parseInt(el.getAttribute("data-i"), 10);
      var v = el.value.trim();
      if (v) cfg.categories[i].image = v; else delete cfg.categories[i].image;
    });
    cfg.hero = { slides: [] };
    document.querySelectorAll(".hero-ed").forEach(function (ed) {
      var slide = {
        title: ed.querySelector(".h-title").value.trim(),
        sub: ed.querySelector(".h-sub").value.trim(),
        cta: ed.querySelector(".h-cta").value.trim(),
        image: ed.querySelector(".h-image").value.trim()
      };
      if (slide.title || slide.image) cfg.hero.slides.push(slide);
    });
    if (!cfg.hero.slides.length) cfg.hero = { slides: defaultHero() };
    document.querySelectorAll(".prod-editor").forEach(function (el) {
      var i = parseInt(el.getAttribute("data-i"), 10);
      var p = cfg.products[i];
      p.name = el.querySelector(".p-name").value.trim();
      p.category = el.querySelector(".p-cat").value;
      p.image = el.querySelector(".p-image").value.trim();
      delete p.icon;
      delete p.tile;
      p.note = el.querySelector(".p-note").value.trim();
      p.inputLabel = el.querySelector(".p-inputlabel").value.trim();
      p.delivery = el.querySelector(".p-delivery").value === "auto" ? "auto" : "manual";
      p.available = el.querySelector(".p-available").checked;
      p.variants = [];
      el.querySelectorAll(".p-variants .var-row").forEach(function (row) {
        var name = row.querySelector(".v-name").value.trim();
        var price = parseFloat(row.querySelector(".v-price").value);
        if (!name || !isFinite(price)) return;
        var out = { name: name, price: price };
        var sale = parseFloat(row.querySelector(".v-sale").value);
        if (isFinite(sale) && sale > 0 && sale < price) out.sale = sale;
        p.variants.push(out);
      });
    });
    return cfg;
  }

  function save() {
    status("جارٍ الحفظ...", "");
    var cfg = collectConfig();
    fetch("/api/save-config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: password, config: cfg })
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); }).then(function (res) {
      if (res.ok && res.j.ok) {
        config = cfg;
        status("تم الحفظ — تظهر التعديلات في الموقع خلال دقيقة تقريبا", "ok");
      } else {
        status("فشل الحفظ، حاول مرة أخرى", "bad");
      }
    }).catch(function () { status("فشل الاتصال، حاول مرة أخرى", "bad"); });
  }

  function walletAdmin(action, extra) {
    var payload = Object.assign({ action: action, password: password }, extra || {});
    return fetch("/api/wallet", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json(); });
  }

  function loadWallet() {
    walletAdmin("admin_state").then(function (res) {
      if (!res.ok) return;
      window._wallet = res;
      renderStats(res.stats || {});
      renderTopups(res.topups || []);
      renderAccounts(res.accounts || []);
      renderSales(res.purchases || []);
      window._stock = res.stock || {};
      updateStockCount();
    });
  }

  function renderStats(s) {
    var items = [
      ["إجمالي المبيعات", "$" + (s.salesUsd || 0), s.salesCount || 0, "عملية"],
      ["الشحن المؤكد", "$" + (s.topupsConfirmedUsd || 0), s.topupsConfirmedCount || 0, "شحنة"],
      ["أرصدة الزبائن", "$" + (s.totalBalance || 0), s.accounts || 0, "حساب"],
      ["أكواد بالمخزون", s.stockCodes || 0, s.pendingTopups || 0, "شحن معلق"]
    ];
    $("#statsGrid").innerHTML = items.map(function (it) {
      return '<div class="stat-card"><small>' + it[0] + "</small><b>" + it[1] + "</b><span>" + it[2] + " " + it[3] + "</span></div>";
    }).join("");
  }

  function showAccountDetail(phone) {
    var w = window._wallet || {};
    var a = (w.accounts || []).find(function (x) {
      return x.phone === phone || ("acct:" + x.acctNo) === phone;
    });
    if (!a) return;
    var idKey = a.phone ? { phone: a.phone } : { acct: a.acctNo };
    var rowKey = a.phone || ("acct:" + a.acctNo);
    var contact = a.phone || a.email || "";
    var tops = (w.topups || []).filter(function (t) { return t.phone === contact; });
    var buys = (w.purchases || []).filter(function (p) { return p.phone === contact; });
    var html = '<div class="ad-head"><b>' + escHtml(a.name) + "</b> <small>" + escHtml(a.phone || a.email || "") + (a.acctNo ? " · حساب " + escHtml(a.acctNo) : "") + "</small>"
      + '<span class="t-usd">$' + escHtml(a.balance) + "</span>"
      + '<button class="mini-btn' + (a.canTransfer ? " danger" : "") + '" id="adTransfer">' + (a.canTransfer ? "إيقاف صلاحية التحويل" : "منح صلاحية التحويل") + "</button>"
      + '<button class="mini-btn ghost" id="adClose">إغلاق</button></div>';
    html += '<div class="ad-adjust">'
      + '<input class="admin-input" id="adAmount" inputmode="decimal" dir="ltr" placeholder="المبلغ" style="max-width:110px">'
      + '<select class="admin-input" id="adCur" style="max-width:120px">' + curOptsHtml('USD') + '</select>'
      + '<input class="admin-input" id="adNote" placeholder="السبب (يظهر في سجل الزبون)">'
      + '<button class="mini-btn" id="adAdd">إضافة رصيد</button>'
      + '<button class="mini-btn danger" id="adDeduct">سحب رصيد</button>'
      + '<small class="admin-hint" id="adAdjMsg"></small>'
      + "</div>"
      + '<div class="ad-adjust">'
      + '<input class="admin-input" id="adNewPin" inputmode="numeric" dir="ltr" placeholder="رقم سري جديد (4-8 أرقام)">'
      + '<button class="mini-btn" id="adPinReset">إعادة تعيين الرقم السري</button>'
      + '<small class="admin-hint" id="adPinMsg"></small>'
      + "</div>";
    html += '<h3 class="ad-h">المعاملات</h3>';
    html += (a.transactions && a.transactions.length) ? a.transactions.map(function (t) {
      return '<div class="topup-row-item done"><div><small>' + escHtml(t.note || t.type) + "</small><br><small>" + escHtml((t.at || "").slice(0, 16).replace("T", " ")) + "</small></div><span class=\"t-usd\">" + (t.amount > 0 ? "+" : "") + escHtml(t.amount) + "$</span></div>";
    }).join("") : '<p class="admin-hint">لا معاملات.</p>';
    html += '<h3 class="ad-h">طلبات الشحن</h3>';
    html += tops.length ? tops.map(function (t) {
      return '<div class="topup-row-item done"><div><small>' + escHtml(t.id) + " · " + escHtml(t.amount + " " + t.currency) + "</small></div><small>" + (t.status === "confirmed" ? "مؤكد ✓" : t.status === "rejected" ? "مرفوض" : "معلق") + "</small></div>";
    }).join("") : '<p class="admin-hint">لا طلبات شحن.</p>';
    html += '<h3 class="ad-h">المشتريات</h3>';
    html += buys.length ? buys.map(function (p) {
      return '<div class="topup-row-item done"><div><small>' + escHtml(p.product) + " — " + escHtml(p.variant) + "</small><br><small>" + escHtml((p.at || "").slice(0, 10)) + "</small></div><span class=\"t-usd\">$" + escHtml(p.price) + "</span></div>";
    }).join("") : '<p class="admin-hint">لا مشتريات.</p>';
    var box = $("#accountDetail");
    box.innerHTML = html;
    box.hidden = false;
    box.scrollIntoView({ block: "start", behavior: "smooth" });
    $("#adClose").addEventListener("click", function () { box.hidden = true; });
    $("#adTransfer").addEventListener("click", function () {
      walletAdmin("admin_transfer_toggle", Object.assign({ allow: !a.canTransfer }, idKey)).then(function (res) {
        if (!res.ok) return;
        walletAdmin("admin_state").then(function (st) {
          if (!st.ok) return;
          window._wallet = st;
          renderAccounts(st.accounts || []);
          showAccountDetail(rowKey);
        });
      });
    });
    function adAdjust(sign) {
      var amt = Math.round(parseFloat($("#adAmount").value) * 100) / 100;
      var cur = $("#adCur").value;
      var note = $("#adNote").value.trim();
      var msg = $("#adAdjMsg");
      if (!(amt > 0)) { msg.textContent = "أدخل مبلغا صحيحا."; return; }
      msg.textContent = "جارٍ التنفيذ...";
      walletAdmin("admin_adjust", Object.assign({ amount: sign * amt, currency: cur, note: note }, idKey)).then(function (res) {
        if (!res.ok) { msg.textContent = res.error === "balance" ? "الرصيد لا يكفي لهذا السحب." : res.error === "account" ? "الحساب غير موجود." : "تعذر التنفيذ، حاول مجددا."; return; }
        walletAdmin("admin_state").then(function (st) {
          if (!st.ok) return;
          window._wallet = st;
          renderAccounts(st.accounts || []);
          showAccountDetail(rowKey);
        });
      });
    }
    $("#adAdd").addEventListener("click", function () { adAdjust(1); });
    $("#adDeduct").addEventListener("click", function () { if (confirm("تأكيد سحب الرصيد من هذا الزبون؟")) adAdjust(-1); });
    $("#adPinReset").addEventListener("click", function () {
      var pin = $("#adNewPin").value.trim();
      var msg = $("#adPinMsg");
      if (!/^[0-9]{4,8}$/.test(pin)) { msg.textContent = "أدخل رقما سريا من 4 إلى 8 أرقام."; return; }
      if (!confirm("تعيين رقم سري جديد لهذا الزبون؟ تأكد من هويته أولا.")) return;
      msg.textContent = "جارٍ التنفيذ...";
      walletAdmin("admin_reset_pin", Object.assign({ pin: pin }, idKey)).then(function (res) {
        if (res.ok) { msg.textContent = "تم التعيين. أرسل الرقم الجديد للزبون."; $("#adNewPin").value = ""; }
        else msg.textContent = res.error === "perm" ? "هذه الصلاحية للمالك فقط." : "تعذر التنفيذ، حاول مجددا.";
      });
    });
  }

  function escHtml(s) { return String(s == null ? "" : s).replace(/[&<>]/g, function (m) { return m === "&" ? "&amp;" : m === "<" ? "&lt;" : "&gt;"; }); }

  function renderTopups(topups) {
    var pend = topups.filter(function (t) { return t.status === "pending"; });
    var done = topups.filter(function (t) { return t.status !== "pending"; }).slice(0, 8);
    var html = "";
    if (!pend.length) html += '<p class="admin-hint">لا طلبات معلقة حاليا.</p>';
    pend.forEach(function (t) {
      html += '<div class="topup-row-item">'
        + "<div><b>" + escHtml(t.amount + " " + t.currency) + "</b> <span class=\"t-usd\">≈ $" + escHtml(t.usd) + "</span><br>"
        + '<small>' + escHtml(t.phone) + " · " + escHtml((t.at || "").slice(0, 16).replace("T", " ")) + "</small>"
        + (t.method ? '<br><small>الطريقة: <b>' + escHtml(t.method) + "</b></small>" : "")
        + (t.senderName ? '<br><small>المرسل: <b>' + escHtml(t.senderName) + "</b></small>" : "")
        + (t.txnNo ? '<br><small>رقم العملية: <b dir="ltr">' + escHtml(t.txnNo) + "</b></small>" : "")
        + (t.hasReceipt ? '<br><button class="mini-btn ghost t-receipt" data-id="' + escHtml(t.id) + '">🧾 عرض الإشعار</button>' : "")
        + "</div>"
        + '<div class="t-actions">'
        + '<button class="mini-btn t-confirm" data-id="' + escHtml(t.id) + '">تأكيد ✓</button>'
        + '<button class="mini-btn danger t-reject" data-id="' + escHtml(t.id) + '">رفض</button>'
        + "</div></div>";
    });
    done.forEach(function (t) {
      html += '<div class="topup-row-item done"><div><small>' + escHtml(t.id) + " · " + escHtml(t.amount + " " + t.currency) + " · " + (t.status === "confirmed" ? "مؤكد ✓" : "مرفوض") + "</small></div></div>";
    });
    $("#topupsList").innerHTML = html;
  }

  function applyAcctFilter() {
    var el = $("#acctSearch");
    var q = el ? el.value.trim() : "";
    document.querySelectorAll("#accountsList .acct-row").forEach(function (r) {
      r.style.display = (!q || r.textContent.indexOf(q) !== -1) ? "" : "none";
    });
  }

  function renderAccounts(accounts) {
    if (!accounts.length) { $("#accountsList").innerHTML = '<p class="admin-hint">لا حسابات بعد.</p>'; return; }
    $("#accountsList").innerHTML = accounts.map(function (a) {
      return '<div class="topup-row-item acct-row" data-phone="' + escHtml(a.phone || ("acct:" + a.acctNo)) + '"><div><b>' + escHtml(a.name) + "</b> <small>" + escHtml(a.phone || a.email || "") + (a.acctNo ? " · حساب " + escHtml(a.acctNo) : "") + (a.canTransfer ? ' · وكيل تحويل' : "") + "</small></div><span class=\"t-usd\">$" + escHtml(a.balance) + "</span></div>";
    }).join("");
    applyAcctFilter();
  }

  function renderSales(sales) {
    if (!sales.length) { $("#salesList").innerHTML = '<p class="admin-hint">لا مبيعات بعد.</p>'; return; }
    $("#salesList").innerHTML = sales.slice(0, 12).map(function (s) {
      return '<div class="topup-row-item done"><div><b>' + escHtml(s.product) + " — " + escHtml(s.variant) + "</b><br><small>" + escHtml(s.phone) + " · " + escHtml((s.at || "").slice(0, 10)) + "</small></div><span class=\"t-usd\">$" + escHtml(s.price) + "</span></div>";
    }).join("");
  }

  function renderStockForm() {
    var sel = $("#stockProduct");
    var autos = config.products.filter(function (p) { return p.delivery === "auto"; });
    if (!autos.length) {
      sel.innerHTML = "";
      $("#stockVariant").innerHTML = "";
      $("#stockCount").textContent = "لا توجد منتجات بتسليم تلقائي بعد — حدد \"تلقائي\" في طريقة التسليم للمنتج أعلاه واحفظ.";
      return;
    }
    sel.innerHTML = autos.map(function (p) {
      return '<option value="' + escHtml(p.id) + '">' + escHtml(p.name) + "</option>";
    }).join("");
    renderStockVariants();
  }
  function renderStockVariants() {
    var p = config.products.find(function (x) { return x.id === $("#stockProduct").value; });
    var vs = p ? (p.variants || []) : [];
    $("#stockVariant").innerHTML = vs.map(function (v) {
      return '<option value="' + escHtml(v.name) + '">' + escHtml(v.name) + "</option>";
    }).join("");
    updateStockCount();
  }
  function updateStockCount() {
    var s = window._stock || {};
    var pid = $("#stockProduct").value, vn = $("#stockVariant").value;
    var n = s[pid] && s[pid][vn] ? s[pid][vn] : 0;
    $("#stockCount").textContent = "المخزون الحالي لهذه الباقة: " + n + " كود";
  }

  function stockAdd() {
    var codes = $("#stockCodes").value.split("\n").map(function (s) { return s.trim(); }).filter(Boolean);
    if (!codes.length) { $("#stockMsg").textContent = "أدخل كودا واحدا على الأقل."; return; }
    walletAdmin("admin_stock_add", { productId: $("#stockProduct").value, variant: $("#stockVariant").value, codes: codes.join("\n") }).then(function (res) {
      if (res.ok) {
        $("#stockMsg").textContent = "تمت الإضافة ✓ المخزون الآن: " + res.count;
        $("#stockCodes").value = "";
        loadWallet();
      } else {
        $("#stockMsg").textContent = "فشلت الإضافة، حاول مجددا.";
      }
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    $("#loginBtn").addEventListener("click", login);
    $("#passInput").addEventListener("keydown", function (e) { if (e.key === "Enter") login(); });
    $("#logoutBtn").addEventListener("click", function () { location.reload(); });
    $("#saveBtn").addEventListener("click", save);

    $("#addCatBtn").addEventListener("click", function () {
      config = collectConfig();
      var n = config.categories.length + 1;
      config.categories.push({ id: "cat" + n + "-" + Date.now().toString(36), name: "قسم جديد" });
      renderCats();
    });
    $("#catsEditor").addEventListener("click", function (e) {
      var b = e.target.closest(".cat-del");
      if (!b) return;
      config = collectConfig();
      config.categories.splice(parseInt(b.getAttribute("data-i"), 10), 1);
      renderCats(); renderProducts();
    });
    $("#addProdBtn").addEventListener("click", function () {
      config = collectConfig();
      config.products.push({
        id: "p" + Date.now().toString(36),
        name: "منتج جديد",
        category: config.categories.length ? config.categories[0].id : "",
        available: true, note: "",
        variants: [{ name: "باقة 1", price: 1 }]
      });
      renderProducts();
      var all = document.querySelectorAll(".prod-editor");
      if (all.length) { all[all.length - 1].open = true; all[all.length - 1].scrollIntoView({ block: "center" }); }
    });
    $("#productsEditor").addEventListener("click", function (e) {
      var d = e.target.closest(".prod-editor");
      if (!d) return;
      var i = parseInt(d.getAttribute("data-i"), 10);
      if (e.target.closest(".p-del")) {
        if (confirm("حذف هذا المنتج نهائيا؟")) { config = collectConfig(); config.products.splice(i, 1); renderProducts(); }
      } else if (e.target.closest(".p-up")) {
        if (i > 0) { config = collectConfig(); var t = config.products[i - 1]; config.products[i - 1] = config.products[i]; config.products[i] = t; renderProducts(); }
      } else if (e.target.closest(".var-add")) {
        var box = d.querySelector(".p-variants");
        var row = document.createElement("div");
        row.className = "var-row";
        row.innerHTML = '<input class="admin-input v-name" placeholder="اسم الفئة"><input class="admin-input v-price" inputmode="decimal" dir="ltr" placeholder="0.99"><input class="admin-input v-sale" inputmode="decimal" dir="ltr" placeholder="بدون خصم"><button class="mini-btn danger var-del" type="button">✕</button>';
        box.appendChild(row);
        row.querySelector(".v-name").focus();
      } else if (e.target.closest(".var-del")) {
        var vr = e.target.closest(".var-row");
        if (vr && d.querySelectorAll(".var-row").length > 1) vr.remove();
        else if (vr) { vr.querySelector(".v-name").value = ""; vr.querySelector(".v-price").value = ""; vr.querySelector(".v-sale").value = ""; }
      } else if (e.target.closest(".p-down")) {
        if (i < config.products.length - 1) { config = collectConfig(); var t2 = config.products[i + 1]; config.products[i + 1] = config.products[i]; config.products[i] = t2; renderProducts(); }
      }
    });
    $("#pmAdd").addEventListener("click", function () {
      config.paymentMethods = collectMethods();
      config.paymentMethods.push({ id: "m" + Date.now().toString(36), name: "", number: "", holder: "", enabled: false });
      renderPayMethods();
    });
    $("#pmEditor").addEventListener("click", function (e) {
      var b = e.target.closest(".pm-del");
      if (!b) return;
      config.paymentMethods = collectMethods();
      config.paymentMethods.splice(parseInt(b.getAttribute("data-i"), 10), 1);
      renderPayMethods();
    });
    // product image upload (owner): compress client-side, store as repo asset
    $("#productsEditor").addEventListener("click", function (e) {
      var b = e.target.closest(".p-upimg");
      if (!b) return;
      var d = b.closest(".prod-editor");
      d.querySelector(".p-imgfile").click();
    });
    $("#productsEditor").addEventListener("change", function (e) {
      var f = e.target.closest(".p-imgfile");
      if (!f || !f.files || !f.files[0]) return;
      var d = f.closest(".prod-editor");
      var i = parseInt(d.getAttribute("data-i"), 10);
      var pid = (config.products[i] && config.products[i].id) || ("p" + i);
      uploadImg(f.files[0], pid, 800, function (path) {
        d.querySelector(".p-image").value = path;
        var prev = d.querySelector(".p-imgprev");
        if (!prev) { prev = document.createElement("img"); prev.className = "p-imgprev"; d.querySelector(".p-image").parentNode.parentNode.after(prev); }
        prev.src = bustUrl(path);
      });
      f.value = "";
    });

    // hero slide image upload (owner)
    $("#heroEditor").addEventListener("click", function (e) {
      var b = e.target.closest(".h-upimg");
      if (!b) return;
      var inp = document.querySelector('.h-imgfile[data-i="' + b.getAttribute("data-i") + '"]');
      if (inp) inp.click();
    });
    $("#heroEditor").addEventListener("change", function (e) {
      var f = e.target.closest(".h-imgfile");
      if (!f || !f.files || !f.files[0]) return;
      var i = f.getAttribute("data-i");
      uploadImg(f.files[0], "hero" + (parseInt(i, 10) + 1), 1100, function (path) {
        var inp = document.querySelector('.h-image[data-i="' + i + '"]');
        if (inp) inp.value = path;
        var ed = f.closest(".hero-ed");
        var prev = ed.querySelector(".h-imgprev");
        if (!prev) { prev = document.createElement("img"); prev.className = "p-imgprev h-imgprev"; ed.appendChild(prev); }
        prev.src = bustUrl(path);
      });
      f.value = "";
    });

    // category cover upload (owner)
    $("#catsEditor").addEventListener("click", function (e) {
      var b = e.target.closest(".cat-upimg");
      if (!b) return;
      var inp = document.querySelector('.cat-imgfile[data-i="' + b.getAttribute("data-i") + '"]');
      if (inp) inp.click();
    });
    $("#catsEditor").addEventListener("change", function (e) {
      var f = e.target.closest(".cat-imgfile");
      if (!f || !f.files || !f.files[0]) return;
      var i = parseInt(f.getAttribute("data-i"), 10);
      var cid = (config.categories[i] && config.categories[i].id) || ("cat" + i);
      uploadImg(f.files[0], "cat-" + cid, 800, function (path) {
        var inp = document.querySelector('.cat-image[data-i="' + i + '"]');
        if (inp) inp.value = path;
        var prev = document.querySelector('.cat-imgprev[data-i="' + i + '"]');
        if (!prev) { prev = document.createElement("img"); prev.className = "p-imgprev cat-imgprev"; prev.setAttribute("data-i", i); f.closest(".cat-row").after(prev); }
        prev.src = bustUrl(path);
      });
      f.value = "";
    });

    // agents manager (owner)
    function renderAgents(list) {
      window._agents = list;
      $("#agentsList").innerHTML = agentsHtml(list);
    }
    function resetAgentForm() {
      window._editAgentId = "";
      $("#agName").value = ""; $("#agPass").value = ""; $("#agPhone").value = "";
      $("#agPass").placeholder = "كلمة مرور (4+ أحرف)";
      $("#agAdd").textContent = "+ إضافة وكيل";
      $("#agCancelEdit").hidden = true;
    }
    function loadAgents() {
      walletAdmin("admin_agents").then(function (res) { if (res.ok) renderAgents(res.agents); });
    }
    $("#agCancelEdit").addEventListener("click", function () { resetAgentForm(); $("#agMsg").textContent = ""; });
    $("#agentsList").addEventListener("click", function (e) {
      var ed = e.target.closest(".ag-edit");
      if (!ed) return;
      var g = (window._agents || []).find(function (x) { return x.id === ed.getAttribute("data-id"); });
      if (!g) return;
      window._editAgentId = g.id;
      $("#agName").value = g.name;
      $("#agPass").value = ""; $("#agPass").placeholder = "اتركه فارغا للإبقاء على القديمة";
      var phone = g.phone || "";
      if (!phone && window._wallet && window._wallet.accounts) {
        var m = window._wallet.accounts.find(function (a) { return a.name === g.name && a.phone; });
        if (m) phone = m.phone;
      }
      $("#agPhone").value = phone;
      $("#agTopups").checked = !!(g.perms && g.perms.topups);
      $("#agStock").checked = !!(g.perms && g.perms.stock);
      $("#agTransfer").checked = !!(g.perms && g.perms.transfer);
      $("#agPublic").checked = g.public !== false;
      $("#agAdd").textContent = "حفظ التعديلات";
      $("#agCancelEdit").hidden = false;
      $("#agName").scrollIntoView({ block: "center" });
    });
    $("#agAdd").addEventListener("click", function () {
      var name = $("#agName").value.trim(), pass = $("#agPass").value;
      var msg = $("#agMsg");
      var editId = window._editAgentId || "";
      if (!name || (!editId && pass.length < 4) || (editId && pass && pass.length < 4)) { msg.textContent = editId ? "اترك كلمة المرور فارغة للإبقاء عليها، أو أدخل واحدة جديدة (4+ أحرف)." : "اكتب اسم الوكيل وكلمة مرور 4 أحرف فأكثر."; return; }
      msg.textContent = "جارٍ الحفظ...";
      walletAdmin("admin_agent_save", { id: editId || undefined, name: name, pass: pass, phone: $("#agPhone").value.replace(/[^0-9]/g, ""), public: $("#agPublic").checked, topups: $("#agTopups").checked, stock: $("#agStock").checked, transfer: $("#agTransfer").checked }).then(function (res) {
        if (res.ok) { msg.textContent = editId ? "تم حفظ التعديلات ✓" : "تمت إضافة الوكيل ✓ — يظهر الآن في صفحة وكلاءنا بالموقع."; resetAgentForm(); loadAgents(); }
        else { msg.textContent = res.error === "exists" ? "الاسم مسجل لوكيل آخر." : "تعذر الحفظ."; }
      }).catch(function () { msg.textContent = "فشل الاتصال."; });
    });
    $("#agentsList").addEventListener("click", function (e) {
      var b = e.target.closest(".ag-del");
      if (!b) return;
      if (!confirm("حذف هذا الوكيل؟")) return;
      walletAdmin("admin_agent_delete", { id: b.getAttribute("data-id") }).then(function (res) { if (res.ok) loadAgents(); });
    });
    $("#trSend").addEventListener("click", function () {
      var to = $("#trTo").value.replace(/[^0-9]/g, ""), amt = parseFloat($("#trAmount").value);
      var msg = $("#trMsg");
      if (!to || !(amt > 0)) { msg.textContent = "أدخل حساب الزبون والمبلغ."; return; }
      msg.textContent = "جارٍ التحويل...";
      walletAdmin("agent_transfer", { to: to, amount: amt, currency: $("#trCur").value }).then(function (res) {
        if (res.ok) { msg.textContent = "تم التحويل إلى " + res.toName + " ✓ — رصيدك الآن $" + res.balance; $("#trTo").value = ""; $("#trAmount").value = ""; }
        else { msg.textContent = res.error === "no_wallet" ? "محفظتك غير مرتبطة — اطلب من صاحب المتجر تسجيل رقم هاتفك في بيانات الوكيل." : res.error === "account" ? "حساب الزبون غير موجود." : res.error === "balance" ? "رصيد محفظتك لا يكفي." : res.error === "perm" ? "لا تملك صلاحية التحويل." : "تعذر التحويل."; }
      }).catch(function () { msg.textContent = "فشل الاتصال."; });
    });
    if (role === "owner") loadAgents();
    $("#curAdd").addEventListener("click", function () {
      var code = $("#curCode").value.trim().toUpperCase().replace(/[^A-Z]/g, "").slice(0, 5);
      var name = $("#curName").value.trim().slice(0, 40);
      var rate = parseFloat($("#curRate").value);
      var msg = $("#curMsg");
      if (!code || !name || !(rate > 0)) { msg.textContent = "أكمل الرمز والاسم والسعر."; return; }
      if (code === "USD" || code === "SDG" || _curList.some(function (c) { return c.code === code; })) { msg.textContent = "هذه العملة موجودة."; return; }
      _curList.push({ code: code, name: name, rate: Math.round(rate * 10000) / 10000 });
      $("#curCode").value = ""; $("#curName").value = ""; $("#curRate").value = "";
      msg.textContent = "أضيفت — اضغط زر الحفظ لتثبيتها في الموقع.";
      renderCurList();
    });
    $("#curList").addEventListener("click", function (e) {
      var b = e.target.closest(".cur-del");
      if (!b) return;
      _curList.splice(parseInt(b.getAttribute("data-i"), 10), 1);
      renderCurList();
    });
    setAuthModeAdmin();
    $("#topupsList").addEventListener("click", function (e) {
      var c = e.target.closest(".t-confirm"), r = e.target.closest(".t-reject"), rc = e.target.closest(".t-receipt");
      if (rc) {
        var ov = $("#receiptOverlay");
        ov.hidden = false;
        $("#receiptImg").src = "";
        $("#receiptMsg").textContent = "جاري تحميل الإشعار...";
        walletAdmin("admin_receipt", { id: rc.getAttribute("data-id") }).then(function (res) {
          if (res.ok && res.image) { $("#receiptImg").src = res.image; $("#receiptMsg").textContent = ""; }
          else { $("#receiptMsg").textContent = "تعذر تحميل الإشعار."; }
        });
        return;
      }
      if (!c && !r) return;
      var id = (c || r).getAttribute("data-id");
      walletAdmin(c ? "admin_confirm" : "admin_reject", { id: id }).then(function (res) {
        if (res.ok) loadWallet();
      });
    });
    $("#receiptClose").addEventListener("click", function () { $("#receiptOverlay").hidden = true; });
    $("#stockProduct").addEventListener("change", renderStockVariants);
    $("#accountsList").addEventListener("click", function (e) {
      var row = e.target.closest(".acct-row");
      if (row) showAccountDetail(row.getAttribute("data-phone"));
    });
    var as = $("#acctSearch");
    if (as) as.addEventListener("input", applyAcctFilter);
    $("#stockVariant").addEventListener("change", updateStockCount);
    $("#stockAddBtn").addEventListener("click", stockAdd);
  });

  function setAuthModeAdmin() {}
})();
