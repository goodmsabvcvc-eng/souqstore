/* static info pages: shared header + drawer, store name and WhatsApp links from live config */
(function () {
  const esc=s=>String(s||"").replace(/[&<>"]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[m]);
  /* inject the same sticky header (with the ☰ menu) and drawer as the store home */
  document.body.insertAdjacentHTML("afterbegin",
    '<header class="page-head"><div class="wrap page-head-in">'
    + '<a class="brand" href="index.html"><span class="brand-badge" id="pgBadge">ا</span>'
    + '<span class="brand-txt"><span class="brand-name" id="pgName">اولاد فوزي استور</span></span></a>'
    + '<button id="pgMenuBtn" class="head-ic" aria-label="القائمة">☰</button>'
    + '</div></header>'
    + '<nav id="pgDrawer" class="drawer" hidden>'
    + '<div class="drawer-head"><span id="pgDrawerBrand">اولاد فوزي استور</span>'
    + '<button id="pgDrawerClose" class="drawer-close" aria-label="إغلاق">✕</button></div>'
    + '<div class="drawer-list">'
    + '<a class="d-row" href="index.html">الرئيسية</a>'
    + '<button id="pgAcctBtn" class="d-row d-exp" type="button" aria-expanded="false">حسابي<span class="d-arrow"></span></button>'
    + '<div id="pgAcctSub" class="d-sub" hidden>'
    + '<a href="index.html?go=wallet">المحفظة</a>'
    + '<a href="index.html?go=purchases">مشترياتي</a>'
    + '<a href="index.html?go=profile">بيانات الحساب</a>'
    + '<a href="index.html?go=login">تسجيل الدخول</a>'
    + '</div>'
    + '<a class="d-row" href="about.html">عن المتجر</a>'
    + '<a class="d-row" href="usage.html">طريقة استخدام الموقع</a>'
    + '<a class="d-row" href="agents.html">وكلاءنا</a>'
    + '<a class="d-row" href="app.html">تحميل التطبيق</a>'
    + '<button id="pgGamesBtn" class="d-row d-exp" type="button" aria-expanded="false">ألعابنا<span class="d-arrow"></span></button>'
    + '<div id="pgGamesSub" class="d-sub" hidden></div>'
    + '</div></nav>'
    + '<div id="pgOverlay" class="drawer-overlay" hidden></div>');

  var drawer = document.getElementById("pgDrawer"), overlay = document.getElementById("pgOverlay");
  function closeDrawer() { drawer.hidden = true; overlay.hidden = true; }
  document.getElementById("pgMenuBtn").addEventListener("click", function () { drawer.hidden = false; overlay.hidden = false; });
  document.getElementById("pgDrawerClose").addEventListener("click", closeDrawer);
  overlay.addEventListener("click", closeDrawer);
  function wireExpander(btnId, subId) {
    var btn = document.getElementById(btnId), sub = document.getElementById(subId);
    btn.addEventListener("click", function () {
      var open = sub.hidden;
      sub.hidden = !open;
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      btn.classList.toggle("open", open);
    });
  }
  wireExpander("pgAcctBtn", "pgAcctSub");
  wireExpander("pgGamesBtn", "pgGamesSub");

  fetch("/api/config").then(function (r) { return r.json(); }).then(function (cfg) {
    var s = (cfg && cfg.store) || {};
    if(s.palette?.enabled){if(/^#[0-9a-f]{6}$/i.test(s.palette.accent))document.body.style.setProperty('--accent',s.palette.accent);if(/^#[0-9a-f]{6}$/i.test(s.palette.secondary))document.body.style.setProperty('--violet',s.palette.secondary);}
    var name = window.souqCopy(s,"name") || window.souqT("المتجر");
    document.querySelectorAll("[data-store]").forEach(function (el) { el.textContent = name; });
    var pn = document.getElementById("pgName"); if (pn) pn.textContent = "أولاد فوزي ستور";
    var pb = document.getElementById("pgBadge"); if (pb) {pb.textContent=(s.name||"المتجر").trim().charAt(0);window.souqLogo(pb,s.logo);}
    var db = document.getElementById("pgDrawerBrand"); if (db) db.textContent = name;
    document.title = window.souqT(document.title) + " | " + name;
    var games = ((cfg && cfg.categories) || []).filter(c=>c.visible!==false);
    document.getElementById("pgGamesSub").innerHTML = games.map(function (c) {
      return '<a href="index.html#cat-' + encodeURIComponent(c.id) + '">' + esc(window.souqCopy(c,"name")) + "</a>";
    }).join("");
  }).catch(function () {});

  /* public agents directory (وكلاءنا page) */
  var dir = document.getElementById("agentsDir");
  if (dir) {
    fetch("/api/wallet", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "agents_public" }) })
      .then(function (r) { return r.json(); }).then(function (res) {
        var list = (res && res.agents) || [];
        dir.innerHTML = list.length ? list.map(function (a) {
          var ph = a.phone ? ' <small style="display:block;color:var(--muted);margin-top:4px" dir="ltr">' + a.phone + "</small>" : "";
          return '<div class="mini-item" style="margin-bottom:10px"><b>' + (a.name || "").replace(/</g, "&lt;") + "</b>" + ph + "</div>";
        }).join("") : '<p>نعمل على بناء شبكة وكلاء معتمدين في مختلف المناطق، وسيتم إعلان قائمة الوكلاء هنا قريبا.</p>';
      }).catch(function () { dir.innerHTML = '<p>تعذر تحميل القائمة حاليا.</p>'; });
  }
})();
