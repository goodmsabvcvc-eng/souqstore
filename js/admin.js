(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var password = "";
  var config = null;

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (m) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]; }); }
  function status(msg, cls) {
    var el = $("#saveStatus");
    el.textContent = msg || "";
    el.className = "admin-status" + (cls ? " " + cls : "");
  }

  function login() {
    password = $("#passInput").value;
    fetch("/api/save-config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: password, check: true })
    }).then(function (r) {
      if (r.ok) {
        $("#loginView").hidden = true;
        $("#editorView").hidden = false;
        loadConfig();
      } else {
        $("#loginError").hidden = false;
        password = "";
      }
    }).catch(function () { $("#loginError").hidden = false; });
  }

  function loadConfig() {
    fetch("/api/config?t=" + Date.now()).then(function (r) { return r.ok ? r.json() : fetch("config.json").then(function (r2) { return r2.json(); }); }).catch(function () {
      return fetch("config.json").then(function (r) { return r.json(); });
    }).then(function (cfg) {
      config = cfg;
      $("#edName").value = cfg.store.name || "";
      $("#edSlogan").value = cfg.store.slogan || "";
      $("#edWa").value = cfg.store.whatsapp || "";
      $("#edBankak").value = cfg.store.bankak || "";
      $("#edRate").value = cfg.currencies.rate || "";
      renderCats();
      renderProducts();
      renderStockForm();
      loadWallet();
      status("تم تحميل المحتوى الحالي", "ok");
    });
  }

  function renderCats() {
    var html = "";
    config.categories.forEach(function (c, i) {
      html += '<div class="cat-row">'
        + '<input class="admin-input cat-name" data-i="' + i + '" value="' + esc(c.name) + '">'
        + '<span class="cat-id">' + esc(c.id) + "</span>"
        + '<button class="mini-btn danger cat-del" data-i="' + i + '">حذف</button>'
        + "</div>";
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
        + '<option value="auto"' + (p.delivery === "auto" ? " selected" : "") + '>تلقائي — كود فوري من المخزون ⚡</option></select>'
        + '<div class="prod-row" style="margin-top:.7rem">'
        + '<div style="flex:1"><label class="admin-label" style="margin-top:0">أيقونة (إيموجي)</label><input class="admin-input p-icon" value="' + esc(p.icon || "") + '"></div>'
        + '<div style="flex:2"><label class="admin-label" style="margin-top:0">نص البطاقة (إنجليزي اختياري)</label><input class="admin-input p-tile" value="' + esc(p.tile || "") + '"></div>'
        + "</div>"
        + '<label class="admin-label">ملاحظة تظهر للعميل (اختياري)</label><input class="admin-input p-note" value="' + esc(p.note || "") + '">'
        + '<label class="admin-label">حقل إدخال يطلبه من العميل (مثل: اكتب الايدي هنا) — اتركه فارغا لإخفائه</label><input class="admin-input p-inputlabel" value="' + esc(p.inputLabel || "") + '">'
        + '<label class="admin-label">الباقات والأسعار (بالدولار)</label><textarea class="admin-input admin-textarea p-variants" rows="4">' + esc(variantsText(p)) + "</textarea>"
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
    cfg.store.bankak = $("#edBankak").value.replace(/[^0-9]/g, "");
    cfg.currencies.rate = parseFloat($("#edRate").value) || 0;
    document.querySelectorAll(".cat-name").forEach(function (el) {
      var i = parseInt(el.getAttribute("data-i"), 10);
      cfg.categories[i].name = el.value.trim();
    });
    document.querySelectorAll(".prod-editor").forEach(function (el) {
      var i = parseInt(el.getAttribute("data-i"), 10);
      var p = cfg.products[i];
      p.name = el.querySelector(".p-name").value.trim();
      p.category = el.querySelector(".p-cat").value;
      p.icon = el.querySelector(".p-icon").value.trim();
      p.tile = el.querySelector(".p-tile").value.trim();
      p.note = el.querySelector(".p-note").value.trim();
      p.inputLabel = el.querySelector(".p-inputlabel").value.trim();
      p.delivery = el.querySelector(".p-delivery").value === "auto" ? "auto" : "manual";
      p.available = el.querySelector(".p-available").checked;
      p.variants = el.querySelector(".p-variants").value.split("\n").map(function (line) {
        var parts = line.split("|");
        if (parts.length < 2 || !parts[0].trim()) return null;
        var price = parseFloat(parts[1]);
        if (!isFinite(price)) return null;
        var out = { name: parts[0].trim(), price: price };
        var sale = parseFloat(parts[2]);
        if (isFinite(sale) && sale > 0 && sale < price) out.sale = sale;
        return out;
      }).filter(Boolean);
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
    var a = (w.accounts || []).find(function (x) { return x.phone === phone; });
    if (!a) return;
    var tops = (w.topups || []).filter(function (t) { return t.phone === phone; });
    var buys = (w.purchases || []).filter(function (p) { return p.phone === phone; });
    var html = '<div class="ad-head"><b>' + escHtml(a.name) + "</b> <small>" + escHtml(a.phone) + "</small>"
      + '<span class="t-usd">$' + escHtml(a.balance) + "</span>"
      + '<button class="mini-btn ghost" id="adClose">إغلاق</button></div>';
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

  function renderAccounts(accounts) {
    if (!accounts.length) { $("#accountsList").innerHTML = '<p class="admin-hint">لا حسابات بعد.</p>'; return; }
    $("#accountsList").innerHTML = accounts.map(function (a) {
      return '<div class="topup-row-item acct-row" data-phone="' + escHtml(a.phone) + '"><div><b>' + escHtml(a.name) + "</b> <small>" + escHtml(a.phone) + "</small></div><span class=\"t-usd\">$" + escHtml(a.balance) + "</span></div>";
    }).join("");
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
      return '<option value="' + escHtml(p.id) + '">' + escHtml(p.name) + " ⚡</option>";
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
        icon: "🛍️", tile: "", available: true, note: "",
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
      } else if (e.target.closest(".p-down")) {
        if (i < config.products.length - 1) { config = collectConfig(); var t2 = config.products[i + 1]; config.products[i + 1] = config.products[i]; config.products[i] = t2; renderProducts(); }
      }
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
    $("#stockVariant").addEventListener("change", updateStockCount);
    $("#stockAddBtn").addEventListener("click", stockAdd);
  });

  function setAuthModeAdmin() {}
})();
