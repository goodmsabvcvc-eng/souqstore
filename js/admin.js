(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var $$ = s => Array.from(document.querySelectorAll(s));
  const T=s=>window.souqT(s), copy=(o,k)=>window.souqCopy(o,k);
  const ask=s=>window.confirm(T(s));
  const enInput=(field,value,label)=>'<label class="admin-en" data-no-translate>'+label+'<input class="admin-input en-'+field+'" dir="ltr" lang="en" maxlength="500" value="'+esc(value||'')+'"></label>';
  const val=(e,s)=>e.querySelector(s)?.value.trim()||'';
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

  function previewLogo(){const input=$("#storeLogo"), p=$("#storeLogoPreview"), src=window.souqLogoSource(input.value.trim());p.hidden=!src;if(src)p.src=src;else p.removeAttribute('src');}
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (m) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]; }); }
  function status(msg, cls) {
    var el = $("#saveStatus");
    el.textContent = msg || "";
    el.className = "admin-status" + (cls ? " " + cls : "");
  }

  var role = "owner", perms = { topups: true, stock: true, view: true, accounts: true };

  const dashGroups=[['topups','طلبات الشحن',['secTopups']],['orders','طلبات المتجر',['secOrders','secOrderActivity']],['accounts','الحسابات',['secAccounts','secAgentTransfer']],['catalog','الكتالوج',['secCats','secProducts','secCoupons']],['stock','المخزون',['secStock']],['insights','التقارير',['secStats','secSalesReport','secTransfers','secRecentSales']],['settings','الإعدادات',['secSettings','secCurrency','secDesign','secAgents']]];
  let dashActive='';
  const dashIcons={topups:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18m-6 4h3"/>',orders:'<path d="M3 4h2l2 12h11l3-8H6M9 20h.01M18 20h.01"/>',accounts:'<circle cx="12" cy="8" r="3"/><path d="M5 20v-1a7 6 0 0 1 14 0v1"/>',stock:'<path d="m3 7 9-4 9 4v10l-9 4-9-4zm0 0 9 4 9-4m-9 4v10"/>',catalog:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',insights:'<path d="M5 20v-7m7 7V7m7 13V3"/>',settings:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>'};
  const dashIcon=key=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+dashIcons[key]+'</svg>';

  function setupDashboard(){
    const nav=$('#dashTabs'),main=$('#dashMain');
    const groups=dashGroups.filter(([, ,ids])=>ids.some(id=>!$('#'+id).hidden));
    $('#dashRole').textContent=T(role==='owner'?'لوحة المالك':'لوحة الوكيل');
    for(const [key,,ids] of dashGroups)for(const id of ids)$('#'+id).dataset.dashPanel=key;
    const select=(key,focus)=>{
      dashActive=key;
      for(const node of main.querySelectorAll('[data-dash-panel]'))node.inert=node.dataset.dashPanel!==key;
      main.dataset.panel=key;
      for(const b of nav.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.dash===key));
      if(focus)window.scrollTo({top:0,behavior:'instant'});
    };
    nav.innerHTML=groups.map(([key,label])=>'<button type="button" data-dash="'+key+'" aria-pressed="false">'+dashIcon(key)+'<span>'+esc(T(label))+'</span></button>').join('');
    nav.onclick=e=>{const key=e.target.closest('[data-dash]')?.dataset.dash;if(key)select(key,true);};
    select(groups.some(g=>g[0]===dashActive)?dashActive:role==='owner'?'orders':groups[0][0],false);
  }
  const statusBadge=(key,label)=>'<span class="dash-badge" data-status="'+esc(key)+'">'+esc(T(label))+'</span>';
  const localDate=(value)=>{const d=new Date(value);return value&&Number.isFinite(+d)?new Intl.DateTimeFormat(window.souqIsEnglish?'en-GB':'ar-SD',{timeZone:'Africa/Khartoum',dateStyle:'medium',timeStyle:'short'}).format(d):'';};
  const localMoney=(amount,currency)=>Number.isFinite(Number(amount))?new Intl.NumberFormat('en',{maximumFractionDigits:2}).format(Number(amount))+' '+String(currency||''):'غير مسجل';
  const dashEmpty=label=>'<p class="dash-empty">'+esc(T(label))+'</p>';
  function applyRole() {
    var at = document.getElementById("secAgentTransfer");
    if (at) at.hidden = !(role === "agent" && perms.transfer);
    if (role === "owner") return;
    ["secSettings", "secCurrency", "secDesign", "secCats", "secProducts", "secAgents", "secOrders", "secTransfers", "secCoupons", "secSalesReport", "secRecentSales"].forEach(function (id) {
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
        $("#adminLoginBrand").hidden = true;
        $("#editorView").hidden = false;
        applyRole();setupDashboard();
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
        + '<input class="admin-input pm-link" value="'+esc(m.link||'')+'" placeholder="رابط دفع HTTPS (اختياري)">'
        + '<input class="admin-input pm-detail" value="'+esc(m.detailLabel||'')+'" placeholder="بيانات يطلبها هذا الدفع (اختياري)">'
        + '<select class="admin-input pm-type"><option value="text">نص / معرف</option><option value="url"'+(m.detailType==='url'?' selected':'')+'>رابط</option><option value="tel"'+(m.detailType==='tel'?' selected':'')+'>هاتف</option></select>'
        + '<label class="pm-on"><input class="pm-req" type="checkbox"'+(m.detailRequired?' checked':'')+'> حقل إلزامي</label>'
        + '<label class="admin-label pm-extra-wrap">إثبات شحن الرصيد<select class="admin-input pm-proof"><option value="either">صورة الإشعار أو رقم العملية (يكفي واحد)</option><option value="receipt"'+(m.proofMode==='receipt'?' selected':'')+'>صورة الإشعار إلزامية، ورقم العملية اختياري</option><option value="both"'+(m.proofMode==='both'?' selected':'')+'>صورة الإشعار ورقم العملية إلزاميان</option></select></label>'
        + '<label class="admin-label pm-extra-wrap">حقول إضافية لوسيلة الدفع<textarea class="admin-input pm-fields" dir="ltr" rows="3" placeholder="reference | Payment reference | text | required">'+esc((m.fields||[]).map(f=>[f.id,f.label,f.type,f.required?'required':'optional',f.en?.label||''].join(' | ')).join('\n'))+'</textarea></label>'
        + enInput("name",m.en?.name,"Name in English") + enInput("detailLabel",m.en?.detailLabel,"Extra field label in English")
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
      var link=r.querySelector(".pm-link").value.trim(),detailLabel=r.querySelector(".pm-detail").value.trim();
      if (!name && !number && !link) return;
      const fields=val(r,'.pm-fields').split(/\r?\n/).filter(x=>x.trim()).map(line=>{
        const [id,label,type,need,english,...extra]=line.split('|').map(x=>x.trim());
        if(extra.length||!/^([a-z][a-z0-9_-]{0,23})$/.test(id)||!label||label.length>80||!['text','tel','url'].includes(type)||!['required','optional'].includes(need)||(english||'').length>80)throw Error('راجع صيغة حقول الدفع الإضافية.');
        return {id,label,type,required:need==='required',en:{label:english||''}};
      });
      if(fields.length>5||new Set(fields.map(f=>f.id)).size!==fields.length)throw Error('استخدم حتى خمسة حقول بمعرّفات مختلفة.');
      out.push({ id: name.toLowerCase().replace(/\s+/g, "-").slice(0, 24) || "m" + out.length, name: name, number: number, holder: holder, link, detailLabel,fields,...(val(r,'.pm-proof')!=='either'?{proofMode:val(r,'.pm-proof')}:{}),en:{name:val(r,".en-name"),detailLabel:val(r,".en-detailLabel")}, detailType:r.querySelector(".pm-type").value, detailRequired:r.querySelector(".pm-req").checked, enabled: enabled && !!(number||link) });
    });
    return out;
  }

  function contactRow(c={}){
    return '<div class="contact-edit-row"><label>اسم الرقم<input class="admin-input contact-label" maxlength="60" value="'+esc(c.label||'')+'"></label><label>رقم الهاتف<input class="admin-input contact-number" inputmode="tel" dir="ltr" maxlength="25" value="'+esc(c.phone||'')+'"></label><button type="button" class="mini-btn danger contact-remove">حذف الرقم</button></div>';
  }
  function collectContacts(root){
    return [...root.querySelectorAll('.contact-edit-row')].flatMap(row=>{
      const label=val(row,'.contact-label'),raw=val(row,'.contact-number'),phone=window.souqContacts.phone(raw);
      if(!label&&!raw)return [];
      if(!label||!phone)throw Error('أدخل اسماً واضحاً ورقم هاتف صحيحاً لكل رقم تواصل، أو احذف السطر.');
      return [{label,phone}];
    });
  }
  function sideMenuEditor(cfg){
    const menu=window.souqSideMenu.normalize(cfg.sideMenu);
    $('#sideMenuEditor').innerHTML=menu.order.map(key=>{
      const name=window.souqSideMenu.labels[key];
      return '<div class="home-block-row" data-side-item="'+key+'"><label><input type="checkbox"'+(menu.hidden.includes(key)?'':' checked')+'> '+name+'</label><button type="button" class="mini-btn" data-side-move="up" aria-label="نقل '+name+' للأعلى">↑</button><button type="button" class="mini-btn" data-side-move="down" aria-label="نقل '+name+' للأسفل">↓</button></div>';
    }).join('');
  }
  function collectSideMenu(){
    const rows=$$('#sideMenuEditor [data-side-item]');
    return {order:rows.map(row=>row.dataset.sideItem),hidden:rows.filter(row=>!row.querySelector('input').checked).map(row=>row.dataset.sideItem)};
  }
  const homeBlocks={hero:'البانر',categories:'الأقسام',featured:'الأكثر مبيعاً',wallet:'المحفظة',features:'مزايا المتجر'};
  const homeKeys={bestTitle:'عنوان الأكثر مبيعاً',bannerNote:'إعلان قصير أعلى المنتجات',feat1Title:'عنوان الميزة ١',feat1Text:'وصف الميزة ١',feat2Title:'عنوان الميزة ٢',feat2Text:'وصف الميزة ٢',feat3Title:'عنوان الميزة ٣',feat3Text:'وصف الميزة ٣',footerNote:'النص أسفل الصفحة'};
  function homeEditor(cfg){
    const h=cfg.home||{},order=h.order||Object.keys(homeBlocks);
    $('#homeBlocksEditor').innerHTML=order.map(key=>'<div class="home-block-row" data-block="'+key+'"><label><input type="checkbox"'+(h.hidden?.includes(key)?'':' checked')+'> '+homeBlocks[key]+'</label><button type="button" class="mini-btn" data-home-move="up" aria-label="نقل للأعلى">↑</button><button type="button" class="mini-btn" data-home-move="down" aria-label="نقل للأسفل">↓</button></div>').join('');
    const homeField=([key,label])=>'<div class="home-copy-row" data-home-copy="'+key+'"><label>'+label+'<input class="admin-input" dir="auto" maxlength="220" value="'+esc(h.copy?.[key]?.ar||'')+'"></label><label>النص بالإنجليزية (اختياري)<input class="admin-input" dir="auto" maxlength="220" value="'+esc(h.copy?.[key]?.en||'')+'"></label></div>';
    $('#homeCopyEditor').innerHTML=Object.entries(homeKeys).filter(([key])=>key!=='bannerNote').map(homeField).join('');
    $('#siteNoticeCopy').innerHTML=homeField(['bannerNote','نص الإعلان أو التنبيه']);
    $('#siteNoticeVisible').checked=h.notice?.visible??Boolean(h.copy?.bannerNote?.ar||h.copy?.bannerNote?.en);
    $('#siteNoticeKind').value=['announcement','contest','warning'].includes(h.notice?.kind)?h.notice.kind:'announcement';
  }
  const authKeys={loginTab:'تبويب تسجيل الدخول',signupTab:'تبويب إنشاء الحساب',loginTitle:'عنوان الدخول',signupTitle:'عنوان التسجيل',loginIntro:'وصف الدخول',signupIntro:'وصف التسجيل',loginButton:'زر الدخول',signupButton:'زر التسجيل',loginSwitch:'رابط الانتقال إلى الدخول',signupSwitch:'رابط الانتقال إلى التسجيل',googleHint:'توضيح الدخول بحساب Google'};
  function authEditor(cfg){
    $('#authCopyEditor').innerHTML=Object.entries(authKeys).map(([key,label])=>'<div class="home-copy-row" data-auth-copy="'+key+'"><label>'+label+'<input class="admin-input" dir="auto" maxlength="220" value="'+esc(cfg.authCopy?.[key]?.ar||'')+'"></label><label>النص بالإنجليزية (اختياري)<input class="admin-input" dir="auto" maxlength="220" value="'+esc(cfg.authCopy?.[key]?.en||'')+'"></label></div>').join('');
  }
  function collectAuthCopy(){
    const copy={};for(const row of $$('#authCopyEditor [data-auth-copy]')){const [a,e]=row.querySelectorAll('input'),ar=a.value.trim(),en=e.value.trim();if(ar||en)copy[row.dataset.authCopy]={ar,en};}return copy;
  }
  function collectHome(){
    const order=$$('#homeBlocksEditor [data-block]'),copy={};
    for(const row of $$('#homeCopyEditor [data-home-copy],#siteNoticeCopy [data-home-copy]')){const [a,e]=row.querySelectorAll('input'),ar=a.value.trim(),en=e.value.trim();if(ar||en)copy[row.dataset.homeCopy]={ar,en};}
    return {order:order.map(x=>x.dataset.block),hidden:order.filter(x=>!x.querySelector('input').checked).map(x=>x.dataset.block),copy,notice:{visible:$('#siteNoticeVisible').checked,kind:$('#siteNoticeKind').value}};
  }
  var configRevision = "";
  function loadConfig() {
    $("#saveBtn").disabled=true;
    fetch("/api/config",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({password})}).then(function (r) { if(!r.ok)throw Error();configRevision=r.headers.get("X-Config-Revision")||"";return r.json(); }).then(function (cfg) {
      if(!cfg||!cfg.store||!Array.isArray(cfg.products))throw Error();
      config = cfg;
      $("#edName").value = cfg.store.name || "";
      $("#edSlogan").value = cfg.store.slogan || "";
      for(const [id,key] of [["#edNameEn","name"],["#edSloganEn","slogan"],["#edTopupWarnEn","topupWarning"],["#edTopupEtaEn","topupEta"]])$(id).value=cfg.store.en?.[key]||"";
      $("#edSupport").value = cfg.store.support || "";
      $("#storeContactsEditor .contact-rows").innerHTML=(cfg.store.contacts||[]).map(contactRow).join('');
      $("#edTopupWarn").value = cfg.store.topupWarning || "";
      $("#edTopupEta").value = cfg.store.topupEta || "";
      config.paymentMethods = getMethods(cfg);
      renderPayMethods();
      $("#edRate").value = cfg.currencies.rate || "";
      _curList = (cfg.currencies && Array.isArray(cfg.currencies.list)) ? cfg.currencies.list : [];
      renderCurList();
      if (!Array.isArray(config.hero?.slides)) config.hero = {...config.hero,slides:defaultHero()};
      renderHero();homeEditor(cfg);sideMenuEditor(cfg);authEditor(cfg);loadRecoveryMail();
      $("#storeLogo").value=cfg.store.logo||'';previewLogo();
      $("#heroCover").value=cfg.hero.cover||'';$("#salesFlow").value=cfg.store.checkoutMode==='review'?'review':'direct';
      $("#featuredCustom").checked=cfg.store.featuredControlled===true;
      $("#themeCustom").checked=cfg.store.palette?.enabled===true;$("#themeAccent").value=cfg.store.palette?.accent||'#7026dc';$("#themeSecondary").value=cfg.store.palette?.secondary||'#8b5cf6';
      renderCats();
      renderProducts();
      renderCoupons();
      loadCommercial();
      renderStockForm();
      loadWallet();
      $('#agentDirectoryVisible').checked=cfg.agentProgram?.directoryVisible!==false;
      $('#agentRecruiting').checked=cfg.agentProgram?.recruiting===true;
      if (role === "owner") walletAdmin("admin_agents").then(function (res) { if (res.ok) { window._agents = res.agents; var box = document.querySelector("#agentsList"); if (box) box.innerHTML = agentsHtml(res.agents); } });
      $("#saveBtn").disabled=false;
      status("تم تحميل المحتوى الحالي", "ok");
    }).catch(function(){status("تعذر تحميل الإعدادات الحية؛ حدّث الصفحة قبل التعديل.","bad");});
  }

  /* ---------- extra currencies ---------- */
  var _curList = [];
  function renderCurList() {
    var box = $("#curList");
    if (!box) return;
    box.innerHTML = _curList.length ? _curList.map(function (c, i) {
      return '<div class="pm-row"><b style="flex:1" dir="ltr">' + esc(c.code) + '</b><small style="flex:2;color:var(--muted)">' + esc(c.name) + '</small><label>لكل USD <input class="admin-input cur-edit" data-i="'+i+'" type="number" step="any" min="0" value="'+esc(c.rate)+'"></label>'
        + '<button class="mini-btn danger cur-del" data-i="' + i + '" type="button">حذف</button></div>';
    }).join("") : '<p class="admin-hint">لا عملات إضافية — الدولار والجنيه متاحان دائما.</p>';
  }
  function curOptsHtml(sel) {
    var opts = [['USD', '$ دولار'], ['SDG', 'ج.س جنيه']];
    var list = _curList.length ? _curList : (config && config.currencies && Array.isArray(config.currencies.list)) ? config.currencies.list : [];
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
  function heroRow(s, i) {
      return '<div class="hero-ed" data-i="' + i + '">'
        + '<div class="hero-row-head"><b class="h-number">الشريحة ' + (i + 1) + '</b><button type="button" data-hero-act="up" class="mini-btn" aria-label="نقل الشريحة للأعلى">↑</button><button type="button" data-hero-act="down" class="mini-btn" aria-label="نقل الشريحة للأسفل">↓</button><button type="button" data-hero-act="delete" class="mini-btn danger">حذف</button></div>'
        + '<input class="admin-input h-title" data-i="' + i + '" value="' + esc(s.title || "") + '" placeholder="العنوان الرئيسي">'
        + '<input class="admin-input h-sub" data-i="' + i + '" value="' + esc(s.sub || "") + '" placeholder="وصف قصير (اختياري)">'
        + '<input class="admin-input h-cta" data-i="' + i + '" value="' + esc(s.cta || "") + '" placeholder="نص الزر (مثال: تسوق الآن)">'
        + enInput("title",s.en?.title,"Banner title in English") + enInput("sub",s.en?.sub,"Banner description in English") + enInput("cta",s.en?.cta,"Banner button in English")
        + '<div class="prod-row">'
        + '<div style="flex:2"><input class="admin-input h-image" data-i="' + i + '" value="' + esc(s.image || "") + '" placeholder="رابط الصورة أو ارفع صورة" dir="ltr"></div>'
        + '<div style="flex:1"><button class="mini-btn h-upimg" data-i="' + i + '" type="button">رفع صورة</button><input type="file" class="h-imgfile" data-i="' + i + '" accept="image/*" hidden></div>'
        + "</div>"
        + (s.image ? '<img class="p-imgprev h-imgprev" data-i="' + i + '" src="' + esc(imgUrl(s.image)) + '" alt="">' : "")
        + "</div>";
  }
  function syncHeroRows(){
    const rows=$$('#heroEditor .hero-ed');
    rows.forEach((row,i)=>{row.querySelector('.h-number').textContent='الشريحة '+(i+1);row.querySelector('[data-hero-act=up]').disabled=i===0;row.querySelector('[data-hero-act=down]').disabled=i===rows.length-1;});
    $('#heroAdd').disabled=rows.length>=12;
  }
  function renderHero(){
    $('#heroEditor').innerHTML=config.hero.slides.map(heroRow).join('');syncHeroRows();
  }

  function renderCats() {
    var html = "";
    config.categories.forEach(function (c, i) {
      html += '<div class="cat-row">'
        + '<input class="admin-input cat-name" data-i="' + i + '" value="' + esc(c.name) + '">'
        + enInput("name",c.en?.name,"Category name in English")
        + '<input class="admin-input cat-image" data-i="' + i + '" value="' + esc(c.image || "") + '" placeholder="صورة الغلاف (اختياري)" dir="ltr" style="flex:1.3">'
        + '<button class="mini-btn cat-upimg" data-i="' + i + '" type="button">رفع صورة</button>'
        + '<input type="file" class="cat-imgfile" data-i="' + i + '" accept="image/*" hidden>'
        + '<span class="cat-id">' + esc(c.id) + "</span>"
        + '<label class="pm-on"><input type="checkbox" class="cat-visible" data-i="'+i+'"'+(c.visible!==false?' checked':'')+'> ظاهر</label>'
        + '<button type="button" class="mini-btn cat-move" data-i="'+i+'" data-d="-1">↑</button><button type="button" class="mini-btn cat-move" data-i="'+i+'" data-d="1">↓</button>'
        + '<button class="mini-btn danger cat-del" data-i="' + i + '">حذف</button>'
        + "</div>"
        + (c.image ? '<img class="p-imgprev cat-imgprev" data-i="' + i + '" src="' + esc(imgUrl(c.image)) + '" alt="">' : "");
    });
    $("#catsEditor").innerHTML = html;
  }

  function variantsText(p) {
    return (p.variants || []).map(function (v) { return v.name + " | " + v.price + (typeof v.sale === "number" && v.sale > 0 ? " | " + v.sale : ""); }).join("\n");
  }

  function fxRate(code,cfg){return code==='USD'?1:code==='SDG'?Number(cfg.currencies.rate):Number((cfg.currencies.list||[]).find(x=>x.code===code)?.rate);}
  function rawPrice(v,key){
    if(v.entryCurrency && v[key+'Input']!=null)return v[key+'Input'];
    return v[key] == null ? '' : v[key];
  }
  function renderCoupons(){
    if(!config)return;
    var counts=window._couponUsage||{};
    $("#couponsEditor").innerHTML=(config.coupons||[]).map(function(c,i){return '<details class="order-card cp-row" data-i="'+i+'"><summary>'+esc(c.code||"كوبون جديد")+' · الاستخدام '+esc(counts[c.code]||0)+'</summary>'
      +'<label class="admin-label">الرمز<input class="admin-input cp-code" maxlength="32" value="'+esc(c.code||'')+'"></label>'
      +'<label class="admin-label">النوع<select class="admin-input cp-kind"><option value="percent">نسبة %</option><option value="fixed"'+(c.kind==='fixed'?' selected':'')+'>مبلغ ثابت</option></select></label>'
      +'<label class="admin-label">عملة المبلغ والحد الأدنى<select class="admin-input cp-currency">'+curOptsHtml(c.currency||'USD')+'</select></label><p class="admin-hint">المبلغ والحد الأدنى بهذه العملة. % تبقى نسبة. التحويل حسب سعر المتجر عند الطلب.</p>'
      +'<label class="admin-label">القيمة<input class="admin-input cp-value" type="number" min="0.01" step="0.01" value="'+esc(c.value||'')+'"></label>'
      +'<label class="admin-label">النطاق<select class="admin-input cp-scope"><option value="">كل المنتجات</option><option value="product"'+(c.scope==='product'?' selected':'')+'>منتج</option><option value="category"'+(c.scope==='category'?' selected':'')+'>قسم</option><option value="selected"'+(c.scope==='selected'?' selected':'')+'>اختيار متعدد</option></select></label>'
      +'<label class="admin-label">رمز المنتج أو القسم<select class="admin-input cp-target"><option value="">اختر</option>'+config.categories.concat(config.products).map(x=>'<option value="'+esc(x.id)+'"'+(c.target===x.id?' selected':'')+'>'+esc(copy(x,"name"))+'</option>').join('')+'</select></label>'
      +'<div class="cp-specific"'+(c.scope==='selected'?'':' hidden')+'><label class="admin-label">المنتجات المشمولة<select multiple class="admin-input cp-products" size="4">'+config.products.map(x=>'<option value="'+esc(x.id)+'"'+((c.products||[]).includes(x.id)?' selected':'')+'>'+esc(copy(x,"name"))+'</option>').join('')+'</select></label>'
      +'<label class="admin-label">الأقسام المشمولة<select multiple class="admin-input cp-categories" size="4">'+config.categories.map(x=>'<option value="'+esc(x.id)+'"'+((c.categories||[]).includes(x.id)?' selected':'')+'>'+esc(copy(x,"name"))+'</option>').join('')+'</select></label></div>'
      +'<fieldset class="cp-exclusions"><legend>استثناء منتجات من الكوبون</legend><p class="admin-hint">المنتجات المحددة هنا لا تستفيد من هذا الكوبون حتى لو كانت ضمن نطاقه. لا يتغيّر سعرها أو بقية الكوبونات.</p><div class="cp-exclusion-list">'+config.products.map(x=>'<label class="pm-on"><input type="checkbox" class="cp-excluded" value="'+esc(x.id)+'"'+((c.excludedProducts||[]).includes(x.id)?' checked':'')+'> '+esc(copy(x,"name"))+'</label>').join('')+'</div></fieldset>'
      +'<label class="admin-label">حد أدنى بعملة الكوبون<input class="admin-input cp-min" type="number" step="0.01" min="0" value="'+esc(c.min||0)+'"></label>'
      +'<label class="admin-label">انتهاء (توقيت السودان)<input class="admin-input cp-expires" type="datetime-local" value="'+esc(sudanInput(c.expires))+'"></label>'
      +'<label class="admin-label">حد الاستخدام (0 بلا حد)<input class="admin-input cp-max" type="number" min="0" value="'+esc(c.max||0)+'"></label>'
      +'<label class="pm-on"><input class="cp-on" type="checkbox"'+(c.enabled?' checked':'')+'> مفعّل</label><label class="pm-on"><input class="cp-once" type="checkbox"'+(c.once?' checked':'')+'> مرة واحدة لكل حساب</label>'
      +'<button class="mini-btn danger cp-del" type="button" data-i="'+i+'">حذف</button></details>';}).join('');
  }
  function sudanInput(iso){var t=Date.parse(iso);return Number.isFinite(t)?new Date(t+7200000).toISOString().slice(0,16):'';}
  function sudanIso(val){return val?new Date(val+':00+02:00').toISOString():undefined;}
  var commercialRevision=null, commercialCosts=[];
  function loadCommercial(){
    walletAdmin('admin_commercial').then(r=>{
      if(!r.ok)return;
      commercialRevision=r.commercial.revision;commercialCosts=r.commercial.costs||[];
      config.coupons=r.commercial.coupons||[];renderCoupons();
      loadRewards(r.commercial.rewards||{});
      $$(".prod-editor").forEach((el,i)=>{var p=config.products[i];el.querySelectorAll('.var-row').forEach(row=>{var n=row.querySelector('.v-name').value, x=commercialCosts.find(c=>c.productId===p.id&&c.variant===n);row.querySelector('.v-cost').value=x?.usd??'';});});
      $("#commercialSave").disabled=false;
    });
  }
  function loadRewards(r){
    var l=r.loyalty||{},w=r.welcome||{};
    $("#loyaltyEnabled").checked=l.enabled===true;$("#loyaltyPoints").value=l.points||'';$("#loyaltyValue").value=l.value||'';$("#loyaltyMin").value=l.min||'';
    $("#welcomeEnabled").checked=w.enabled===true;$("#welcomeAmount").value=w.amount||'';$("#welcomeDays").value=w.days||'';$("#welcomeCap").value=w.cap||'';
    [["#loyaltyProducts",l.products],["#welcomeProducts",w.products]].forEach(([id,selected])=>{$(id).innerHTML=config.products.map(p=>'<option value="'+esc(p.id)+'"'+((selected||[]).includes(p.id)?' selected':'')+'>'+esc(copy(p,"name"))+'</option>').join('');});
  }
  function readRewards(){const num=id=>Number($(id).value),list=id=>Array.from($(id).selectedOptions).map(x=>x.value);return {loyalty:{enabled:$("#loyaltyEnabled").checked,points:num("#loyaltyPoints"),value:num("#loyaltyValue"),min:num("#loyaltyMin"),products:list("#loyaltyProducts")},welcome:{enabled:$("#welcomeEnabled").checked&&num("#welcomeAmount")>0,amount:num("#welcomeAmount"),days:num("#welcomeDays"),cap:num("#welcomeCap"),products:list("#welcomeProducts")}};}
  function saveCommercial(){
    var msg=$("#commercialMsg"),btn=$("#commercialSave"), costs=[];
    if(btn.disabled||commercialRevision===null)return;
    try{$$(".prod-editor").forEach((el,i)=>{var p=config.products[i];el.querySelectorAll('.var-row').forEach(row=>{var v=row.querySelector('.v-cost').value.trim();if(v){if(!Number.isFinite(Number(v))||Number(v)<0)throw Error();costs.push({productId:p.id,variant:row.querySelector('.v-name').value.trim(),usd:Number(v)});}});});}catch{msg.textContent='راجع تكاليف الباقات.';return;}
    btn.disabled=true;walletAdmin('admin_commercial_save',{revision:commercialRevision,coupons:collectCoupons(),costs,rewards:readRewards()}).then(r=>{
      if(!r.ok){msg.textContent=r.error==='stale'?'الإعدادات تغيّرت؛ حدّث الصفحة.':r.error==='rewards'?'راجع الشروط والقيمة والمدة وحد المنح.':'راجع الكوبونات والتكاليف. احفظ المنتجات الجديدة قبل ربطها بالكوبونات.';return;}
      commercialRevision=r.revision;commercialCosts=costs;config.coupons=collectCoupons();if(!Number($('#welcomeAmount').value))$('#welcomeEnabled').checked=false;msg.textContent='تم حفظ الكوبونات والتكاليف والمكافآت.';
    }).catch(()=>{msg.textContent='تعذر تأكيد الحفظ.';}).finally(()=>{btn.disabled=false;});
  }
  function collectCoupons(){return Array.from(document.querySelectorAll('.cp-row')).map(r=>{var v=k=>r.querySelector('.cp-'+k).value;return {code:v('code').trim().toUpperCase(),kind:v('kind'),currency:v('currency'),value:Number(v('value')),scope:v('scope'),target:v('target'),products:Array.from(r.querySelector('.cp-products').selectedOptions,o=>o.value),categories:Array.from(r.querySelector('.cp-categories').selectedOptions,o=>o.value),excludedProducts:Array.from(r.querySelectorAll('.cp-excluded:checked'),o=>o.value),min:Number(v('min')),max:Number(v('max')),expires:sudanIso(v('expires')),enabled:r.querySelector('.cp-on').checked,once:r.querySelector('.cp-once').checked};}).filter(c=>c.code);}
  function variantRow(v){return '<div class="var-row">'
    +'<input class="admin-input v-name" placeholder="اسم الفئة" value="'+esc(v.name||'')+'">'
    +enInput('name',v.en?.name,'Package name in English')
    +'<label class="admin-label v-pricing">سعر البيع<input class="admin-input v-price" inputmode="decimal" value="'+esc(rawPrice(v,'price'))+'" placeholder="السعر الذي يدفعه الزبون"></label>'
    +'<label class="admin-label v-pricing">السعر قبل التخفيض (اختياري)<input class="admin-input v-compare" inputmode="decimal" value="'+esc(rawPrice(v,'compareAt'))+'" placeholder="اتركه فارغاً لإخفاء السعر المشطوب"></label>'
    +'<label class="admin-label v-pricing">عملة التسعير<select class="admin-input v-cur">'+curOptsHtml(v.entryCurrency||'USD')+'</select></label>'
    +'<p class="admin-hint v-price-hint">السعر قبل التخفيض يظهر مشطوباً ولا يُخصم من المحفظة. الحقلان بنفس العملة.</p>'
    +'<label class="admin-label">حد كمية الباقة اليدوية (القديم والجديد، فارغ = بلا حد)<input class="admin-input v-manual-limit" type="number" min="0" max="1000000" step="1" value="'+esc(v.manualLimit??'')+'"></label>'
    +'<input class="admin-input v-cost" inputmode="decimal" value="'+esc(v.costUsd ?? '')+'" placeholder="التكلفة بالدولار (اختياري)">'
    +'<details class="v-advanced"'+(v.sale?' open':'')+'><summary>عرض مؤقت أو نسبة تخفيض (اختياري)</summary><div>'
    +'<label>سعر العرض<input class="admin-input v-sale" inputmode="decimal" value="'+esc(rawPrice(v,'sale'))+'"></label>'
    +'<label>نسبة التخفيض %<input class="admin-input v-percent" type="number" min="0.01" max="99.99" step="0.01" value="'+esc(v.salePercent??'')+'"></label>'
    +'<label>بداية العرض<input class="admin-input v-start" type="datetime-local" value="'+esc(sudanInput(v.saleStart))+'"></label>'
    +'<label>نهاية العرض<input class="admin-input v-end" type="datetime-local" value="'+esc(sudanInput(v.saleEnd))+'"></label></div></details>'
    +'<button class="mini-btn danger var-del" type="button">✕</button></div>';}

  function orderFieldEditor(f){
    return '<div class="order-field-editor" data-id="'+esc(f.id)+'">'
      +'<label>اسم الحقل<input class="admin-input of-label" maxlength="80" value="'+esc(f.label||'')+'"></label>'
      +'<label>الاسم بالإنجليزية (اختياري)<input class="admin-input of-en" maxlength="80" value="'+esc(f.en?.label||'')+'"></label>'
      +'<label>نوع الحقل<select class="admin-input of-type">'+Object.entries({text:'اسم أو معرّف',email:'بريد إلكتروني',tel:'رقم هاتف',url:'رابط HTTPS'}).map(([type,label])=>'<option value="'+type+'"'+(type===f.type?' selected':'')+'>'+label+'</option>').join('')+'</select></label>'
      +'<label class="check-row"><input class="of-required" type="checkbox"'+(f.required!==false?' checked':'')+'> مطلوب</label><button class="mini-btn danger of-delete" type="button">حذف الحقل</button></div>';
  }
  function renderProducts() {
    var html = "";
    config.products.forEach(function (p, i) {
      var catOpts = config.categories.map(function (c) {
        return '<option value="' + esc(c.id) + '"' + (c.id === p.category ? " selected" : "") + ">" + esc(copy(c,"name")) + "</option>";
      }).join("");
      html += '<details class="prod-editor" data-i="' + i + '">'
        + "<summary><span>" + esc(copy(p,"name"))+"</span>" + ' <span class="prod-state' + (p.available === false ? " off" : "") + '">' + (p.available === false ? "غير متاح" : "متاح") + "</span></summary>"
        + '<label class="admin-label">اسم المنتج</label><input class="admin-input p-name" value="' + esc(p.name) + '">'
        + '<label class="admin-label">القسم</label><select class="admin-input p-cat">' + catOpts + "</select>"
        + '<label class="admin-label">طريقة التسليم</label><select class="admin-input p-delivery">'
        + '<option value="manual"' + (p.delivery === "auto" ? "" : " selected") + '>يدوي — من لوحة الطلبات</option>'
        + '<option value="auto"' + (p.delivery === "auto" ? " selected" : "") + '>تلقائي — كود فوري من المخزون</option></select>'
        + '<label class="admin-label">صورة المنتج (اختياري — إن تركتها فارغة تظهر صورة القسم)</label>'
        + '<div class="prod-row">'
        + '<div style="flex:2"><input class="admin-input p-image" value="' + esc(p.image || "") + '" placeholder="رابط صورة أو ارفع صورة"></div>'
        + '<div style="flex:1"><button class="mini-btn p-upimg" type="button">رفع صورة</button><input type="file" class="p-imgfile" accept="image/*" hidden></div>'
        + "</div>"
        + (p.image ? '<img class="p-imgprev" src="' + esc(imgUrl(p.image)) + '" alt="">' : "")
        + '<fieldset class="product-order-fields product-contacts-editor"><legend>أرقام التواصل لهذا المنتج</legend><p class="admin-hint">تظهر في صفحة هذا المنتج فقط.</p><div class="contact-rows">'+(p.contacts||[]).map(contactRow).join('')+'</div><button type="button" class="mini-btn contact-add">+ إضافة رقم</button></fieldset>'
        + '<label class="admin-label">ملاحظة تظهر للعميل (اختياري)</label><input class="admin-input p-note" value="' + esc(p.note || "") + '">'
        + '<label class="admin-label">حقل إدخال يطلبه من العميل (مثل: اكتب الايدي هنا) — اتركه فارغا لإخفائه</label><input class="admin-input p-inputlabel" value="' + esc(p.inputLabel || "") + '">'
        + enInput("name",p.en?.name,"Product name in English") + enInput("note",p.en?.note,"Customer note in English") + enInput("desc",p.en?.desc,"Description in English") + enInput("inputLabel",p.en?.inputLabel,"Customer input label in English")
        + '<label class="pm-on"><input type="checkbox" class="p-required"'+(p.inputRequired!==false?' checked':'')+'> مطلوب من العميل</label>'
        + '<label class="admin-label">نوع بيانات الطلب<select class="admin-input p-inputtype"><option value="text">نص أو معرف</option><option value="url"'+(p.inputType==='url'?' selected':'')+'>رابط</option><option value="tel"'+(p.inputType==='tel'?' selected':'')+'>هاتف</option></select></label>'
        + '<fieldset class="product-order-fields"><legend>متطلبات الطلب المخصصة</legend><p class="admin-hint">حتى ٦ حقول إضافية لهذا المنتج. اطلب فقط البيانات اللازمة للتسليم. لا تطلب كلمات مرور أو رموز تحقق أو بيانات بطاقات.</p><div class="of-list">'+(p.orderFields||[]).map(orderFieldEditor).join('')+'</div><button type="button" class="mini-btn of-add">+ إضافة متطلب</button></fieldset>'
        + '<label class="admin-label">الباقات والأسعار (مواعيد العرض بتوقيت السودان)</label>'
        + '<div class="p-variants">' + (p.variants || []).map(v=>variantRow({...v,costUsd:v.costUsd ?? commercialCosts.find(x=>x.productId===p.id&&x.variant===v.name)?.usd})).join('') + '</div>'
        + '<button class="mini-btn var-add" type="button">+ إضافة فئة</button>'
        + '<label class="check-row"><input type="checkbox" class="p-available"' + (p.available === false ? "" : " checked") + "> متاح للطلب</label>"
        + '<label class="check-row"><input type="checkbox" class="p-show-stock"'+(p.showStock!==false?' checked':'')+'> إظهار عدد المخزون في صفحة المنتج</label>'
        + '<label class="check-row"><input type="checkbox" class="p-show-coupon"'+(p.showCoupon!==false?' checked':'')+'> إظهار حقل الكوبون في صفحة المنتج</label>'
        + '<label class="check-row"><input type="checkbox" class="p-featured"'+(p.featured?' checked':'')+'> اعرضه في الأكثر مبيعاً</label>'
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
    cfg.store.en={name:$("#edNameEn").value.trim(),slogan:$("#edSloganEn").value.trim(),topupWarning:$("#edTopupWarnEn").value.trim(),topupEta:$("#edTopupEtaEn").value.trim()};
    const support=val(document,'#edSupport');
    const oldSupport=cfg.store.support||'';
    if(support!==oldSupport&&support&&!window.souqContacts.phone(support))throw Error('راجع رقم الدعم الفني.');
    cfg.store.support=support===oldSupport?support:window.souqContacts.phone(support);
    cfg.store.contacts=collectContacts($('#storeContactsEditor'));
    cfg.store.topupWarning = $("#edTopupWarn").value.trim().slice(0, 200);
    const logo=$("#storeLogo").value.trim();if(logo)cfg.store.logo=logo;else delete cfg.store.logo;
    cfg.store.checkoutMode=$("#salesFlow").value;
    cfg.store.palette={enabled:$("#themeCustom").checked,accent:$("#themeAccent").value,secondary:$("#themeSecondary").value};
    cfg.store.featuredControlled=$("#featuredCustom").checked;
    cfg.store.topupEta = $("#edTopupEta").value.trim().slice(0, 60);
    cfg.paymentMethods = collectMethods();
    var firstOn = cfg.paymentMethods.filter(function (m) { return m.enabled; })[0];
    cfg.store.bankak = firstOn ? firstOn.number : "";
    cfg.currencies.rate = parseFloat($("#edRate").value) || 0;
    cfg.currencies.list = _curList.map((c,i)=>({...c,rate:Number($('.cur-edit[data-i="'+i+'"]')?.value ?? c.rate)}));
    delete cfg.coupons;
    document.querySelectorAll(".cat-name").forEach(function (el) {
      var i = parseInt(el.getAttribute("data-i"), 10);
      cfg.categories[i].name = el.value.trim();
      cfg.categories[i].en={name:val(el.closest(".cat-row"),".en-name")};
    });
    document.querySelectorAll(".cat-image").forEach(function (el) {
      var i = parseInt(el.getAttribute("data-i"), 10);
      var v = el.value.trim();
      if (v) cfg.categories[i].image = v; else delete cfg.categories[i].image;
    });
    $$(".cat-visible").forEach(el=>{cfg.categories[Number(el.dataset.i)].visible=el.checked;});
    cfg.home=collectHome();cfg.authCopy=collectAuthCopy();
    cfg.sideMenu=collectSideMenu();
    cfg.agentProgram={directoryVisible:$('#agentDirectoryVisible').checked,recruiting:$('#agentRecruiting').checked};
    cfg.hero = {...cfg.hero,slides:[]};
    document.querySelectorAll(".hero-ed").forEach(function (ed) {
      var slide = {
        title: ed.querySelector(".h-title").value.trim(),
        sub: ed.querySelector(".h-sub").value.trim(),
        cta: ed.querySelector(".h-cta").value.trim(),
        image: ed.querySelector(".h-image").value.trim(),en:{title:val(ed,".en-title"),sub:val(ed,".en-sub"),cta:val(ed,".en-cta")}
      };
      if (slide.title || slide.image) cfg.hero.slides.push(slide);
    });

    cfg.hero.cover=$("#heroCover").value.trim();
    document.querySelectorAll(".prod-editor").forEach(function (el) {
      var i = parseInt(el.getAttribute("data-i"), 10);
      var p = cfg.products[i];
      p.name = el.querySelector(".p-name").value.trim();
      p.en=Object.fromEntries(["name","note","desc","inputLabel"].map(k=>[k,val(el,".en-"+k)]));
      p.category = el.querySelector(".p-cat").value;
      p.image = el.querySelector(".p-image").value.trim();
      p.note = el.querySelector(".p-note").value.trim();
      p.inputLabel = el.querySelector(".p-inputlabel").value.trim();
      p.inputType=el.querySelector(".p-inputtype").value;
      p.inputRequired=el.querySelector(".p-required").checked;
      p.orderFields=Array.from(el.querySelectorAll('.order-field-editor'),row=>({id:row.dataset.id,label:val(row,'.of-label'),en:{label:val(row,'.of-en')},type:row.querySelector('.of-type').value,required:row.querySelector('.of-required').checked}));
      if(!p.orderFields.length)delete p.orderFields;
      p.delivery = el.querySelector(".p-delivery").value === "auto" ? "auto" : "manual";
      p.available = el.querySelector(".p-available").checked;
      p.contacts=collectContacts(el.querySelector('.product-contacts-editor'));
      p.showStock=el.querySelector(".p-show-stock").checked;
      p.showCoupon=el.querySelector(".p-show-coupon").checked;
      p.featured=el.querySelector(".p-featured").checked;
      p.variants = [];
      el.querySelectorAll(".p-variants .var-row").forEach(function (row) {
        var name = row.querySelector(".v-name").value.trim();
        var input=row.querySelector('.v-price').value.trim(), price=Number(input), currency=row.querySelector('.v-cur').value, rate=fxRate(currency,cfg);
        if(!name&&!input)return;
        if(!name||!input||!Number.isFinite(price)||price<=0||!Number.isFinite(rate)||rate<=0)throw Error('راجع اسم الباقة وسعرها وعملتها.');
        var out={name,price:Math.round(price/rate*100)/100,entryCurrency:currency,priceInput:price,en:{name:val(row,".en-name")}};
        const maxText=val(row,'.v-manual-limit'),max=Number(maxText);
        if(maxText){if(!Number.isSafeInteger(max)||max<0||max>1000000)throw Error('أدخل حد كمية صحيحاً.');out.manualLimit=max;}
        if(out.price<=0)throw Error('سعر الباقة أقل من سنت.');
        const compareTxt=val(row,'.v-compare');
        if(compareTxt){const compare=Number(compareTxt), usd=Math.round(compare/rate*100)/100;
          if(!Number.isFinite(usd)||usd<=out.price)throw Error('السعر قبل التخفيض لازم يكون أعلى من سعر البيع.');
          out.compareAt=usd;out.compareAtInput=compare;
        }
        var saleTxt=row.querySelector('.v-sale').value.trim(), percentTxt=row.querySelector('.v-percent').value.trim(), percent=Number(percentTxt), sale=Number(saleTxt), start=sudanIso(row.querySelector('.v-start').value), end=sudanIso(row.querySelector('.v-end').value);
        if(percentTxt){if(!Number.isFinite(percent)||percent<=0||percent>=100)throw Error('نسبة التخفيض يجب أن تكون أكبر من صفر وأقل من 100.');sale=price*(1-percent/100);saleTxt=String(sale);out.salePercent=percent;}
        if(saleTxt){var usd=Math.round(sale/rate*100)/100;if(!Number.isFinite(usd)||usd<0.01||usd>=out.price)throw Error('السعر المخفض يجب أن يكون أقل من السعر الأصلي.');out.sale=usd;out.saleInput=sale;if(start)out.saleStart=start;if(end)out.saleEnd=end;if(start&&end&&start>end)throw Error('نهاية العرض تسبق البداية.');}
        var cost=row.querySelector(".v-cost").value.trim();if(cost){if(!Number.isFinite(Number(cost))||Number(cost)<0)throw Error("تكلفة الباقة غير صحيحة.");out.costUsd=Math.round(Number(cost)*100)/100;}
        p.variants.push(out);
      });
    });
    return cfg;
  }

  function save() {
    status("جارٍ الحفظ...", "");
    var cfg; try{cfg=collectConfig();cfg.products.forEach(p=>p.variants.forEach(v=>{delete v.costUsd;}));}catch(e){status(e.message,"bad");return;}
    fetch("/api/save-config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: password, config: cfg, revision:configRevision })
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); }).then(function (res) {
      if (res.ok && res.j.ok) {
        var coupons=config.coupons;config = cfg;config.coupons=coupons;
        configRevision=res.j.revision||"";
        _curList=cfg.currencies.list||[];
        status("تم الحفظ — تظهر التعديلات في الموقع خلال دقيقة تقريبا", "ok");
      } else {
        status(({stale:"الإعدادات تغيّرت في جلسة أخرى. حدّث الصفحة قبل الحفظ.",coupons:"راجع رموز الكوبونات والنسب والنطاق.",currencies:"راجع رموز العملات وأسعارها.",payment:"راجع حقول الدفع والرابط (HTTPS).",home:"راجع نصوص وترتيب الصفحة الرئيسية.",contacts:"راجع أرقام التواصل والأسماء.",side_menu:"راجع إعدادات القائمة الجانبية.",hero_slides:"راجع الشرائح: حد ١٢ شريحة، والصورة رابط HTTPS أو صورة مرفوعة.",order_fields:"اكتب اسماً لكل متطلب مخصص وتأكد من نوعه.",logo:"أدخل رابط شعار HTTPS أو ارفع صورة.",translation:"راجع النصوص الإنجليزية."})[res.j.error] || "فشل الحفظ، حاول مرة أخرى", "bad");
      }
    }).catch(function () { status("فشل الاتصال، حاول مرة أخرى", "bad"); });
  }

  async function loadAgentApplications(){
    const box=$('#agentApplications');box.textContent='جارٍ تحميل الطلبات…';
    try{
      const result=await walletAdmin('admin_agent_applications');if(!result.ok)throw Error();
      box.innerHTML=result.rows.map(row=>'<article class="mini-item agent-app-row"><b>'+esc(row.name)+'</b><bdi dir="ltr">'+esc(row.phone)+'</bdi>'+(row.area?'<small>'+esc(row.area)+'</small>':'')+'<time>'+esc(String(row.at).slice(0,16).replace('T',' '))+'</time><button type="button" class="mini-btn danger" data-agent-app-delete="'+esc(row.id)+'">حذف الطلب</button></article>').join('')||'لا توجد طلبات وكالة بعد.';
    }catch{box.textContent='تعذّر تحميل الطلبات.';}
  }
  async function loadRecoveryMail(preserve=''){
    const msg=$('#recoveryAdminStatus'),send=$('#recoveryMailSave');
    try{
      const r=await walletAdmin('admin_recovery_mail');send.disabled=!r.ok;
      $('#recoveryMailConfirmRow').hidden=!r.pending;$('#recoveryMailDisable').hidden=!r.sender;
      if(r.ok){$('#recoverySender').value=r.sender||'';$('#recoverySenderName').value=r.name||'';}
      msg.textContent=preserve||(!r.ok?'تهيئة البريد غير متاحة حالياً.':r.verified?'إرسال بريد الاسترداد مفعّل.':r.pending?'افتح بريد المتجر وأدخل رمز التفعيل.':'لم يُفعّل إرسال بريد الاسترداد.');
    }catch{msg.textContent='تعذّر قراءة إعداد البريد.';}
  }
  async function recoveryAdmin(action,button,value){
    if(role!=='owner'||button.disabled)return;button.disabled=true;
    const msg=$('#recoveryAdminStatus');msg.textContent='جاري التحقق…';
    try{const r=await walletAdmin(action,value);
      if(!r.ok){msg.textContent=({fields:'راجع اسم المرسل وعنوان Gmail وكلمة مرور التطبيق المكونة من ١٦ خانة.',code:'الرمز غير صالح أو انتهت مدته. اطلب رمزاً جديداً.',rate:'تم الوصول إلى حد المحاولات. حاول لاحقاً.',mail_delivery:'رفض Gmail الإرسال أو تعذّر الاتصال. راجع كلمة مرور التطبيق.'})[r.error]||'تعذّر حفظ إعداد البريد.';return;}
      await loadRecoveryMail(action==='admin_recovery_save'?'أرسلنا رمز التفعيل إلى بريد المتجر. أدخله هنا خلال ١٠ دقائق.':'');
    }catch{msg.textContent='تعذّر الاتصال.';}finally{button.disabled=false;}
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
      if (role === "owner") { loadOrders(); loadTransfers(); loadSalesReport(); walletAdmin("admin_coupon_usage").then(r=>{if(r.ok){window._couponUsage=r.counts;var forms=$("#couponsEditor");if(!forms.querySelector("[open]"))renderCoupons();}}); }
    });
  }

  function renderStats(s) {
    const cards=[['orders','إجمالي الطلبات',s.salesCount,''],['accounts','حسابات العملاء',s.accounts,''],...(perms.topups?[['topups','شحن قيد المراجعة',s.pendingTopups,'']]:[]),...(role==='owner'?[['insights','قيمة الطلبات قبل الخصم',s.salesUsd,'USD']]:[])];
    $('#dashMetrics').innerHTML=cards.map(([key,label,n,currency])=>'<div class="dash-metric" data-metric="'+key+'">'+dashIcon(key)+'<div><small>'+esc(T(label))+'</small><strong><bdi>'+esc(localMoney(n,currency))+'</bdi></strong></div></div>').join('');
    var items = [
      ["إجمالي قيمة الطلبات قبل الكوبونات", "$" + (s.salesUsd || 0), s.salesCount || 0, "بنود"],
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
      + '<div class="transfer-permission-status"><strong>تحويل رصيد المحفظة</strong> · <span>'+(a.canTransfer?'مفعّل':'غير مفعّل')+'</span></div>'
      + (a.transferManaged ? '<small class="admin-hint">صلاحية التحويل تُدار من قسم الوكلاء</small>' : '<button class="mini-btn' + (a.canTransfer ? " danger" : "") + '" id="adTransfer">' + (a.canTransfer ? "إيقاف صلاحية التحويل" : "منح صلاحية التحويل") + "</button>")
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
      + '<input class="admin-input" id="adNewPin" type="password" autocomplete="new-password" dir="ltr" placeholder="كلمة مرور جديدة: حروف وأرقام">'
      + '<button class="mini-btn" id="adPinReset">إعادة تعيين كلمة المرور</button>'
      + '<small class="admin-hint" id="adPinMsg"></small>'
      + "</div>";
    html += '<h3 class="ad-h">المعاملات</h3>';
    html += (a.transactions && a.transactions.length) ? a.transactions.map(function (t) {
      return '<div class="topup-row-item done"><div><small>' + escHtml(t.note || t.type) + "</small><br><small>" + escHtml((t.at || "").slice(0, 16).replace("T", " ")) + "</small></div><span class=\"t-usd\">" + (t.amount > 0 ? "+" : "") + escHtml(t.amount) + "$</span></div>";
    }).join("") : '<p class="admin-hint">لا معاملات.</p>';
    html += '<h3 class="ad-h">طلبات الشحن</h3>';
    html += tops.length ? tops.map(function (t) {
      return '<div class="topup-row-item done"><div><small>' + escHtml(t.id) + " · " + escHtml(t.amount + " " + t.currency) + "</small></div><small>" + (t.status === "confirmed" ? "مؤكد ✓" : t.status === "rejected" ? "مرفوض" : t.status === "reversed" ? tr("تم العكس","Reversed") : "معلق") + "</small></div>";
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
    if ($("#adTransfer")) $("#adTransfer").addEventListener("click", function () {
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
    $("#adDeduct").addEventListener("click", function () { if (ask("تأكيد سحب الرصيد من هذا الزبون؟")) adAdjust(-1); });
    $("#adPinReset").addEventListener("click", function () {
      var pin = $("#adNewPin").value.trim();
      var msg = $("#adPinMsg");
      const validNewPassword=p=>typeof p==='string'&&p===p.trim()&&Array.from(p).length>=8&&Array.from(p).length<=40&&/\p{L}/u.test(p)&&/\p{Nd}/u.test(p)&&!/[\p{Cc}\p{Cf}]/u.test(p);
      if (!validNewPassword($("#adNewPin").value)) { msg.textContent = "استخدم ٨ إلى ٤٠ حرفاً ورقماً، بينها حرف ورقم على الأقل."; return; }
      if (!ask("تعيين كلمة مرور جديدة لهذا الزبون؟ تأكد من هويته أولا.")) return;
      msg.textContent = "جارٍ التنفيذ...";
      walletAdmin("admin_reset_pin", Object.assign({ pin: pin }, idKey)).then(function (res) {
        if (res.ok) { msg.textContent = "تم تعيين كلمة المرور."; $("#adNewPin").value = ""; }
        else msg.textContent = res.error === "perm" ? "هذه الصلاحية للمالك فقط." : "تعذر التنفيذ، حاول مجددا.";
      });
    });
  }

  function escHtml(s) { return String(s == null ? "" : s).replace(/[&<>]/g, function (m) { return m === "&" ? "&amp;" : m === "<" ? "&lt;" : "&gt;"; }); }

  let dashTopups=[],topupFilter='all';
  const tr=(ar,en)=>window.souqIsEnglish?en:ar;
  const topupLabels={pending:'قيد المراجعة',confirmed:'مؤكد',rejected:'مرفوض'};
  const topupLabel=state=>state==='reversed'?tr('تم العكس','Reversed'):topupLabels[state]||'غير مسجل';
  function showTopups(){
    if(!perms.topups)return;
    const q=$('#topupQuery').value.trim().toLowerCase();
    const options={all:'الكل',...topupLabels,reversed:topupLabel('reversed')};
    const oldFocus=document.activeElement?.dataset.topupFilter;
    $('#topupFilters').innerHTML=Object.entries(options).map(([k,v])=>'<button type="button" data-topup-filter="'+k+'" aria-pressed="'+(k===topupFilter)+'">'+esc(T(v))+' <span>'+dashTopups.filter(t=>k==='all'||t.status===k).length+'</span></button>').join('');
    if(oldFocus)$('#topupFilters [data-topup-filter="'+oldFocus+'"]')?.focus({preventScroll:true});
    const rows=dashTopups.filter(t=>(topupFilter==='all'||t.status===topupFilter)&&(!q||[t.id,t.phone,t.senderName,t.txnNo,t.method].some(v=>String(v||'').toLowerCase().includes(q))));
    const fact=(label,value)=>value?'<div><dt>'+esc(T(label))+'</dt><dd><bdi>'+esc(value)+'</bdi></dd></div>':'';
    $('#topupsList').innerHTML=rows.map(t=>{
      const pending=t.status==='pending', id=esc(t.id), details=(pending?t.fields||[]:[]).map(f=>fact(window.souqIsEnglish?(f.labelEn||T(f.label)):f.label,f.value)).join('');
      let actions=pending?'<div class="t-actions dash-actions">'+(t.hasReceipt?'<button type="button" class="mini-btn ghost t-receipt" data-id="'+id+'">عرض الإشعار</button>':'')+'<button type="button" class="mini-btn t-confirm" data-id="'+id+'">تأكيد الشحن</button><button type="button" class="mini-btn danger t-reject" data-id="'+id+'">رفض</button></div>':'';
      if(role==='owner'&&t.status==='confirmed'){
        actions=t.reverseEligible?'<div class="t-actions dash-actions"><button type="button" class="mini-btn danger t-reverse" data-id="'+id+'">'+esc(tr('التراجع عن التأكيد','Reverse confirmation'))+'</button></div>':'<p class="admin-hint topup-reverse-note">'+esc(tr('شحن قديم: يلزم التحقق من قيد الرصيد قبل عكسه.','Older top-up: reconcile the wallet credit before reversing.'))+'</p>';
      }
      if(role==='owner'&&t.status==='reversed'&&t.reversal)actions='<dl class="dash-facts topup-reverse-note">'+fact(tr('المبلغ المخصوم','Amount deducted'),localMoney(t.reversal.usd,'USD'))+fact(tr('وقت العكس','Reversed at'),localDate(t.reversal.at))+fact(tr('بواسطة','By'),tr('المالك','Owner'))+fact(tr('سبب العكس','Reason'),t.reversal.reason)+'</dl>';
      return '<article class="dash-request" data-topup="'+id+'"><div class="dash-request-head"><div><small class="dash-id">طلب <bdi>#'+id+'</bdi></small><strong><bdi>'+esc(localMoney(t.amount,t.currency))+'</bdi></strong></div>'+statusBadge(t.status,topupLabel(t.status))+'</div><dl class="dash-facts">'+fact('الحساب',t.phone)+fact('وقت الطلب',localDate(t.at))+fact('طريقة الدفع',t.method)+(pending?fact('المبلغ بالدولار',t.usd!==undefined?localMoney(t.usd,'USD'):'')+fact('المرسل',t.senderName)+fact('رقم العملية',t.txnNo)+fact(t.detailLabel||'بيانات الدفع',t.detail)+details:'')+'</dl>'+actions+'</article>';
    }).join('')||dashEmpty('لا توجد طلبات مطابقة.');
  }
  function renderTopups(topups){dashTopups=topups.slice().sort((a,b)=>Number(b.status==='pending')-Number(a.status==='pending'));showTopups();}

  function applyAcctFilter() {
    var el = $("#acctSearch");
    var q = el ? el.value.trim() : "";
    document.querySelectorAll("#accountsList .acct-row").forEach(function (r) {
      r.style.display = (!q || r.textContent.indexOf(q) !== -1) ? "" : "none";
    });
  }

  function adminProfileContact(a){
    return [['رقم تواصل بديل','Alternate contact number',a?.contactPhone],['المدينة','City',a?.city],['العنوان','Address',a?.address]].filter(row=>row[2]).map(([ar,en,value])=>'<small class="admin-profile-contact">'+esc(window.souqIsEnglish?en:ar)+': <bdi data-no-translate>'+esc(value)+'</bdi></small>').join('');
  }
  function renderAccounts(accounts) {
    if (!accounts.length) { $("#accountsList").innerHTML = '<p class="admin-hint">لا حسابات بعد.</p>'; return; }
    $("#accountsList").innerHTML = accounts.map(function (a) {
      return '<div class="topup-row-item acct-row" data-phone="' + escHtml(a.phone || ("acct:" + a.acctNo)) + '"><div><b>' + escHtml(a.name) + "</b> <small>" + escHtml(a.phone || a.email || "") + (a.acctNo ? " · حساب " + escHtml(a.acctNo) : "") + (a.canTransfer ? ' · وكيل تحويل' : "") + "</small>"+adminProfileContact(a)+"</div><span class=\"t-usd\">$" + escHtml(a.balance) + "</span></div>";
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
      $("#stockCount").textContent = "لا توجد منتجات بتسليم تلقائي بعد. حدّد التسليم التلقائي من تبويب الكتالوج واحفظ.";
      return;
    }
    sel.innerHTML = autos.map(function (p) {
      return '<option value="' + escHtml(p.id) + '">' + escHtml(copy(p,"name")) + "</option>";
    }).join("");
    renderStockVariants();
  }
  function renderStockVariants() {
    var p = config.products.find(function (x) { return x.id === $("#stockProduct").value; });
    var vs = p ? (p.variants || []) : [];
    $("#stockVariant").innerHTML = vs.map(function (v) {
      return '<option value="' + escHtml(v.name) + '">' + escHtml(copy(v,"name")) + "</option>";
    }).join("");
    updateStockCount();
  }
  function stockKey(){return {productId:$("#stockProduct").value,variant:$("#stockVariant").value};}
  let stockReadSequence=0;
  function updateStockCount(){
    if(!perms.stock) return;
    const key=stockKey(),seq=++stockReadSequence, box=$('#stockAudit'),count=$('#stockCount');
    box.replaceChildren();
    if(!key.productId||!key.variant)return;
    count.textContent=tr('جارٍ قراءة المخزون…','Loading stock…');
    const matches=()=>seq===stockReadSequence&&key.productId===stockKey().productId&&key.variant===stockKey().variant;
    const failure=()=>{if(matches())count.textContent=tr('تعذر قراءة المخزون.','Could not load stock.');};
    walletAdmin('admin_stock_info',key).then(r=>{
      if(!matches())return;
      if(!r.ok){failure();return;}
      count.textContent=tr('متاح: ','Available: ')+r.available+' · '+tr('مستخدم: ','Used: ')+r.used+' · '+tr('محجوز: ','Reserved: ')+r.reserved;
      const desc=$('#stockProduct').selectedOptions[0]?.textContent||'', field=(label,value)=>'<div><dt>'+esc(label)+'</dt><dd><bdi>'+esc(value)+'</bdi></dd></div>';
      box.innerHTML=(r.audit||[]).map(x=>{
        const w=x.kind==='withdraw', title=w?tr('سحب بطاقات','Withdrawal'):x.kind==='add'?tr('إضافة بطاقات','Stock added'):tr('تحديث المخزون','Stock update');
        const reason=x.reason||tr('غير مسجل','Not recorded');
        const origin=w&&!x.withdrawalRef?'<p class="admin-hint stock-log-legacy">'+esc(tr('سحب سابق: التفاصيل المسجّلة فقط.','Older withdrawal: recorded details only.'))+'</p>':'';
        return '<article class="stock-log"><div class="stock-log-head"><strong>'+esc(title)+'</strong><bdi>'+esc(x.qty)+' '+esc(tr('بطاقة','cards'))+'</bdi></div>'+origin+'<dl class="dash-facts">'+field(tr('المنتج والباقة','Product and package'),desc+' · '+key.variant)+field(tr('الوقت','Time'),localDate(x.at)||tr('غير مسجل','Not recorded'))+field(tr('المنفّذ','By'),x.actor||tr('غير مسجل','Not recorded'))+(w?field(tr('سبب السحب','Reason'),reason)+field(tr('مرجع السحب','Withdrawal reference'),x.withdrawalRef||tr('غير مسجل للعمليات القديمة','Not recorded for older entries'))+field(tr('المتبقي بعد السحب','Left after withdrawal'),Number.isInteger(x.availableAfter)?x.availableAfter:tr('غير مسجل','Not recorded')):'')+'</dl></article>';
      }).join('')||dashEmpty('لا عمليات مسجلة لهذه الباقة.');
    }).catch(failure);
  }
  function stockWrite(mode){
    var add=mode==="add", msg=$(add?"#stockAddMsg":"#stockMsg"), key=stockKey(), qty=Number($("#stockQty").value), reason=$("#stockReason").value.trim();
    var btn=add?$("#stockAddBtn"):$("#stockWithdraw"); if(btn.disabled||!key.productId||!key.variant)return;
    if (add && !$("#stockCodes").value.trim()){msg.textContent="أدخل كودا واحدا على الأقل.";return;}
    if(!add){if(!Number.isInteger(qty)||qty<1||qty>500||!reason){msg.textContent="أدخل الكمية وسبب السحب.";return;}if(!ask("سحب "+qty+" من أكواد "+key.variant+"؟ لن تظهر الأكواد المسحوبة للشراء."))return;}
    btn.disabled=true;
    walletAdmin(add?"admin_stock_add":"admin_stock_withdraw",Object.assign(key,add?{codes:$("#stockCodes").value}:{qty,reason,confirm:true})).then(function(r){
      if(!r.ok){msg.textContent=r.error==="nostock"?"الكمية أكبر من المخزون المتاح.":"تعذر التنفيذ.";return;}
      msg.textContent=(add?"أضيف: ":"سُحب: ")+r.changed+(r.skipped?" · مكرر لم يضف: "+r.skipped:"");
      if(add)$('#stockCodes').value='';else{
        $('#stockQty').value='';$('#stockReason').value='';
        if(r.withdrawalRef){const ref=document.createElement('bdi');ref.textContent=r.withdrawalRef;msg.replaceChildren(tr('تم سحب ','Withdrew ')+r.changed+tr(' بطاقة. مرجع العملية: ',' cards. Reference: '),ref);}
        $('.stock-history').open=true;
      }
      updateStockCount();
    }).catch(function(){msg.textContent="راجع سجل المخزون قبل إعادة العملية.";}).finally(function(){btn.disabled=false;});
  }
  function stockAdd(){stockWrite("add");}
  var orderOffset=0, transferOffset=0, orderStates={new:"جديد",review:"قيد المراجعة",progress:"قيد التنفيذ",complete:"مكتمل",cancelled:"ملغي",failed:"فشل التسليم"};
  function pageButtons(prefix,r){$("#"+prefix+"Prev").hidden=!r.offset;$("#"+prefix+"Next").hidden=r.offset+r.rows.length>=r.total;}
  function loadSalesReport(){
    var box=$("#salesReport"), parameters={from:$("#salesFrom").value,to:$("#salesTo").value};
    walletAdmin('admin_sales_report',parameters).then(r=>{
      if(!r.ok){box.textContent='راجع الفترة أو أعد محاولة تحميل التقرير.';return;}
      const en=window.souqIsEnglish, x=(ar,eng)=>en?eng:ar, usd=v=>'USD '+Number(v).toFixed(2);
      const rows=[
        [x('إجمالي قيمة الطلبات قبل الكوبونات (يشمل الملغاة)','Gross order value before coupons (includes cancelled)'),usd(r.grossUsd)],
        [x('الإيراد المكتمل من الرصيد المدفوع','Completed revenue from paid balances'),usd(r.completedUsd)],
        [x('خصومات الكوبونات','Coupon discounts'),usd(r.discountUsd)],
        [x('الاستردادات النقدية للمحفظة','Paid wallet credit refunded'),usd(r.refundedUsd)],
        [x('قيمة الطلبات غير المكتملة','Pending order value'),usd(r.pendingUsd)],
        [x('بنود الطلبات','Order lines'),r.orderLines],
        [x('المكتملة / الملغاة (بنود)','Completed / cancelled (lines)'),r.complete+' / '+r.cancelled],
        [x('عمليات الشراء (السلة والمباشر)','Purchases (cart and direct)'),r.purchases],
        [x('عمليات دفع السلة / الشراء المباشر','Cart checkouts / direct purchases'),r.cartCheckouts+' / '+r.directPurchases],
        [x('الربح للطلبات المسجلة تكلفتها فقط','Profit on orders with recorded costs only'),r.withCost?usd(r.profitUsd):x('لا تكاليف مسجلة','No costs recorded')]
      ];
      box.innerHTML='<dl class="sales-metrics">'+rows.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd><bdi>'+esc(v)+'</bdi></dd></div>').join('')+'</dl>'
        +(r.legacyFxCount?'<p class="admin-hint">'+esc(x('الطلبات القديمة دون عملة عرض محفوظة محسوبة بالدولار: ','Legacy orders without a saved display currency are shown in USD: ')+r.legacyFxCount)+'</p>':'')
        +'<h3>'+esc(x('حسب عملة العرض','By selected display currency'))+'</h3>'+Object.entries(r.currencies).map(([k,v])=>'<p><b>'+esc(k)+'</b> · '+esc(x('إجمالي: ','Gross: ')+k+' '+v.grossOriginal+' ('+usd(v.grossUsd)+')')+' · '+esc(x('إيراد مكتمل: ','Completed: ')+k+' '+v.original+' ('+usd(v.usd)+')')+'</p>').join('')+'<h3>الأكثر مبيعاً</h3>'+Object.entries(r.products).sort((a,b)=>b[1]-a[1]).slice(0,10).map(([k,v])=>'<p>'+esc(T(k))+' · '+esc(v)+'</p>').join('');
    }).catch(()=>{box.textContent='تعذر تحميل التقرير.';});
  }
  function loadTransfers(){
    var box=$("#transfersList");
    walletAdmin("admin_transfers",{offset:transferOffset}).then(function(r){
      if(!r.ok)throw new Error();pageButtons("transfers",r);
      box.innerHTML=r.rows.map(function(x){return '<div class="topup-row-item"><div><b>'+esc(x.amount)+' USD</b> · من '+esc(x.from)+' إلى '+esc(x.to)+'<br><small>'+esc(x.actor.kind==="agent"?"لوحة الوكيل":"المحفظة")+' · '+esc(x.at)+' · '+esc(x.id)+'</small></div></div>';}).join("")||'<p class="admin-hint">لا تحويلات مسجلة في هذا السجل.</p>';
    }).catch(function(){box.textContent="تعذر تحميل سجل التحويلات.";});
  }
  function orderEditor(x){
    var st=x.status||"complete", final=st==="complete"||st==="cancelled";
    var paths={new:["review","progress","complete","cancelled"],review:["progress","complete","cancelled"],progress:["complete","failed","cancelled"],failed:["review","progress","cancelled"]};
    var products=(config?.products||[]).filter(function(p){return p.available!==false;});
    var selected=products.find(p=>p.id===x.productId);
    var form='<form class="order-editor"><h3 class="dash-edit-label">تعديل الطلب</h3><label class="admin-label">الحالة<select class="admin-input o-state">'+[st].concat(paths[st]||[]).map(k=>'<option value="'+esc(k)+'">'+esc(k==='complete'?'مكتمل / تم التسليم':orderStates[k])+'</option>').join("")+'</select></label>';
    if(!final){form+='<label class="admin-label">المنتج<select class="admin-input o-prod"><option value="">اختر المنتج</option>'+products.map(p=>'<option value="'+esc(p.id)+'"'+(p===selected?' selected':'')+'>'+esc(copy(p,"name"))+'</option>').join("")+'</select></label><label class="admin-label">الباقة<select class="admin-input o-var"></select></label>'
      +'<label class="admin-label">الكمية<input type="number" class="admin-input o-qty" min="1" max="25" value="'+esc(x.qty||1)+'"></label>'
      +'<label class="admin-label">إجمالي الطلب بالدولار<input type="number" class="admin-input o-price" step="0.01" min="0" value="'+esc(x.price)+'"></label>'
      +'<label class="admin-label">بيانات العميل / المعرف / الرابط<input class="admin-input o-ref" maxlength="500" value="'+esc(x.ref||"")+'"></label>'
      +'<label class="admin-label">طريقة التسليم<select class="admin-input o-mode"><option value="manual">يدوي</option><option value="auto"'+(x.delivery==="auto"?' selected':'')+'>من المخزون</option></select></label>'
      +'<label class="admin-label">بيانات التسليم للعميل (اختياري عند إتمام التسليم اليدوي)<textarea class="admin-input o-delivered" maxlength="1000"></textarea></label>';}
    form+='<label class="admin-label">سبب التغيير<input class="admin-input o-reason" required maxlength="250"></label><label class="admin-label">ملاحظة إدارية<textarea class="admin-input o-note" maxlength="500"></textarea></label><button type="submit" class="mini-btn">حفظ الطلب</button><p class="admin-hint o-msg" role="status"></p></form>';
    var audit=(x.audit||[]).slice().reverse().map(function(e){var a=e.after,b=e.before;return '<li>'+esc(e.at)+' · '+esc(e.actor)+' · '+esc(e.reason||"إنشاء الطلب")+(e.note?' · '+esc(e.note):'')+(a?'<div>'+esc(orderStates[b.status])+' / '+esc(b.product)+' / '+esc(b.variant)+' / '+esc(b.qty)+' / $'+esc(b.price)+' / '+esc(b.delivery)+' / '+esc(b.ref)+' ← '+esc(orderStates[a.status])+' / '+esc(a.product)+' / '+esc(a.variant)+' / '+esc(a.qty)+' / $'+esc(a.price)+' / '+esc(a.delivery)+' / '+esc(a.ref)+(a.refund!==undefined?' · مسترد $'+esc(a.refund):'')+'</div>':'')+'</li>';}).join("");
    const business=(window._wallet?.accounts||[]).find(a=>x.account ? a.acctNo===x.account : !!x.phone&&(a.phone===x.phone||a.email===x.phone));
    const customer=business?.name||x.account||x.phone||'';
    const src=(config?.products||[]).find(p=>p.id===x.productId)?.image;
    const art=typeof src==='string'&&(/^(assets\/[a-z0-9._-]+|https:\/\/[^\s]+)$/i.test(src))?'<img alt="" src="'+esc(imgUrl(src))+'" loading="lazy" referrerpolicy="no-referrer">':dashIcon('orders');
    const productTitle=esc(window.souqIsEnglish?(x.productEn||T(x.product)):x.product), variantTitle=esc(window.souqIsEnglish?(x.variantEn||T(x.variant)):x.variant);
    return '<details class="order-card dash-request" data-order="'+esc(x.id)+'" data-stage="'+esc(st)+'"><summary><div class="dash-order-product"><span class="dash-thumb" aria-hidden="true">'+art+'</span><div><strong>'+productTitle+'</strong><small>'+variantTitle+'</small><small class="dash-mobile-id"><bdi>#'+esc(x.id)+'</bdi> · '+esc(customer)+'</small></div></div><div class="dash-order-meta"><strong><bdi>#'+esc(x.id)+'</bdi></strong><small>'+esc(customer)+'</small><small>'+esc(localDate(x.at))+'</small></div><div class="dash-order-value">'+statusBadge(st,orderStates[st])+'<bdi>'+esc(localMoney(x.price,'USD'))+'</bdi></div><span class="dash-order-open">'+esc(T('عرض التفاصيل'))+' <span aria-hidden="true">⌄</span></span></summary><p class="admin-hint">'+esc(window.souqIsEnglish?(x.variantEn||T(x.variant)):x.variant)+' · '+esc(T('حساب'))+' '+esc(x.account||x.phone)+' · '+esc(x.at)+(x.deliveredAt?' · '+esc(T('تم التسليم'))+' '+esc(x.deliveredAt)+' '+esc(T('بواسطة'))+' '+esc(T(x.deliveredBy)):'')+'</p>'+adminProfileContact(x.customerProfile)+((x.orderFields||[]).length?'<dl class="admin-order-submitted">'+x.orderFields.map(f=>'<div><dt>'+esc(window.souqIsEnglish?(f.labelEn||f.label):f.label)+'</dt><dd><bdi data-no-translate>'+esc(f.value)+'</bdi></dd></div>').join('')+'</dl>':'')+form+'<details><summary>سجل التعديلات</summary><ul>'+audit+'</ul></details></details>';
  }
  function filterOrders(){
    const q=$('#orderQuery').value.trim().toLowerCase(),stage=$('#orderStatusFilter').value,cards=$$('#ordersList [data-order]');
    const quick=$('#orderQuickFilters'),focused=document.activeElement?.dataset.orderQuick;
    const chips=[['','جميع الطلبات'],['review','قيد المراجعة'],['progress','قيد التنفيذ'],['complete','مكتملة'],['cancelled','ملغاة']];
    quick.innerHTML=chips.map(([key,label])=>'<button type="button" data-order-quick="'+key+'" aria-pressed="'+(stage===key)+'">'+esc(T(label))+' <span>'+cards.filter(c=>!key||c.dataset.stage===key).length+'</span></button>').join('');
    if(focused!==undefined)quick.querySelector('[data-order-quick="'+focused+'"]')?.focus({preventScroll:true});
    let matched=0;for(const card of cards){card.hidden=!!((stage&&card.dataset.stage!==stage)||(q&&!(card.querySelector('summary').textContent+' '+(card.querySelector('p.admin-hint')?.textContent||'')).toLowerCase().includes(q)));if(!card.hidden)matched++;}
    $('#orderFilterNote').textContent=cards.length?`${matched} / ${cards.length} · ${T('الفلترة في الصفحة الحالية')}`:'';
  }
  function renderOrderActivity(rows){
    const section=$('#secOrderActivity'),list=$('#dashActivityList');
    if(role!=='owner'){section.hidden=true;list.replaceChildren();return;}
    const items=rows.flatMap(o=>(Array.isArray(o.audit)?o.audit:[]).filter(e=>e?.kind==='edit'&&e.at&&Number.isFinite(Date.parse(e.at))).map(e=>({id:o.id,at:e.at,status:e.after?.status,changed:e.before?.status!==e.after?.status})));
    items.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
    list.innerHTML=items.slice(0,4).map(e=>'<li><div><bdi>#'+esc(e.id)+'</bdi> '+esc(T(e.changed&&orderStates[e.status]?'تغيير الحالة':'تعديل الطلب'))+(e.changed&&orderStates[e.status]?' '+statusBadge(e.status,orderStates[e.status]):'')+'</div><time datetime="'+esc(e.at)+'">'+esc(localDate(e.at))+'</time></li>').join('')||'<li>'+esc(T('لا تعديلات مسجلة لهذه الصفحة.'))+'</li>';
    section.hidden=false;
  }
  function loadOrders(openId){
    var box=$("#ordersList");
    walletAdmin("admin_orders",{offset:orderOffset}).then(function(r){
      if(!r.ok)throw new Error();pageButtons("orders",r);
      box.innerHTML=r.rows.map(orderEditor).join("")||'<p class="admin-hint">لا طلبات بعد.</p>';
      filterOrders();renderOrderActivity(r.rows);
      r.rows.forEach(function(o,i){
        var card=box.children[i], form=card.querySelector("form"), sel=form.querySelector(".o-prod"), vs=form.querySelector(".o-var");
        if(o.id===openId) card.open=true;
        function variants(i){if(!sel)return;var p=(config.products||[]).find(x=>x.id===sel.value);vs.innerHTML=p?(p.variants||[]).map((v,j)=>'<option value="'+j+'"'+(j===i?' selected':'')+'>'+esc(copy(v,"name"))+'</option>').join(""):'';}
        if(sel){variants(o.vi);sel.addEventListener("change",()=>variants());}
        form.addEventListener("submit",function(e){
          e.preventDefault();var msg=form.querySelector(".o-msg"), btn=form.querySelector("button[type=submit]");if(btn.disabled)return;
          var get=(cls,f)=>form.querySelector(cls)?.value ?? f, status=get(".o-state"), qty=Number(get(".o-qty",o.qty||1)), price=Number(get(".o-price",o.price));
          if(status==="cancelled" && status!==o.status && !ask("إلغاء الطلب "+o.id+" وإرجاع المدفوع إلى رصيد المحفظة وأي مكافآت إلى رصيدها الأصلي؟"))return;
          if(status==="complete" && status!==o.status && !ask("تأكيد تسليم الطلب "+o.id+"؟ سيظهر للعميل كمكتمل، وتظهر له بيانات التسليم إن وجدت."))return;
          if(status!=="cancelled" && price!==o.price && !ask("تغيير إجمالي الطلب من $"+o.price+" إلى $"+price+" وتعديل رصيد العميل بالفرق؟"))return;
          btn.disabled=true;
          walletAdmin("admin_order_edit",{id:o.id,rev:o.rev||0,status,qty,price,delivery:get(".o-mode",o.delivery||"auto"),productId:get(".o-prod",o.productId),vi:Number(get(".o-var",o.vi||0)),ref:get(".o-ref",o.ref),reason:get(".o-reason"),note:get(".o-note"),delivered:get(".o-delivered")}).then(function(x){
            if(x.ok){loadOrders(o.id);return;}
            msg.textContent=({stale:"تغيّر الطلب، حدّث القائمة.",balance:"رصيد العميل لا يغطي الفرق.",nostock:"الكمية المتاحة لا تكفي.",product:"اختر المنتج والباقة.",ref:"أكمل بيانات العميل.",transition:"انتقال الحالة غير مسموح.",promo_edit:"لا يمكن تغيير المنتج أو سعر طلب ممول بمكافآت. ألغِه ثم أنشئ طلباً جديداً عند الحاجة."})[x.error]||"تعذر الحفظ. راجع البيانات.";
          }).catch(function(){msg.textContent="راجع سجل الطلب قبل إعادة المحاولة.";}).finally(function(){btn.disabled=false;});
        });
      });
    }).catch(function(){box.textContent="تعذر تحميل الطلبات.";$("#secOrderActivity").hidden=true;});
  }

  document.addEventListener("DOMContentLoaded", function () {
    $('#recoveryMailSave').addEventListener('click',e=>{
      if(!ask('إرسال رمز التفعيل إلى هذا البريد؟ سيتوقف الإرسال من البريد القديم إلى أن تؤكد الرمز الجديد.'))return;
      const key=$('#recoveryMailKey'),smtpKey=key.value;key.value='';
      recoveryAdmin('admin_recovery_save',e.currentTarget,{sender:$('#recoverySender').value.trim(),name:$('#recoverySenderName').value.trim(),smtpKey});
    });
    $('#recoveryMailConfirm').addEventListener('click',e=>{const field=$('#recoveryMailCode'),code=field.value.trim();field.value='';recoveryAdmin('admin_recovery_confirm',e.currentTarget,{code});});
    $('#recoveryMailDisable').addEventListener('click',e=>{if(ask('إيقاف إرسال روابط استرداد الحسابات؟'))recoveryAdmin('admin_recovery_disable',e.currentTarget,{});});
    $("#loginBtn").addEventListener("click", login);
    $("#passInput").addEventListener("keydown", function (e) { if (e.key === "Enter") login(); });
    $("#logoutBtn").addEventListener("click", function () { location.reload(); });
    document.addEventListener('click',e=>{
      const b=e.target.closest('.contact-add,.contact-remove');if(!b)return;
      if(b.matches('.contact-remove')){const field=b.closest('fieldset');b.closest('.contact-edit-row').remove();field.querySelector('.contact-add').focus();return;}
      const rows=b.closest('fieldset').querySelector('.contact-rows');if(rows.children.length>=12){status('حد أقصى ١٢ رقماً لكل مكان.','bad');return;}
      rows.insertAdjacentHTML('beforeend',contactRow());rows.lastElementChild.querySelector('input').focus();
    });
    $("#saveBtn").addEventListener("click", save);
    $('#agentAppsRefresh').addEventListener('click',loadAgentApplications);
    $('#agentApplications').addEventListener('click',async e=>{
      const b=e.target.closest('[data-agent-app-delete]');if(!b||!ask('حذف طلب الوكالة من القائمة؟'))return;
      b.disabled=true;
      try{const result=await walletAdmin('admin_agent_application_delete',{id:b.dataset.agentAppDelete});if(result.ok){loadAgentApplications();return;}}catch{}
      b.disabled=false;status('تعذّر تأكيد حذف الطلب. حدّث القائمة للتحقق.','bad');
    });

    $("#addCatBtn").addEventListener("click", function () {
      config = collectConfig();
      var n = config.categories.length + 1;
      config.categories.push({ id: "cat" + n + "-" + Date.now().toString(36), name: "قسم جديد" });
      renderCats();
    });
    $("#storeLogo").addEventListener('input',previewLogo);
    $("#storeLogoUpload").addEventListener('click',()=>$("#storeLogoFile").click());
    $("#storeLogoFile").addEventListener('change',function(){const file=this.files[0];if(file)uploadImg(file,'store-logo',256,path=>{$("#storeLogo").value=path;previewLogo();});this.value='';});
    $("#heroCoverUpload").addEventListener("click",()=>$("#heroCoverFile").click());
    $("#heroCoverFile").addEventListener("change",function(){var f=this.files[0];if(f)uploadImg(f,"store-cover",1400,path=>{$("#heroCover").value=path;});this.value="";});
    $("#catsEditor").addEventListener("click", function (e) {
      var m=e.target.closest(".cat-move");
      if(m){var i=Number(m.dataset.i),j=i+Number(m.dataset.d);if(j>=0&&j<config.categories.length){config=collectConfig();[config.categories[i],config.categories[j]]=[config.categories[j],config.categories[i]];renderCats();renderProducts();}return;}
      var b = e.target.closest(".cat-del");
      if (!b) return;
      config = collectConfig();
      config.categories.splice(parseInt(b.getAttribute("data-i"), 10), 1);
      renderCats(); renderProducts();
    });
    $('#sideMenuEditor').addEventListener('click',e=>{
      const b=e.target.closest('[data-side-move]');if(!b)return;
      const row=b.closest('[data-side-item]'),up=b.dataset.sideMove==='up',near=up?row.previousElementSibling:row.nextElementSibling;
      if(near){if(up)near.before(row);else near.after(row);b.focus({preventScroll:true});}
    });
    $('#homeBlocksEditor').addEventListener('click',e=>{
      const b=e.target.closest('[data-home-move]');if(!b)return;
      const row=b.closest('[data-block]'),next=b.dataset.homeMove==='up'?row.previousElementSibling:row.nextElementSibling;
      if(next){if(b.dataset.homeMove==='up')next.before(row);else next.after(row);b.focus();}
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
      if(e.target.closest('.of-add')){
        const root=d.querySelector('.of-list');if(root.children.length>=6)return;
        root.insertAdjacentHTML('beforeend',orderFieldEditor({id:'f_'+crypto.randomUUID().replaceAll('-','').slice(0,20)}));root.lastElementChild.querySelector('input').focus();
      } else if(e.target.closest('.of-delete')) e.target.closest('.order-field-editor').remove();
      else if (e.target.closest(".p-del")) {
        if (ask("حذف هذا المنتج نهائيا؟")) { config = collectConfig(); config.products.splice(i, 1); renderProducts(); }
      } else if (e.target.closest(".p-up")) {
        if (i > 0) { config = collectConfig(); var t = config.products[i - 1]; config.products[i - 1] = config.products[i]; config.products[i] = t; renderProducts(); }
      } else if (e.target.closest(".var-add")) {
        var box = d.querySelector(".p-variants");
        var row = document.createElement("div");
        row.className = "var-row";
        var temp=document.createElement('div');temp.innerHTML=variantRow({});row.innerHTML=temp.firstElementChild.innerHTML;
        box.appendChild(row);
        row.querySelector(".v-name").focus();
      } else if (e.target.closest(".var-del")) {
        var vr = e.target.closest(".var-row");
        if (vr && d.querySelectorAll(".var-row").length > 1) vr.remove();
        else if (vr) { vr.querySelector(".v-name").value = ""; vr.querySelector(".v-price").value = ""; vr.querySelectorAll(".v-sale,.v-compare,.v-percent,.v-start,.v-end").forEach(el=>{el.value="";}); }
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

    $('#heroAdd').addEventListener('click',()=>{
      const editor=$('#heroEditor');if(editor.children.length>=12)return;
      editor.insertAdjacentHTML('beforeend',heroRow({},editor.children.length));syncHeroRows();editor.lastElementChild.querySelector('.h-title').focus();
    });
    $('#heroEditor').addEventListener('click',e=>{
      const b=e.target.closest('button'), row=b?.closest('.hero-ed');if(!row)return;
      if(b.matches('.h-upimg')){row.querySelector('.h-imgfile').click();return;}
      const act=b.dataset.heroAct;
      if(act==='delete'){row.remove();syncHeroRows();$('#heroAdd').focus({preventScroll:true});return;}
      const neighbor=act==='up'?row.previousElementSibling:act==='down'?row.nextElementSibling:null;
      if(neighbor){if(act==='up')neighbor.before(row);else neighbor.after(row);syncHeroRows();(b.disabled?row.querySelector('[data-hero-act='+(act==='up'?'down':'up')+']'):b).focus({preventScroll:true});}
    });
    $('#heroEditor').addEventListener('change',e=>{
      const f=e.target.closest('.h-imgfile'), row=f?.closest('.hero-ed'), file=f?.files?.[0];if(!row||!file)return;
      uploadImg(file,'hero-slide',1100,path=>{
        if(!row.isConnected)return;
        row.querySelector('.h-image').value=path;
        let preview=row.querySelector('.h-imgprev');if(!preview){preview=document.createElement('img');preview.alt='';preview.className='p-imgprev h-imgprev';row.append(preview);}
        preview.src=bustUrl(path);
      });f.value='';
    });

    $("#catsEditor").addEventListener("click", function (e) {
      var m=e.target.closest(".cat-move");
      if(m){var i=Number(m.dataset.i),j=i+Number(m.dataset.d);if(j>=0&&j<config.categories.length){config=collectConfig();[config.categories[i],config.categories[j]]=[config.categories[j],config.categories[i]];renderCats();renderProducts();}return;}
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
        else { msg.textContent = ({exists:"الاسم مسجل لوكيل آخر.",agent_phone:"الرقم مربوط بوكيل آخر.",no_wallet:"أدخل رقم محفظة مسجلة قبل تفعيل التحويل.",password_required:"تغيير اسم الوكيل يتطلب تعيين كلمة مرور جديدة."})[res.error] || "تعذر الحفظ."; }
      }).catch(function () { msg.textContent = "فشل الاتصال."; });
    });
    $("#agentsList").addEventListener("click", function (e) {
      var b = e.target.closest(".ag-del");
      if (!b) return;
      if (!ask("حذف هذا الوكيل؟")) return;
      walletAdmin("admin_agent_delete", { id: b.getAttribute("data-id") }).then(function (res) { if (res.ok) loadAgents(); });
    });
    var agentTransferRequest = null;
    $("#trSend").addEventListener("click", function () {
      var to = $("#trTo").value.trim(), amt = parseFloat($("#trAmount").value);
      var msg = $("#trMsg");
      if (!/^[0-9]{1,15}$/.test(to) || !(amt > 0)) { msg.textContent = "أدخل حساب الزبون والمبلغ."; return; }
      var btn = $("#trSend"), currency=$("#trCur").value, sig=JSON.stringify([to,amt,currency]);
      if (btn.disabled) return;
      if(agentTransferRequest && agentTransferRequest.sig!==sig){msg.textContent="راجع التحويل السابق أولا.";return;}
      if(!agentTransferRequest && !ask("تأكيد تحويل "+amt+" "+currency+" إلى الحساب أو الهاتف "+to+"؟"))return;
      agentTransferRequest ||= {sig,id:crypto.randomUUID()};btn.disabled=true;
      msg.textContent = "جارٍ التحويل...";
      walletAdmin("agent_transfer", { to: to, amount: amt, currency:currency,requestId:agentTransferRequest.id }).then(function (res) {
        if (res.ok || ["recipient","balance","perm","no_wallet","fields","currency"].includes(res.error)) agentTransferRequest=null;
        if (res.ok) { msg.textContent = "تم التحويل إلى " + res.toName + " ✓ — رصيدك الآن $" + res.balance; $("#trTo").value = ""; $("#trAmount").value = ""; }
        else { msg.textContent = res.error === "no_wallet" ? "محفظتك غير مرتبطة — اطلب من صاحب المتجر تسجيل رقم هاتفك في بيانات الوكيل." : res.error === "recipient" ? "راجع رقم حساب المستلم أو هاتفه." : res.error === "balance" ? "رصيد محفظتك لا يكفي." : res.error === "perm" ? "لا تملك صلاحية التحويل." : "تعذر التحويل."; }
      }).catch(function () { msg.textContent = "تعذر تأكيد النتيجة، راجع السجل قبل إعادة المحاولة."; }).finally(function () { btn.disabled = false; });
    });
    if (role === "owner") loadAgents();
    $("#curAdd").addEventListener("click", function () {
      var code = $("#curCode").value.trim().toUpperCase().replace(/[^A-Z]/g, "").slice(0, 5);
      var name = $("#curName").value.trim().slice(0, 40);
      var rate = parseFloat($("#curRate").value);
      var msg = $("#curMsg");
      if (!code || !name || !(rate > 0)) { msg.textContent = "أكمل الرمز والاسم والسعر."; return; }
      if (code === "USD" || code === "SDG" || _curList.some(function (c) { return c.code === code; })) { msg.textContent = "هذه العملة موجودة."; return; }
      _curList = _curList.map((c,i)=>({...c,rate:Number($('.cur-edit[data-i="'+i+'"]')?.value ?? c.rate)}));
      _curList.push({ code: code, name: name, rate: Math.round(rate * 10000) / 10000 });
      $("#curCode").value = ""; $("#curName").value = ""; $("#curRate").value = "";
      msg.textContent = "أضيفت — اضغط زر الحفظ لتثبيتها في الموقع.";
      renderCurList();
      document.querySelectorAll(".v-cur").forEach(function(sel){sel.innerHTML=curOptsHtml(sel.value);});
    });
    $("#curList").addEventListener("click", function (e) {
      var b = e.target.closest(".cur-del");
      if (!b) return;
      var i=Number(b.dataset.i), code=_curList[i]?.code;
      if($$(".v-cur").some(x=>x.value===code)){ $("#curMsg").textContent="غيّر عملة الباقات التي تستخدم هذه العملة قبل حذفها.";return;}
      _curList.splice(i,1);
      renderCurList();
    });
    setAuthModeAdmin();
    $('#topupFilters').addEventListener('click',e=>{const key=e.target.closest('[data-topup-filter]')?.dataset.topupFilter;if(key){topupFilter=key;showTopups();}});
    $('#topupQuery').addEventListener('input',showTopups);
    $('#topupsReload').addEventListener('click',()=>loadWallet());
    $('#orderStatusFilter').innerHTML='<option value="">'+esc(T('كل الحالات'))+'</option>'+Object.entries(orderStates).map(([k,v])=>'<option value="'+k+'">'+esc(T(v))+'</option>').join('');
    $('#orderQuickFilters').addEventListener('click',e=>{const key=e.target.closest('[data-order-quick]')?.dataset.orderQuick;if(key!==undefined){$('#orderStatusFilter').value=key;filterOrders();}});
    $('#orderStatusFilter').addEventListener('change',filterOrders);$('#orderQuery').addEventListener('input',filterOrders);
    const reverseDialog=$('#topupReverseDialog'),reverseForm=$('#topupReverseForm');
    let reverseId='', reversing=false;
    reverseDialog.addEventListener('cancel',e=>{if(reversing)e.preventDefault();});
    $('#topupReverseCancel').addEventListener('click',()=>{if(!reversing)reverseDialog.close();});
    reverseForm.addEventListener('submit',async e=>{
      e.preventDefault();if(reversing||role!=='owner'||!reverseId)return;
      const id=reverseId,reason=$('#topupReverseReason').value.trim(),msg=$('#topupReverseMsg');
      if(!reason){msg.textContent=tr('اكتب سبب التراجع.','Enter a reason.');return;}
      reversing=true;$('#topupReverseApply').disabled=$('#topupReverseCancel').disabled=true;
      msg.textContent=tr('جارٍ عكس الشحن…','Reversing the top-up…');
      try {
        const r=await walletAdmin('admin_topup_reverse',{id,reason,confirm:true});
        if(!r.ok){msg.textContent=r.error==='balance'?tr('الرصيد الحالي لا يكفي. لم يتم الخصم.','Insufficient wallet balance. Nothing deducted.'):r.error==='unlinked'?tr('تعذّر مطابقة قيد الشحن؛ لم يتم الخصم.','Credit could not be matched. Nothing deducted.'):tr('لم يتم العكس. حدّث القائمة قبل المحاولة.','Not reversed. Refresh before trying again.');return;}
        reverseDialog.close();const balanceTag=document.createElement('bdi');balanceTag.textContent=localMoney(r.balance,'USD');$('#topupMsg').replaceChildren(tr('تم عكس الشحن. الرصيد المتبقي: ','Top-up reversed. Wallet balance: '),balanceTag);loadWallet();
      }catch(_){msg.textContent=tr('تعذّر تأكيد النتيجة. أغلق النافذة وحدّث القائمة قبل المحاولة.','Result could not be verified. Close and refresh before retrying.');}
      finally{reversing=false;$('#topupReverseApply').disabled=$('#topupReverseCancel').disabled=false;}
    });
    $("#topupsList").addEventListener("click", function (e) {
      const reverse=e.target.closest('.t-reverse');
      if(reverse){
        const row=dashTopups.find(x=>x.id===reverse.dataset.id);
        if(role!=='owner'||!row?.reverseEligible||row.status!=='confirmed')return;
        reverseId=row.id;reverseForm.reset();$('#topupReverseMsg').textContent='';
        $('#topupReverseTitle').textContent=tr('التراجع عن تأكيد الشحن','Reverse top-up confirmation');
        $('#topupReverseRef').textContent='#'+row.id+' · '+localMoney(row.amount,row.currency);
        const amount=document.createElement('bdi');amount.textContent=localMoney(row.usd,'USD');
        $('#topupReverseEffect').replaceChildren(tr('سيُخصم من محفظة العميل رصيد بقيمة ','This deducts '),amount,tr('، وهو نفس المبلغ الذي أُضيف عند التأكيد. لا يعيد هذا الإجراء المال عبر البنك.',' credited at confirmation from the customer wallet. It does not return money through the bank.'));
        $('#topupReverseLabel').textContent=tr('سبب التراجع (مطلوب)','Reason (required)');
        $('#topupReverseCancel').textContent=tr('إلغاء','Cancel');$('#topupReverseApply').textContent=tr('عكس الشحن وخصم الرصيد','Reverse and deduct credit');
        reverseDialog.showModal();$('#topupReverseReason').focus();return;
      }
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
      const pressed=c||r;if(pressed.disabled||!perms.topups)return;
      const msg=$('#topupMsg'), controls=pressed.closest('.dash-actions').querySelectorAll('button');
      controls.forEach(b=>b.disabled=true);msg.textContent=T('جارٍ تحديث الطلب…');
      walletAdmin(c?'admin_confirm':'admin_reject',{id}).then(res=>{
        msg.textContent=res.error==='account'?tr('تعذّر تحديد المحفظة. لم يتم تأكيد الشحن.','Wallet could not be identified. Top-up was not confirmed.'):T(res.ok?'تم تحديث الطلب.':'تعذر تحديث الطلب. حدّث القائمة قبل إعادة المحاولة.');if(res.ok)loadWallet();
      }).catch(()=>{msg.textContent=T('تعذر تأكيد النتيجة. حدّث القائمة قبل إعادة المحاولة.');}).finally(()=>controls.forEach(b=>b.disabled=false));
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
    $("#stockWithdraw").addEventListener("click", function(){stockWrite("withdraw");});
    $("#salesRefresh").addEventListener("click",loadSalesReport);
    $("#commercialSave").addEventListener("click",saveCommercial);
    $("#couponsEditor").addEventListener('change',e=>{if(e.target.matches('.cp-scope')){const row=e.target.closest('.cp-row');row.querySelector('.cp-specific').hidden=e.target.value!=='selected';row.querySelector('.cp-target').closest('label').hidden=!['product','category'].includes(e.target.value);}});
    $("#productsEditor").addEventListener('input',e=>{const r=e.target.closest('.var-row');if(!r)return;if(e.target.matches('.v-sale'))r.querySelector('.v-percent').value='';if(e.target.matches('.v-percent'))r.querySelector('.v-sale').value='';});
    $("#couponAdd").addEventListener("click",function(){config.coupons=collectCoupons();config.coupons.push({enabled:false});renderCoupons();$("#couponsEditor").lastElementChild.open=true;});
    $("#couponsEditor").addEventListener("click",function(e){var b=e.target.closest(".cp-del");if(!b)return;b.closest(".cp-row").remove();config.coupons=collectCoupons();renderCoupons();});
    $("#ordersReload").addEventListener("click", function(){loadOrders();loadTransfers();});
    $("#ordersPrev").addEventListener("click", function(){orderOffset=Math.max(0,orderOffset-25);loadOrders();});
    $("#ordersNext").addEventListener("click", function(){orderOffset+=25;loadOrders();});
    $("#transfersPrev").addEventListener("click", function(){transferOffset=Math.max(0,transferOffset-25);loadTransfers();});
    $("#transfersNext").addEventListener("click", function(){transferOffset+=25;loadTransfers();});
  });

  function setAuthModeAdmin() {}
})();
