/* static info pages: shared header + drawer, store name and WhatsApp links from live config */
(function () {
  const esc=s=>String(s||"").replace(/[&<>"]/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[m]);
  /* inject the same sticky header (with the ☰ menu) and drawer as the store home */
  document.body.insertAdjacentHTML("afterbegin",
    `<header class="site-head"><div class="wrap head-in">
      <div class="head-side">
        <button id="cartBtn" class="head-ic" aria-label="السلة">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.6"/><circle cx="17" cy="20" r="1.6"/><path d="M3 3h2.2l2.4 12.2a1.5 1.5 0 0 0 1.5 1.2h7.9a1.5 1.5 0 0 0 1.5-1.2L20.5 7H6"/></svg><span id="cartCount" class="cart-badge" hidden>0</span>
        </button>
        <button id="headRegister" class="head-register" type="button">تسجيل</button>
        <button id="headWallet" class="head-wallet" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h13a1 1 0 0 1 1 1v2"/><path d="M3 7v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2H5a2 2 0 0 1-2-2z"/><circle cx="16.5" cy="13.5" r="1.1" fill="currentColor" stroke="none"/></svg> <b id="headBal"></b></button>
        <button id="acctBtn" class="head-ic" aria-label="حسابي"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.6"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/></svg></button>
        <button id="themeBtn" class="head-ic" aria-label="المظهر"></button>
      </div>
      <a class="brand" href="index.html" id="brandHome" title="الرئيسية">
        <span class="brand-badge" id="brandBadge">ا</span>
        <span class="brand-txt"><span class="brand-name" id="brandName">أولاد فوزي ستور</span><small class="brand-tag" id="brandTag"></small></span>
      </a>
      <button id="menuBtn" class="head-ic" aria-label="القائمة" aria-controls="pgDrawer" aria-expanded="false">☰</button>
    </div></header>`
    + '<nav id="pgDrawer" class="drawer" hidden>'
    + '<div class="drawer-head"><span id="pgDrawerBrand">اولاد فوزي استور</span>'
    + '<button id="pgDrawerClose" class="drawer-close" aria-label="إغلاق">✕</button></div>'
    + '<div class="drawer-list">'
    + '<a class="d-row" data-menu-item="home" href="index.html">الرئيسية</a>'
    + '<button data-menu-item="account" id="pgAcctBtn" class="d-row d-exp" type="button" aria-expanded="false">حسابي<span class="d-arrow"></span></button>'
    + '<div data-menu-sub="account" id="pgAcctSub" class="d-sub" hidden>'
    + '<a href="index.html?go=wallet">المحفظة</a>'
    + '<a href="index.html?go=purchases">مشترياتي</a>'
    + '<a href="index.html?go=profile">بيانات الحساب</a>'
    + '<a href="index.html?go=login">تسجيل الدخول</a>'
    + '</div>'
    + '<a class="d-row" data-menu-item="about" href="about.html">عن المتجر</a>'
    + '<a class="d-row" data-menu-item="usage" href="usage.html">طريقة استخدام الموقع</a>'
    + '<a class="d-row" data-menu-item="agents" href="agents.html">وكلاءنا</a>'
    + '<a class="d-row" data-menu-item="app" href="app.html">تحميل التطبيق</a>'
    + '<button data-menu-item="games" id="pgGamesBtn" class="d-row d-exp" type="button" aria-expanded="false">ألعابنا<span class="d-arrow"></span></button>'
    + '<div data-menu-sub="games" id="pgGamesSub" class="d-sub" hidden></div>'
    + '</div></nav>'
    + '<div id="pgOverlay" class="drawer-overlay" hidden></div>');

  var drawer = document.getElementById("pgDrawer"), overlay = document.getElementById("pgOverlay");
  document.querySelectorAll('#pgAcctSub a').forEach(link=>{const url=new URL(link.href);url.searchParams.set('from',location.pathname.split('/').pop());link.href=url.href;});
  function closeDrawer() { drawer.hidden = true; overlay.hidden = true; document.getElementById("menuBtn").setAttribute("aria-expanded","false"); }
  document.getElementById("menuBtn").addEventListener("click", function () { if(!drawer.hidden){closeDrawer();return;} drawer.hidden = false; overlay.hidden = false; this.setAttribute("aria-expanded","true"); });
  document.getElementById("pgDrawerClose").addEventListener("click", closeDrawer);
  overlay.addEventListener("click", closeDrawer);
  const top=document.querySelector('.site-head');
  document.body.classList.add('shared-store-header');
  const align=()=>document.documentElement.style.setProperty('--store-header-height',top.getBoundingClientRect().height+'px');
  align();if('ResizeObserver' in window)new ResizeObserver(align).observe(top);else window.addEventListener('resize',align);
  const themeIcons={moon:`<path d="M20 13.5A8 8 0 1 1 10.5 4 6.5 6.5 0 0 0 20 13.5Z"/>`,sun:`<circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5 5l1.8 1.8M17.2 17.2 19 19M19 5l-1.8 1.8M6.8 17.2 5 19"/>`};
  function theme(value){document.body.classList.toggle('light',value==='light');const art=themeIcons[value==='light'?'moon':'sun'];document.getElementById('themeBtn').innerHTML='<svg class="si" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+art+'</svg>';}
  theme(localStorage.getItem('theme')||'light');
  document.getElementById('themeBtn').addEventListener('click',()=>{const value=document.body.classList.contains('light')?'dark':'light';localStorage.setItem('theme',value);theme(value);});
  for(const [id,path] of [['acctBtn','?go=profile'],['cartBtn','?go=cart'],['headRegister','?go=signup'],['headWallet','?go=wallet']])document.getElementById(id).addEventListener('click',()=>location.href='index.html'+path+'&from='+encodeURIComponent(location.pathname.split('/').pop()));
  document.getElementById('headRegister').hidden=!!localStorage.getItem('souq_acct');
  try{const cart=JSON.parse(localStorage.getItem('cart')||'[]'),qty=Array.isArray(cart)?cart.filter(x=>x&&typeof x.pid==='string'&&typeof x.vname==='string').slice(0,20).reduce((sum,x)=>sum+(x.qty||1),0):0;
    const count=document.getElementById('cartCount');count.hidden=!qty;count.textContent=qty;}catch{}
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
    window.souqSideMenu(drawer.querySelector('.drawer-list'),cfg?.sideMenu,cfg?.agentProgram?.directoryVisible===false);
    var s = (cfg && cfg.store) || {};
    const main=document.querySelector('.page-main');
    if(main){const footer=document.createElement('footer');footer.className='store-contacts page-contacts';main.append(footer);window.souqContacts.render(footer,window.souqContacts.store(s));}
    if(s.palette?.enabled){if(/^#[0-9a-f]{6}$/i.test(s.palette.accent))document.body.style.setProperty('--accent',s.palette.accent);if(/^#[0-9a-f]{6}$/i.test(s.palette.secondary))document.body.style.setProperty('--violet',s.palette.secondary);}
    var name = window.souqCopy(s,"name") || window.souqT("المتجر");
    document.querySelectorAll("[data-store]").forEach(function (el) { el.textContent = name; });
    var pn = document.getElementById("brandName"); if (pn) pn.textContent = "أولاد فوزي ستور";
    var pb = document.getElementById("brandBadge"); if (pb) {pb.textContent=(s.name||"المتجر").trim().charAt(0);window.souqLogo(pb,s.logo);}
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
    fetch('/api/wallet',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'agents_public'})}).then(async r=>{
      if(r.status===404){location.replace('index.html');return null;}
      if(!r.ok)throw Error();return r.json();
    }).then(res=>{
      if(!res)return;
      const list=res.agents||[];dir.replaceChildren();
      for(const row of list){const card=document.createElement('div'),label=document.createElement('b');card.className='mini-item';card.style.marginBottom='10px';label.textContent=row.name||'';card.append(label);if(row.phone){const phone=document.createElement('small');phone.dir='ltr';phone.textContent=row.phone;card.append(phone);}dir.append(card);}
      if(!list.length)dir.textContent='نعمل على بناء شبكة وكلاء معتمدين في مختلف المناطق، وسيتم إعلان قائمة الوكلاء هنا قريبا.';
      document.querySelector('#publicAgentsCard').hidden=false;
    }).catch(()=>{dir.textContent='تعذر تحميل القائمة حاليا.';document.querySelector('#publicAgentsCard').hidden=false;});
  }
})();
