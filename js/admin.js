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
    fetch("https://goodmsabvcvc-eng.github.io/souqstore/config.json?t=" + Date.now()).then(function (r) { return r.ok ? r.json() : fetch("config.json").then(function (r2) { return r2.json(); }); }).catch(function () {
      return fetch("config.json").then(function (r) { return r.json(); });
    }).then(function (cfg) {
      config = cfg;
      $("#edName").value = cfg.store.name || "";
      $("#edSlogan").value = cfg.store.slogan || "";
      $("#edWa").value = cfg.store.whatsapp || "";
      $("#edRate").value = cfg.currencies.rate || "";
      renderCats();
      renderProducts();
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
    return (p.variants || []).map(function (v) { return v.name + " | " + v.price; }).join("\n");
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
      p.available = el.querySelector(".p-available").checked;
      p.variants = el.querySelector(".p-variants").value.split("\n").map(function (line) {
        var parts = line.split("|");
        if (parts.length < 2 || !parts[0].trim()) return null;
        var price = parseFloat(parts[1]);
        if (!isFinite(price)) return null;
        return { name: parts[0].trim(), price: price };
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
  });
})();
