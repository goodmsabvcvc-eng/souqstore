(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  const T=s=>window.souqT(s), copy=(o,k)=>window.souqCopy(o,k);
  function en(ar, english){return window.souqIsEnglish?english:ar;}
  var state = {
    config: null,
    cur: localStorage.getItem("cur") || "usd",
    product: null, variant: 0, search: "",
    cart: savedCart()
  };

  function savedCart(){try{var rows=JSON.parse(localStorage.getItem("cart")||"[]");return Array.isArray(rows)?rows.filter(x=>x&&typeof x.pid==="string"&&typeof x.vname==="string").slice(0,20):[];}catch{return [];}}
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
    copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h2"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18"/>',
    chevron: '<path d="m9 6 6 6-6 6"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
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
    if (code === "sdg") return en(" ج.س"," SDG");
    var f = curList().filter(function (x) { return x.code === code; })[0];
    return f ? " " + (en(f.name || f.code,f.code)) : "";
  }
  function fmtCur(price, code) {
    if (code === "usd") return "$" + (Math.round(price * 100) / 100);
    return (price * rateOf(code)).toLocaleString("en-US",{maximumFractionDigits:2}) + curSuffix(code);
  }
  function fmtMain(price) { return fmtCur(price, state.cur); }
  function fmtAlt(price) { return state.cur === "usd" ? fmtCur(price, "sdg") : fmtCur(price, "usd"); }
  function effPrice(v) { return onSale(v) ? v.sale : (v ? v.price : 0); }
  function onSale(v) { return v && typeof v.sale === "number" && v.sale > 0 && v.sale < v.price && (!v.saleStart || Date.now()>=Date.parse(v.saleStart)) && (!v.saleEnd || Date.now()<=Date.parse(v.saleEnd)); }
  function comparePrice(v) { return Number.isFinite(v?.compareAt)&&v.compareAt>effPrice(v)?v.compareAt:onSale(v)?v.price:null; }
  function visibleCompare(oldPrice,currentPrice) { return Number.isFinite(oldPrice)&&oldPrice>currentPrice&&fmtMain(oldPrice)!==fmtMain(currentPrice); }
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
    return comparePrice(best);
  }

  function applyBranding() {
    var s = state.config.store;
    if(s.palette?.enabled){if(/^#[0-9a-f]{6}$/i.test(s.palette.accent)) document.body.style.setProperty("--accent",s.palette.accent);if(/^#[0-9a-f]{6}$/i.test(s.palette.secondary))document.body.style.setProperty("--violet",s.palette.secondary);}else{document.body.style.removeProperty("--accent");document.body.style.removeProperty("--violet");}
    document.title = copy(s,"name") + " | " + copy(s,"slogan");
    $("#brandName").textContent = "أولاد فوزي ستور";
    var bt = $("#brandTag"); if (bt) bt.textContent = copy(s,"slogan");
    $("#brandBadge").textContent = s.name.trim().charAt(0);
    window.souqLogo($("#brandBadge"),s.logo);
    $("#drawerBrand").textContent = copy(s,"name");
    window.souqContacts.render($("#storeContacts"),window.souqContacts.store(s));
    $("#footNote").textContent = en("جميع الحقوق محفوظة © ","All rights reserved © ") + copy(s,"name");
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
    return ([p.name,copy(p,"name")].some(n=>n?.toLowerCase().includes(q.toLowerCase()))) || (p.tile && p.tile.toLowerCase().indexOf(q.toLowerCase()) !== -1);
  }

  let favorites=new Set();
  try{const stored=JSON.parse(localStorage.getItem('souq-favorites')||'[]');if(Array.isArray(stored))favorites=new Set(stored.filter(x=>typeof x==='string').slice(0,500));}catch{}
  function favoriteButton(id){
    const on=favorites.has(id);
    return '<button type="button" class="favorite-toggle" data-favorite="'+esc(id)+'" aria-label="'+esc(en('المفضلة','Favorite'))+'" aria-pressed="'+on+'" title="'+esc(en('المفضلة','Favorite'))+'">'+(on?'♥':'♡')+'</button>';
  }
  function visibleProducts(){const cfg=state.config;if(!cfg)return [];const hidden=new Set((cfg.categories||[]).filter(c=>c.visible===false).map(c=>c.id));return (cfg.products||[]).filter(p=>!hidden.has(p.category));}
  function searchSuggestions(){
    const q=$('#searchInput').value.trim().toLowerCase(), box=$('#searchSuggestions');
    const found=q&&document.activeElement===$('#searchInput')?visibleProducts().filter(p=>p.available!==false&&[p.name,copy(p,'name'),p.tile].some(n=>n?.toLowerCase().includes(q))).slice(0,5):[];
    box.hidden=!found.length;box.innerHTML=found.map(p=>'<button type="button" data-suggestion="'+esc(p.id)+'"><span>'+esc(copy(p,'name'))+'</span><bdi>'+esc(minPrice(p)==null?'':fmtMain(minPrice(p)))+'</bdi></button>').join('');
  }
  function cardHtml(p) {
    var mp = minPrice(p);
    var mo = minOrig(p);
    if (!visibleCompare(mo,mp)) mo = null;
    return '<div class="card' + (p.available === false ? " soon" : "") + '" data-id="' + esc(p.id) + '">'
      + '<div class="tile tile-img"><img src="' + esc(prodImg(p)) + '" alt="' + esc(copy(p,"name")) + '" loading="lazy"></div>'
      + '<div class="card-name">' + esc(copy(p,"name")) + "</div>"
      + (mp != null
        ? '<div class="card-price"><span class="p-main">' + fmtMain(mp) + '</span>' + (mo ? '<s class="p-old">' + fmtMain(mo) + "</s>" : "") + '<span class="p-alt">' + fmtAlt(mp) + "</span></div>"
        : "")
      + (mo ? '<span class="badge-sale">خصم ' + Math.round((1 - mp / mo) * 100) + "%</span>" : "")
      + (p.available === false ? '<span class="badge-soon">قريبا</span>' : favoriteButton(p.id)+'<div class="card-cta">اطلب الآن</div>')
      + (p.delivery === "auto" ? '<span class="badge-auto">' + ic("bolt") + ' تسليم فوري</span>' : '<span class="badge-manual">' + ic("chat") + ' تسليم يدوي</span>')
      + "</div>";
  }

  function renderSections() {
    var cfg = state.config;
    var anyVisible = false;
    var html = "";
    var hidden=new Set((cfg.categories||[]).filter(c=>c.visible===false).map(c=>c.id));
    var vis = (cfg.products || []).filter(function (p) { return !hidden.has(p.category)&&matches(p); });
    var autos = vis.filter(function (p) { return p.delivery === "auto"; });
    var manuals = vis.filter(function (p) { return p.delivery !== "auto"; });

    function groupByCat(items) {
      var out = "";
      (cfg.categories || []).forEach(function (c) {
        var catItems = items.filter(function (p) { return p.category === c.id; });
        if (!catItems.length) return;
        out += '<div class="cat-block" id="cat-' + esc(c.id) + '"><div class="sub-head">' + esc(copy(c,"name")) + "</div>" + '<div class="grid">' + catItems.map(cardHtml).join("") + "</div></div>";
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
        + '<div class="sec-head"><span class="sec-title">' + ic("chat") + ' التسليم اليدوي</span><small class="sec-sub">اطلب من رصيدك وتابع الحالة من حسابك</small></div>'
        + groupByCat(manuals) + "</section>";
    }
    observer?.disconnect();
    $("#sections").innerHTML = html;$("#sections").removeAttribute("aria-busy");
    $("#emptyMsg").hidden = anyVisible;
    var bs = $("#bestSec");
    if (bs) bs.hidden = !!state.search || !$("#bestRow").children.length;
    var d = "";
    ((state.config && state.config.categories) || []).filter(c=>c.visible!==false).forEach(function (c) {
      d += '<button type="button" data-cat="' + esc(c.id) + '">' + esc(copy(c,"name")) + "</button>";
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
      return c.visible!==false&&(state.config.products || []).some(function (p) { return p.category === c.id; });
    });
    box.innerHTML = cats.map(function (c, i) {
      var m = catMeta(c.id);
      return '<button class="cat-card' + (i === 0 ? " gold" : "") + '" data-cat="' + esc(c.id) + '">'
        + '<img class="cc-img" src="' + esc(c.image ? imgUrl(c.image) : m.img) + '" alt="' + esc(copy(c,"name")) + '" loading="lazy">'
        + '<span class="cc-shade"></span>'
        + '<span class="cc-ic">' + ic(m.svg) + "</span>"
        + '<span class="cc-txt"><b>' + esc(copy(c,"name")) + "</b>"
        + (m.sub ? "<small>" + m.sub + "</small>" : "")
        + "</span></button>";
    }).join("");
  }
  function renderBest() {
    var sec = $("#bestSec"), row = $("#bestRow");
    if (!sec || !row) return;
    var cfg = state.config;
    var prods = (cfg.products || []).filter(function (p) { return p.available !== false && !(cfg.categories||[]).some(c=>c.id===p.category&&c.visible===false); });
    var best = prods.filter(function (p) { return p.featured; });
    if (!best.length && !cfg.store.featuredControlled) {
      (cfg.categories || []).forEach(function (c) {
        var f = prods.find(function (p) { return p.category === c.id; });
        if (f && best.indexOf(f) === -1) best.push(f);
      });
    }
    best = best.slice(0, 5);
    row.innerHTML = best.map(function (p) {
      var mp = minPrice(p);
      return '<div class="card best-card in" data-id="' + esc(p.id) + '">'
        + '<div class="tile tile-img"><img src="' + esc(prodImg(p)) + '" alt="' + esc(copy(p,"name")) + '" loading="lazy"></div>'
        + '<div class="card-name">' + esc(copy(p,"name")) + "</div>"
        + (mp != null ? '<div class="card-price"><span class="p-main">' + fmtMain(mp) + '</span><span class="p-alt">' + fmtAlt(mp) + "</span></div>" : "")
        + '<span class="bc-avail">' + ic("check") + ' متوفر الآن</span>'
        + favoriteButton(p.id) + '<div class="card-cta">' + ic("cart") + ' أضف للسلة</div>'
        + "</div>";
    }).join("");
    sec.hidden = !!state.search || !best.length || !!cfg.home?.hidden?.includes('featured');
  }
  function transferEquivalents(){
    const box=$("#trEquiv"),v=parseFloat(String($("#trAmount").value).replace(/[^0-9.]/g,""));
    if(!box)return;
    if(!Number.isFinite(v)||v<=0||!state.config){box.hidden=true;box.textContent="";return;}
    const out=[];const sdg=Number(state.config.currencies?.rate);
    if(Number.isFinite(sdg)&&sdg>0)out.push(walletMoney(v*sdg,"SDG"));
    for(const c of curList())if(c&&c.code&&c.code!=="SDG"&&c.code!=="USD"&&Number(c.rate)>0)out.push(walletMoney(v*Number(c.rate),c.code));
    box.hidden=!out.length;box.textContent=out.length?en("يعادل تقريباً: ","About: ")+out.join(" · "):"";
  }
  function renderDrawerBalance(){
    const b=$("#dBalance");if(!b)return;
    if(acct&&acctData&&Number.isFinite(acctData.balance)){b.textContent=walletDisplay(acctData.balance);b.hidden=false;}else{b.hidden=true;b.textContent="";}
  }
  function renderHomeWallet() {
    renderDrawerBalance();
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
  function productFields(product){
    const fields=product.orderFields||[],group=$('#mOrderFields');
    group.hidden=!fields.length;
    group.innerHTML=fields.map((f,i)=>'<label for="m-order-field-'+i+'">'+esc(en(f.label,f.en?.label||f.label))+(f.required?' *':'')+'</label><input id="m-order-field-'+i+'" class="id-input" type="'+esc(f.type)+'" dir="auto" maxlength="250" autocomplete="off" data-order-field="'+esc(f.id)+'"'+(f.required?' required':'')+'>').join('');
  }
  function collectProductFields(){
    const fields={};
    for(const input of $$('#mOrderFields input')){
      const value=input.value.trim();
      let valid=input.checkValidity()&&(!input.required||!!value);
      if(value&&input.type==='tel')valid=valid&&/^\+?[0-9 ().-]+$/.test(value)&&/^\d{7,15}$/.test(value.replace(/\D/g,''));
      if(value&&input.type==='url'){try{const url=new URL(value);valid=valid&&url.protocol==='https:'&&!url.username&&!url.password;}catch{valid=false;}}
      if(!valid){$('#mOrderMsg').textContent=en('أكمل بيانات الطلب بصيغة صحيحة.','Enter valid order details.');$('#mOrderMsg').hidden=false;input.focus();return null;}
      if(value)fields[input.dataset.orderField]=value;
    }
    return fields;
  }
  let productQuote=null, productQuoteSeq=0, productOrderRequest=null;
  const productQuantity=()=>Number($('#mQty').value);
  function resetProductQuote(){productQuote=null;productQuoteSeq++;$('#mCouponResult').hidden=true;$('#mCouponApply').disabled=false;}
  function productTerms(){
    const p=state.product,vi=state.variant,v=p?.variants?.[vi],qty=productQuantity(),stock=variantStock(p,v);
    if(!v||!Number.isSafeInteger(qty)||qty<1||qty>25||(stock!==null&&qty>stock)){toast(en('راجع الكمية المتاحة (١ إلى ٢٥).','Check the available quantity (1 to 25).'));$('#mQty').focus();return null;}
    const ref=p.delivery==='auto'?'':$('#mInput').value.trim();
    if(p.inputLabel&&p.delivery!=='auto'&&p.inputRequired!==false&&!ref){$('#mInput').focus();return null;}
    const fields=collectProductFields();if(!fields)return null;
    const line={productId:p.id,variant:vi,qty,ref,fields},coupon=p.showCoupon===false?'':$('#mCoupon').value.trim().toUpperCase(), currency=state.cur.toUpperCase();
    return {p,v,line,coupon,currency,key:JSON.stringify([line,coupon,currency])};
  }
  async function getProductQuote(t){
    const seq=++productQuoteSeq, owner=acct, button=$('#mCouponApply'),msg=$('#mCouponResult');button.disabled=true;
    msg.textContent=en('جارٍ حساب السعر…','Calculating price…');msg.hidden=false;
    try{
      const data=await walletCall('cart_quote',Object.assign(acctCred(),{currency:t.currency,coupon:t.coupon,lines:[t.line]}));
      if(seq!==productQuoteSeq||acct!==owner||state.product!==t.p)return null;
      if(!data.ok){productQuote=null;msg.textContent=cartError(data.error);return null;}
      productQuote={...data,key:t.key};
      msg.textContent=(t.coupon?en('تم تفعيل الكوبون · ','Coupon applied · '):'')+en('الإجمالي: ','Total: ')+cartMoney(data.quote.total,data.quote);
      renderVariants();return productQuote;
    }catch{if(seq===productQuoteSeq)msg.textContent=cartError();return null;}
    finally{if(seq===productQuoteSeq)button.disabled=false;}
  }
  const acctViews=['wallet','topup','purchases','txns','profile','order','transfer'];
  const scrollRoot=()=>$('#acctModal .modal-card');
  const priorPages=['about.html','usage.html','privacy.html','agents.html','app.html'];
  let navScrollTimer, restoringNav=false, pendingAcctScroll=null, catalogPending=true;
  function saveNavigation(){
    if(restoringNav||catalogPending&&!state.config)return;
    const view=history.state||{};
    if(view.souqLayer==='checkoutReview')return;
    const snap={...view,y:window.scrollY,search:state.search.slice(0,160)};
    if(view.souqLayer==='modal'&&!$('#modal').hidden)snap.scroll=$('#modal .modal-card').scrollTop;
    if(view.souqLayer==='account'&&!$('#acctModal').hidden&&!pendingAcctScroll)snap.scroll=scrollRoot().scrollTop;
    try{history.replaceState(snap,'');}catch{}
  }
  function pushNavigation(view){
    clearTimeout(navScrollTimer);navScrollTimer=null;saveNavigation();
    history.pushState({...view,y:window.scrollY,search:state.search.slice(0,160)},'');
  }
  function scrollCatalog(view){
    if(Number.isFinite(view.y))window.scrollTo({top:view.y,behavior:'instant'});
  }
  function restoreAccountScroll(){
    const pending=pendingAcctScroll;
    if(!pending||$('#acctModal').hidden||history.state?.souqLayer!=='account'||$('#acctView').dataset.view!==pending.view)return;
    if(!acct||acctData){
      pendingAcctScroll=null;scrollRoot().scrollTop=pending.scroll;
      if(pending.focus)$$('#purchasesList [data-open-order]').find(x=>x.dataset.openOrder===pending.focus)?.focus({preventScroll:true});
    }
  }
  function openModal(p, restored, selectedPackage) {
    const vi=selectedPackage===undefined?-1:(p.variants||[]).findIndex(v=>v.name===selectedPackage);
    if(!restored)pushNavigation({souqLayer:'modal',product:p.id,...(vi>=0?{package:selectedPackage}:{})});
    state.product = p; state.variant = Math.max(0,vi);state.stock=null;
    var tile = $("#mTile");
    tile.className = "modal-tile tile-img";
    tile.innerHTML = '<img src="' + esc(prodImg(p)) + '" alt="' + esc(copy(p,"name")) + '">';
    $("#mName").textContent = copy(p,"name");
    $("#mOrderMsg").hidden = true;
    $("#mInput").value = "";$("#mQty").value="1";$("#mCoupon").value="";resetProductQuote();
    $("#mDesc").textContent = copy(p,"desc") || copy(p,"note");
    $("#mDescWrap").hidden = !$("#mDesc").textContent;
    var sim = $("#mSim"), simRow = $("#mSimRow");
    if (sim && simRow && state.config) {
      var sims = (state.config.products || []).filter(function (x) { return x.id !== p.id && x.available !== false && x.category === p.category; }).slice(0, 8);
      if (sims.length) {
        simRow.innerHTML = sims.map(function (x) {
          var mp = minPrice(x);
          return '<button type="button" class="sim-card" data-pid="' + esc(x.id) + '">' + '<img class="sim-img" src="' + esc(prodImg(x)) + '" alt="">' + '<b>' + esc(copy(x,"name")) + '</b>' + (mp != null ? '<small>' + fmtMain(mp) + "</small>" : "") + "</button>";
        }).join("");
        sim.hidden = false;
      } else sim.hidden = true;
    }
    $("#modal .modal-card").scrollTop = 0;
    state.stock = null;
    var hasInput = p.delivery !== "auto" && !!(p.inputLabel && p.inputLabel.trim());
    $("#mInput").type = p.inputType === "url" ? "url" : p.inputType === "tel" ? "tel" : "text";
    $("#mAddCart").hidden = !(p.variants || []).length;
    $("#mInputWrap").hidden = !hasInput;
    productFields(p);
    $("#mCouponBox").hidden=p.showCoupon===false;
    window.souqContacts.render($("#productContacts"),p.contacts);
    if (hasInput) { $("#mInputLabel").textContent = copy(p,"inputLabel"); $("#mInput").value = ""; $("#mInput").placeholder = copy(p,"inputLabel"); }
    renderVariants();
    updateBuyBtn();
    $("#modal").hidden = false;
    document.body.style.overflow = "hidden";
    if (p.delivery === "auto" || p.variants?.some(v=>Number.isSafeInteger(v.manualLimit))) {
      walletCall("stock", {productId:p.id}).then(function (res) {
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
      var ep = effPrice(v), compare=comparePrice(v);
      html += '<button class="variant chip' + (i === state.variant ? " sel" : "") + (stock === 0 ? " out" : "") + '" data-i="' + i + '">'
        + '<span class="v-line1">' + esc(copy(v,"name")) + "</span>"
        + (stock !== null&&(stock===0||p.showStock!==false) ? '<span class="v-stock">' + (stock > 0 ? "متبقي " + stock : "نفد") + "</span>" : "")
        + '<span class="v-price2">' + fmtMain(ep) + (visibleCompare(compare,ep) ? ' <s>' + fmtMain(compare) + "</s>" : "") + "</span></button>";
    });
    $("#mVariants").innerHTML = html;
    const add=$("#mAddCart");add.disabled=variantStock(p,p.variants?.[state.variant])===0;add.textContent=T(add.disabled?"نفد المخزون حاليا":"أضف للسلة");
    var v = (p.variants || [])[state.variant];
    if (v) {
      const qty=productQuantity()||1, ep=effPrice(v)*qty, quoted=productQuote?.quote, compare=comparePrice(v);
      const shown=quoted?quoted.total/100:ep, was=compare==null?null:compare*qty;
      $("#mPriceMain").textContent = fmtMain(shown);
      $("#mPriceOld").hidden = !visibleCompare(was,shown);
      $("#mPriceOld").textContent = $("#mPriceOld").hidden ? '' : fmtMain(was);
      var stock = variantStock(p, v);
      var stockEl = $("#mStock");
      const available=(p.delivery==='auto'&&stock!==null)?(stock===0?en('نفد مؤقتاً','Temporarily out of stock'):p.showStock!==false?en('متوفر في المخزون (','In stock (')+stock+')':''):'';
      const balance=acctData?en('رصيدك: ','Your balance: ')+fmtMain(acctData.balance):'';
      stockEl.hidden=!(available||balance);stockEl.textContent=[available,balance].filter(Boolean).join(' · ');
      stockEl.className='m-stock '+(stock===0?'out':'in');
    }
    updateBuyBtn();
  }
  function curName() {
    if (state.cur === "usd") return "دولار";
    if (state.cur === "sdg") return "جنيه سوداني";
    var f = curList().filter(function (x) { return x.code === state.cur; })[0];
    return f ? f.name : state.cur;
  }
  function drawerState(open){
    for(const id of ['menuBtn','bnCats']){
      const el=$('#'+id);el.setAttribute('aria-expanded',String(open));el.setAttribute('aria-controls','drawer');
    }
  }
  function backMotion(el){
    el?.getAnimations().filter(a=>a.id==="store-back").forEach(a=>a.cancel());
    if(!el||!matchMedia('(prefers-reduced-motion:no-preference)').matches)return;
    const side=document.documentElement.dir==='rtl'?-1:1;
    el.animate([{opacity:.72,translate:(side*8)+'px 0'},{opacity:1,translate:'0 0'}],{duration:165,easing:'ease-out'}).id='store-back';
  }
  function hideLayers() {
    closeReview();
    drawerState(false);
    $("#cartDrawer").hidden = true; $("#drawer").hidden = true; $("#drawerOverlay").hidden = true;
    $("#modal").hidden = true; state.product = null; document.body.style.overflow = "";
  }
  function closeModal() { if(history.state?.souqLayer==='modal'){saveNavigation();history.back();}else hideLayers(); }
  function openDrawer(restored) {
    if(!restored)pushNavigation({souqLayer:"drawer"});
    closeAcct(); hideLayers(); $("#codeModal").hidden=true;
    $("#drawer").hidden = false; $("#drawerOverlay").hidden = false;drawerState(true);
    $("#drawerClose").focus({preventScroll:true});

  }

  /* ---------- cart ---------- */
  var cartQuote=null, cartBusy=false, cartRequest=null, cartRevision=0;
  function saveCart() { localStorage.setItem("cart", JSON.stringify(state.cart.map(({fields,...line})=>({...line,...(Object.keys(fields||{}).length?{restoreFields:true}:{})})))); renderCartBadge(); }
  function renderCartBadge() {
    var n=state.cart.reduce((sum,x)=>sum+(x.qty||1),0);$("#cartCount").hidden=n===0;$("#cartCount").textContent=n;
  }
  function invalidateCart(){cartRevision++;if(!cartRequest)cartQuote=null;$("#cartDiscount").hidden=!cartQuote;}
  function cartItem(it){var p=(state.config?.products||[]).find(x=>x.id===it.pid), vi=p?.variants?.findIndex(v=>v.name===it.vname);return p && vi>=0 && p.available!==false && !state.config.categories?.some(c=>c.id===p.category&&c.visible===false) ? {p,vi,v:p.variants[vi]}:null;}
  function cartMoney(units, quote){var code=quote.currency;return (units/100*quote.rate).toLocaleString('en-US',{maximumFractionDigits:2})+' '+code;}
  function renderCart(){
    if(!state.config)return;
    var total=0,invalid=false;
    $("#cartItems").innerHTML=state.cart.map((it,i)=>{
      var found=cartItem(it), qty=it.qty||1; if(it.restoreFields)invalid=true; if(found)total+=Math.round(effPrice(found.v)*100)*qty;else invalid=true;
      return '<div class="cart-item"><div class="ci-info"><b>'+esc(found?copy(found.p,"name"):T(it.name))+'</b><small>'+esc(found?copy(found.v,"name"):T(it.vname))+(it.ref?' · <bdi>'+esc(it.ref)+'</bdi>':'')+'</small>'+(it.restoreFields?'<small>'+esc(en('أعد إضافة هذا المنتج لإدخال بيانات الطلب.','Re-add this product to enter your order details.'))+'</small>':'')+'<label>الكمية <input class="id-input ci-qty" type="number" min="1" max="25" value="'+esc(qty)+'" data-i="'+i+'"></label></div><span class="ci-price">'+(found?fmtMain(effPrice(found.v)*qty):'غير متاح')+'</span><button class="ci-del" data-i="'+i+'" aria-label="حذف">✕</button></div>';
    }).join('')||'<p class="cart-empty">السلة فارغة حاليا.</p>';
    $("#cartTotal").textContent=cartQuote?cartMoney(cartQuote.quote.total,cartQuote.quote):state.cart.length?fmtMain(total/100):'—';

    $("#cartQuote").disabled=cartBusy||!!cartRequest||invalid||!state.cart.length;
    $("#cartPay").disabled=cartBusy||invalid||!state.cart.length;
    $("#cartCoupon").disabled=cartBusy||!!cartRequest;
    $("#currencySelect").disabled=cartBusy||!!cartRequest;
    $("#cartDiscount").hidden=!cartQuote;
    if(cartQuote){var q=cartQuote.quote;$("#cartDiscount").textContent=en('قبل الخصم: ','Subtotal: ')+cartMoney(q.subtotal,q)+en(' · الخصم: ',' · Discount: ')+cartMoney(q.discount,q)+(q.promotional?en(' · من المكافآت: ',' · Reward credit: ')+cartMoney(q.promotional,q)+en(' · من الرصيد المدفوع: ',' · Paid balance: ')+cartMoney(q.paid,q):'');}
    $$("#cartItems button,#cartItems input").forEach(el=>{el.disabled=cartBusy||!!cartRequest;});
  }
  function cartError(code){return ({auth:'سجل الدخول لإتمام الطلب.',ref:'أكمل بيانات الطلب.',order_fields:en('بيانات الطلب ناقصة أو تغيّرت. احذف المنتج من السلة وأضفه بالبيانات المطلوبة.','Order details are missing or changed. Remove and re-add the product with the required data.'),nostock:'الكمية غير متاحة. راجع السلة.',coupon:'الكوبون غير صالح لهذا الطلب.',coupon_limit:'بلغ الكوبون حد الاستخدام.',price_changed:'السعر أو المخزون تغير. احسب الإجمالي من جديد.',balance:'رصيدك لا يكفي.',cart:'راجع المنتجات والكميات.'})[code]||'تعذر تأكيد النتيجة. راجع مشترياتك قبل إعادة المحاولة.';}
  let checkoutReview=null;
  const reviewBackground=()=>Array.from(document.body.children).filter(node=>!node.matches('.site-head,#bnav,#checkoutReview,#toast,#storeStatus,script'));
  function reviewRow(label,value){return '<div><dt>'+esc(label)+'</dt><dd><bdi data-no-translate>'+esc(value)+'</bdi></dd></div>';}
  function closeReview(restore=false){
    if(!checkoutReview)return;
    const review=checkoutReview;checkoutReview=null;$('#checkoutReview').hidden=true;for(const node of review.background)node.inert=false;$('#checkoutReviewDetails').replaceChildren();$('#checkoutReviewError').hidden=true;
    if(restore)review.focus?.focus({preventScroll:true});
    else if(history.state?.souqLayer==='checkoutReview')history.replaceState(review.origin,'');
  }
  function reviewError(text){const el=$('#checkoutReviewError');el.textContent=text;el.hidden=false;}
  function reviewBusy(busy){
    const page=$('#checkoutReview');page.setAttribute('aria-busy',String(busy));
    $('#checkoutReviewGo').disabled=busy;$('#checkoutReviewBack').disabled=busy;$('#checkoutReviewCancel').disabled=busy;
    $('#checkoutReviewGo').textContent=busy?en('جارٍ تأكيد الطلب…','Confirming order…'):en('تأكيد الطلب','Confirm order');
  }
  function openReview({items,total,paid,currency,rate,submit}){
    if(checkoutReview)return;
    const background=reviewBackground().filter(node=>!node.inert);
    checkoutReview={origin:history.state,focus:document.activeElement,submit,background};
    for(const node of background)node.inert=true;
    pushNavigation({souqLayer:'checkoutReview',parent:{souqLayer:checkoutReview.origin?.souqLayer,product:checkoutReview.origin?.product,scroll:$('#modal').hidden?undefined:$('#modal .modal-card').scrollTop}});
    checkoutReview.origin={...checkoutReview.origin,y:window.scrollY,search:state.search.slice(0,160)};
    const page=$('#checkoutReview');
    $('#checkoutReviewTitle').innerHTML=ic('receipt')+esc(en('مراجعة الطلب','Review order'));
    $('#checkoutReviewBack').textContent=en('الرجوع لتعديل الطلب','Back to edit order');$('#checkoutReviewCancel').textContent=en('إلغاء','Cancel');
    $('#checkoutReviewHint').textContent=en('لن يُخصم أي مبلغ قبل تأكيد الطلب.','Nothing is charged until you confirm the order.');
    const money=cents=>walletMoney(cents/100*rate,currency);
    const priceLabel=items.length===1?en('سعر الطلب','Order price'):en('إجمالي البند','Line total');
    const cards=items.map(({p,v,qty,ref,fields,amount})=>{
      let extra=ref?reviewRow(copy(p,'inputLabel')||en('بيانات اللاعب / الطلب','Player / order details'),ref):'';
      for(const f of (p.orderFields||[]))if(fields&&Object.hasOwn(fields,f.id))extra+=reviewRow(en(f.label,f.en?.label||f.label),fields[f.id]);
      return '<section class="od-surface checkout-item"><h3>'+ic('gift')+esc(copy(p,'name'))+'</h3><dl class="od-data">'+reviewRow(en('الباقة','Package'),copy(v,'name'))+(qty>1?reviewRow(en('الكمية','Quantity'),qty):'')+extra+reviewRow(priceLabel,money(amount))+'</dl></section>';
    }).join('');
    const method=paid===total?en('رصيد المحفظة','Wallet balance'):paid===0?en('رصيد المكافآت','Rewards credit'):en('المحفظة + رصيد المكافآت','Wallet + rewards credit');
    const totals=reviewRow(en('طريقة الدفع','Payment method'),method)+reviewRow(en('إجمالي الطلب','Order total'),money(total))+(paid<total?reviewRow(en('المخصوم من الرصيد المدفوع','Charged to paid wallet balance'),money(paid)):'');
    $('#checkoutReviewDetails').innerHTML=cards+'<section class="od-surface checkout-item"><h3>'+ic('card')+esc(en('ملخص الدفع','Payment summary'))+'</h3><dl class="od-data">'+totals+'</dl></section>';
    $('#checkoutReviewError').hidden=true;reviewBusy(false);page.hidden=false;page.scrollTop=0;$('#checkoutReviewTitle').focus({preventScroll:true});
  }
  function storeConfirm(title,text,action){
    const d=$('#storeConfirm');if(d.open)return Promise.resolve(false);
    const focus=document.activeElement;d.returnValue='';
    $('#storeConfirmTitle').textContent=title;$('#storeConfirmText').textContent=text;
    $('#storeConfirmCancel').textContent=en('إلغاء','Cancel');$('#storeConfirmGo').textContent=action||en('تأكيد','Confirm');
    return new Promise(resolve=>{
      d.addEventListener('close',()=>{focus?.focus({preventScroll:true});resolve(d.returnValue==='confirm');},{once:true});
      d.showModal();
    });
  }
  async function cartRun(pay,approved=false,autoReview=false){
    if(cartBusy)return;
    var msg=$("#cartMsg");msg.hidden=true;
    if(!acct){closeAll();openAcct();return;}
    if(pay&&!cartQuote)return cartRun(false,false,true);
    var lines=state.cart.map(it=>{var found=cartItem(it);return {productId:it.pid,variant:found?.vi,qty:it.qty||1,ref:it.ref,fields:it.fields};});
    var body=Object.assign(acctCred(),{lines,currency:state.cur.toUpperCase(),coupon:$("#cartCoupon").value.trim()});
    var rev=cartRevision;
    if(pay){
      const owner=acct,quote=cartQuote;
      if(!approved){
        const items=state.cart.map((it,i)=>({...cartItem(it),...lines[i],amount:quote.quote.lines[i]?.total}));
        if(items.some(it=>!it.p||!it.v||!Number.isFinite(it.amount)))return;
        openReview({items,total:quote.quote.total,paid:quote.quote.paid,currency:quote.quote.currency,rate:quote.quote.rate,submit:()=>{
          if(acct!==owner||cartBusy||cartRevision!==rev||cartQuote!==quote||$('#cartDrawer').hidden){reviewError(en('تغيرت السلة. ارجع وراجع السعر مرة أخرى.','Your cart changed. Go back and review the price again.'));return;}
          return cartRun(true,true);
        }});return;
      }
      cartRequest ||= {id:crypto.randomUUID(),stamp:cartQuote.stamp};body.requestId=cartRequest.id;body.stamp=cartRequest.stamp;
    }

    cartBusy=true;const active=$(pay?"#cartPay":"#cartQuote"), previous=active.textContent;
    active.setAttribute("aria-busy","true");active.textContent=pay?en('جارٍ تأكيد الطلب…','Confirming order…'):en('جارٍ حساب السعر…','Calculating total…');renderCart();
    return walletCall(pay?'cart_checkout':'cart_quote',body).then(res=>{
      if(!res.ok){if(['auth','ref','order_fields','nostock','coupon','coupon_limit','price_changed','balance','cart','fields'].includes(res.error)){cartRequest=null;invalidateCart();}msg.textContent=cartError(res.error);msg.hidden=false;if(pay&&checkoutReview)reviewError(msg.textContent);return;}
      if(pay){cartRequest=null;cartQuote=null;state.cart=[];saveCart();hideLayers();history.replaceState(null,'');openAcct('purchases');showOrderConfirmation(res.ids);}
      else if(rev===cartRevision){cartQuote=res;if(body.coupon){msg.textContent=en('تم تفعيل الكوبون','Coupon applied');msg.hidden=false;$('#toast').hidden=true;}$("#storeStatus").textContent=en("تم حساب السعر النهائي","Final total calculated");}
    }).catch(()=>{msg.textContent=cartError();msg.hidden=false;if(pay&&checkoutReview)reviewError(msg.textContent);}).finally(()=>{cartBusy=false;active.textContent=previous;active.removeAttribute("aria-busy");renderCart();if(autoReview&&cartQuote&&rev===cartRevision&&!$("#cartDrawer").hidden)cartRun(true);});
  }
  function addCart(){
    if(cartBusy||cartRequest)return;
    const terms=productTerms();if(!terms)return;
    const {p,v,line:{ref,fields,qty},coupon}=terms, previousCoupon=$('#cartCoupon').value;
    if(coupon&&previousCoupon&&previousCoupon.trim().toUpperCase()!==coupon){toast(en('في السلة كوبون مختلف. أزله أو عدّله أولاً.','Your cart has a different coupon. Remove or change it first.'));return;}
    var item=state.cart.find(it=>!it.restoreFields&&it.pid===p.id&&it.vname===v.name&&it.ref===ref&&JSON.stringify(it.fields||{})===JSON.stringify(fields)),before=item?(item.qty||1):0;
    const stock=variantStock(p,v);
    if(before+qty>25||(!item&&state.cart.length>=20)||(stock!==null&&before+qty>stock)){toast(en('بلغت الحد المسموح في السلة','Cart or stock limit reached'));return;}
    if(item)item.qty=before+qty;else{item={pid:p.id,name:p.name,vname:v.name,ref,fields,qty};state.cart.push(item);}
    if(coupon)$('#cartCoupon').value=coupon;
    saveCart();invalidateCart();renderCart();
    const revision=cartRevision;
    toast(en('أضيف إلى السلة','Added to cart'),()=>{
      const index=state.cart.indexOf(item);
      if(cartBusy||cartRequest||revision!==cartRevision||index<0){toast(en('السلة تغيّرت، راجعها للتعديل','The cart changed. Open it to make changes.'));return;}
      if(before)item.qty=before;else state.cart.splice(index,1);
      $("#cartCoupon").value=previousCoupon;saveCart();invalidateCart();renderCart();toast(en('تم التراجع عن الإضافة','Addition undone'));
    });
    animateCartAdd();return true;
  }
  function animateCartAdd(){
    if(!matchMedia('(prefers-reduced-motion:no-preference)').matches)return;
    const source=$('#mTile img'),target=$('#cartBtn'),box=source?.getBoundingClientRect(),end=target.getBoundingClientRect();
    if(!box?.width||!source.complete||!source.naturalWidth)return;
    const x=Math.max(26,Math.min(innerWidth-26,box.left+box.width/2)),y=Math.max(26,Math.min(innerHeight-26,box.top+box.height/2));
    const fly=source.cloneNode();fly.alt='';fly.setAttribute('aria-hidden','true');fly.className='cart-fly';fly.style.left=x+'px';fly.style.top=y+'px';document.body.append(fly);
    const dx=end.left+end.width/2-x,dy=end.top+end.height/2-y;
    fly.animate([{transform:'translate(-50%,-50%) scale(1)',opacity:.95},{transform:`translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.3)`,opacity:.35}],{duration:225,easing:'cubic-bezier(.2,.7,.4,1)'}).finished.then(()=>fly.remove(),()=>fly.remove());
  }
  function openCart(restored=false) {
    closeReview();if(!$("#cartDrawer").hidden)return;
    if(restored!==true)pushNavigation({souqLayer:'cart'});
    closeAcct();hideLayers();$("#codeModal").hidden=true;
    renderCart();$("#cartDrawer").hidden=false;$("#drawerOverlay").hidden=false;
  }
  function closeAll() {
    const view=history.state||{};
    if(view.fromPage)history.back();
    else if(view.souqLayer&&!view.direct){saveNavigation();history.back();}
    else{hideLayers();closeAcct();history.replaceState({y:window.scrollY,search:state.search},'',location.pathname);}
  }

  let undoAdd=null;
  function toast(msg,undo) {
    const t=$("#toast"),btn=$("#toastUndo");
    $("#toastLabel").textContent=T(msg);t.hidden=false;
    undoAdd=undo||null;btn.hidden=!undoAdd;
    btn.textContent=en('تراجع','Undo');
    $("#storeStatus").textContent=T(msg)+(undoAdd?en(' يمكنك التراجع.',' Undo available.'):'');
    clearTimeout(t._h);
    t._h=setTimeout(()=>{undoAdd=null;t.hidden=true;$("#storeStatus").textContent="";},undo?5000:2200);
  }

  /* ---------- currency ---------- */
  function renderCurToggle() {
    var box=$("#currencySelect");if(!box||!state.config)return;
    var entries=[{code:'usd',name:'$'},{code:'sdg',name:'ج.س'}].concat(curList().filter(c=>Number.isFinite(c.rate)&&c.rate>0));
    if(!entries.some(x=>x.code===state.cur))state.cur='usd';
    box.innerHTML=entries.map(x=>'<option value="'+esc(x.code)+'">'+esc(x.code.toUpperCase()+' · '+T(x.name))+'</option>').join('');box.value=state.cur;
    $("#walletCurrency").innerHTML=box.innerHTML;$("#walletCurrency").value=state.cur;
    var tp = $("#topupCur");
    if (tp) {
      var keep = tp.value;
      tp.innerHTML = '<option value="SDG">ج.س</option><option value="USD">$</option>' + curList().map(function (c) { return '<option value="' + c.code + '">' + c.code + '</option>'; }).join("");
      tp.value = keep && tp.querySelector('option[value="' + keep + '"]') ? keep : "SDG";
    }
  }
  function setCur(cur) {
    closeReview();resetProductQuote();
    state.cur = cur;
    localStorage.setItem("cur", cur);
    if (!state.config) return;
    $("#currencySelect").value=cur;$("#walletCurrency").value=cur;
    invalidateCart();
    renderSections();
    renderBest();
    if (state.product) renderVariants();
    renderCart();
    if (acctData) renderAccount(); else renderHomeWallet();
    searchSuggestions();
    if(matchMedia('(prefers-reduced-motion:no-preference)').matches){
      for(const target of ['#sections','#bestRow','#purchasesList','#txnList','#wStats','#acctBalance','#mPriceMain','#cartTotal']){
        const el=$(target);if(el?.getClientRects().length)el.animate([{opacity:.7},{opacity:1}],{duration:170,easing:'ease-out'});
      }
    }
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
    if(h?.cover && (/^https:\/\//.test(h.cover)||/^assets\//.test(h.cover)))return [{...(slides[0]||DEFAULT_HERO[0]),image:h.cover}];
    return Array.isArray(h?.slides)?slides:DEFAULT_HERO;
  }
  function renderHero() {
    var box = $("#slider");
    if (!box) return;
    const slides=heroSlides();
    box.closest('#homeHero').hidden=!slides.length||!!state.config.home?.hidden?.includes('hero');
    box.innerHTML = slides.map(function (s, i) {
      return '<div class="slide' + (i === 0 ? " on" : "") + '">'
        + '<div class="slide-shade"></div>'
        + '<div class="slide-content"><h2>' + esc(copy(s,"title")) + "</h2>"
        + (s.sub ? "<p>" + esc(copy(s,"sub")) + "</p>" : "")
        + '<a class="hero-cta" href="#">' + esc(copy(s,"cta") || T("تسوق الآن")) + "</a></div></div>";
    }).join("");
    [...box.children].forEach((slide,i)=>{const src=slides[i].image?imgUrl(slides[i].image):DEFAULT_HERO[i % DEFAULT_HERO.length].image;slide.style.backgroundImage='url('+JSON.stringify(src)+')';});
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
    slideTimer = $$("#slider .slide").length>1?setInterval(function () { heroGo(slideI + 1); }, 4500):null;
  }
  function initSlider() {
    var slides = $$("#slider .slide");
    var dots = $("#dots");
    if (!dots) return;
    if (!slides.length) { dots.innerHTML = ""; heroAuto(); return; }
    dots.innerHTML = slides.map(function (_, i) { return '<i data-i="' + i + '"></i>'; }).join("");
    heroGo(0);
    heroAuto();
  }

  /* ---------- config ---------- */
  const homeNodes={hero:'#homeHero',categories:'#catCards',featured:'#bestSec',wallet:'#homeWallet',features:'#homeFeatures'};
  function renderHomeContent(){
    const cfg=state.config.home||{}, parent=$('#sections').parentElement;
    const note=$('#homeAnnouncement'),catalog=$('#sections');
    parent.insertBefore(note,catalog);
    let firstBlock=null;
    const blocks=Array.isArray(cfg.order)?cfg.order:Object.keys(homeNodes);
    for(const key of blocks){
      if(!Object.hasOwn(homeNodes,key))continue;
      const node=$(homeNodes[key]);
      if(key!=='featured')node.hidden=!!cfg.hidden?.includes(key)||(key==='hero'&&!heroSlides().length);
      if(key==='features'&&blocks.at(-1)==='features')continue;
      parent.insertBefore(node,note);
      firstBlock ||= node;
    }
    const text=(key,fallback='')=>{const entry=cfg.copy?.[key];return en(entry?.ar||fallback,entry?.en||entry?.ar||T(fallback));};
    $('#homeBestTitle').textContent=text('bestTitle','الأكثر مبيعاً');
    const features=$('#homeFeatures');
    if(blocks.at(-1)==='features')parent.insertBefore(features,$('#homeFooter'));
    const banner=text('bannerNote'),kind=cfg.notice?.kind;
    note.replaceChildren();note.hidden=!banner||cfg.notice?.visible===false;
    note.dataset.kind=kind||'';
    if(kind&&firstBlock)parent.insertBefore(note,firstBlock);
    const kinds={announcement:['إعلان','Announcement'],contest:['مسابقة','Contest'],warning:['تنبيه','Notice']};
    if(banner&&kind&&Object.hasOwn(kinds,kind)){
      const badge=document.createElement('strong');badge.className='site-notice-badge';badge.textContent=en(...kinds[kind]);note.append(badge);
    }
    if(banner)note.append(document.createTextNode(banner));
    const footer=text('footerNote');if(footer)$('#footNote').textContent=footer;
    const fallback=[['دفع آمن ومضمون','حماية كاملة لكل عملية 100%'],['تسليم فوري ومضمون','طلبك يوصل في دقائق'],['دعم محلي متميز','تابع حالة طلبك من حسابك']];
    $$('#homeFeatures .feat-box').forEach((item,i)=>{item.querySelector('b').textContent=text('feat'+(i+1)+'Title',fallback[i][0]);item.querySelector('small').textContent=text('feat'+(i+1)+'Text',fallback[i][1]);});
  }
  function applyConfig(cfg) {
    state.config = cfg;
    if(!authPending)authCopy();
    applyBranding();
    window.souqSideMenu($("#drawer .drawer-list"),cfg.sideMenu,cfg.agentProgram?.directoryVisible===false);
    $("#agentRecruitment").hidden=cfg.agentProgram?.recruiting!==true;
    renderCurToggle();
    renderHero();
    renderSections();
    renderCatCards();
    renderBest();
    renderHomeContent();
    searchSuggestions();
    renderHomeWallet();
    renderCartBadge();
    renderCart();
    if(acctData)renderAccount();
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
      method: "POST",cache:'no-store',
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json(); });
  }

  let refreshVersion=0,balanceMotion=0;
  function refreshAccount() {
    if (!acct) return Promise.resolve();
    const version=++refreshVersion, owner=acct;
    return walletCall("login", acctCred()).then(function (res) {
      if(owner!==acct||version!==refreshVersion)return;
      if (res.ok) {
        const previous=acctData;acctData=res.account;renderAccount();if(state.product)renderVariants();else updateBuyBtn();
        showAccountChanges(previous,acctData);
        return true;
      } else if (res.error === "auth") { logout(); }
    }).catch(function () {});
  }
  function showAccountChanges(previous,current){
    if(!previous?.acctNo||previous.acctNo!==current.acctNo||$('#acctModal').hidden)return;
    const balance=$('#acctBalance'), reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
    if(previous.balance!==current.balance&&Number.isFinite(previous.balance)&&Number.isFinite(current.balance)&&balance.getClientRects().length&&!reduced){
      const token=++balanceMotion,from=previous.balance,to=current.balance,cur=state.cur,start=performance.now();
      const step=now=>{if(token!==balanceMotion||cur!==state.cur||acctData!==current||$('#acctModal').hidden)return;
        const ratio=Math.min(1,(now-start)/230);balance.textContent=walletDisplay(from+(to-from)*(1-(1-ratio)**2));if(ratio<1)requestAnimationFrame(step);};
      requestAnimationFrame(step);
    }
    const oldRows=new Set((previous.rewards?.pointsLog||[]).map(x=>x.order+'|'+x.at));
    const earned=(current.rewards?.pointsLog||[]).filter(x=>x.kind==='earned'&&!oldRows.has(x.order+'|'+x.at)).reduce((t,x)=>t+(Number(x.amount)||0),0);
    if(earned>0){const el=$('#rewardEarned');el.hidden=false;el.textContent=en('نقاط مكتسبة: +','Points earned: +')+earned;
      if(!reduced)el.animate([{opacity:.5,translate:'0 5px'},{opacity:1,translate:'0 0'}],{duration:200});}
  }

  function payMethods() {
    var cfg = state.config;
    var list = Array.isArray(cfg.paymentMethods) ? cfg.paymentMethods : [];
    var out = list.filter(function (m) { return m && m.enabled && (m.number || m.link); });
    if (!list.length && cfg.store.bankak) out = [{ name: "بنكك", number: cfg.store.bankak, holder: "" }];
    return out;
  }

  var selMethod = 0;

  function renderPayMethods() {
    var ms = payMethods();
    if (selMethod >= ms.length) selMethod = 0;
    var box = $("#tpMethods");
    box.innerHTML = ms.length > 1 ? ms.map(function (m, i) {
      return '<button type="button" class="tp-chip' + (i === selMethod ? " on" : "") + '" data-i="' + i + '">' + esc(copy(m,"name")) + "</button>";
    }).join("") : "";
    var warn = copy(state.config.store,"topupWarning").trim();
    var warnEl = $("#topupWarn");
    warnEl.hidden = !warn;
    if (warn) { warnEl.innerHTML = ic("warn") + " <span></span>"; warnEl.querySelector("span").textContent = warn; }
    var m = ms[selMethod];
    renderProofMode(m);

    var card = $("#payCard");
    card.hidden = !m;
    var link=$("#tpMethodLink"), detail=$("#tpDetail"), lbl=$("#tpDetailLabel");
    link.hidden=true;if(m?.link){try{var url=new URL(m.link);if(url.protocol==='https:'){link.href=url.href;link.hidden=false;}}catch{}}
    $("#tpDetailWrap").hidden=!m?.detailLabel;lbl.textContent=copy(m,"detailLabel")+(m?.detailRequired?en(" (إلزامي)"," (required)"):"");detail.type=m?.detailType==='url'?'url':m?.detailType==='tel'?'tel':'text';
    if(detail.dataset.method!==(m?.id||m?.name||'')){detail.value='';detail.dataset.method=m?.id||m?.name||'';}
    const fields=$("#tpFields"), defs=m?.fields||[], key=JSON.stringify([m?.id||m?.name,defs]);
    if(fields.dataset.method!==key){
      fields.dataset.method=key;fields.replaceChildren();
      for(const def of defs){const l=document.createElement('label'), span=document.createElement('span'), input=document.createElement('input');l.className='admin-label';span.textContent=copy(def,'label')+(def.required?en(' (إلزامي)',' (required)'):'');input.className='id-input topup-field';input.dataset.field=def.id;input.type=['url','tel'].includes(def.type)?def.type:'text';input.maxLength=200;input.required=def.required===true;l.append(span,input);fields.append(l);}
    }
    fields.hidden=!defs.length;
    $("#topupGo").disabled=!m;
    if (m) {
      $("#pcName").textContent = copy(m,"name");
      $("#pcNumber").textContent = m.number || "—";
      $("#pcHolderWrap").hidden = !(m.holder && m.holder.trim());
      $("#pcHolder").textContent = m.holder || "";
    }
    $("#bankakNote").textContent = "حول المبلغ ثم سجل طلبك هنا — يُضاف رصيدك بعد تأكيد التحويل.";
  }

  function renderRewards(r){
    var box=$("#rewardsBox");if(!box)return;
    $("#rewardEarned").hidden=true;
    box.hidden=!(r.points||r.welcome?.amount||r.loyaltyCredit||r.min);
    $("#rewardsBalance").textContent=en('النقاط: ','Points: ')+(r.points||0)+(r.welcome?.amount?en(' · ترحيب: ',' · Welcome credit: ')+fmtMain(r.welcome.amount)+en(' (حتى ',' (until ')+r.welcome.expires.slice(0,10)+')':'')+(r.loyaltyCredit?en(' · مكافآت للشراء: ',' · Reward credit: ')+fmtMain(r.loyaltyCredit):'');
    $("#redeemPoints").hidden=!(r.min>0);$("#redeemPoints").disabled=$("#redeemPoints").hasAttribute("aria-busy")||(r.points||0)<r.min;
    if(!$("#redeemPoints").hasAttribute("aria-busy"))$("#redeemPoints").textContent=en('استبدال ','Redeem ')+(r.min||0)+en(' نقطة مقابل ',' points for ')+fmtMain((r.min||0)*(r.value||0));
    $("#pointsLog").innerHTML=(r.pointsLog||[]).map(x=>'<p class="modal-note">'+esc(x.amount)+' · '+esc(x.kind==='earned'?'مكتسب':'استبدال')+' · '+esc(x.order||'')+' · '+esc(x.at.slice(0,10))+'</p>').join('');
  }
  function walletMoney(n,code){
    if(!Number.isFinite(n))return '—';
    const v=n.toLocaleString('en-US',{maximumFractionDigits:2});
    if(code==='USD')return '$'+v;
    if(code==='SDG')return v+en(' ج.س',' SDG');
    return v+' '+code;
  }
  function walletDisplay(usd){
    const code=state.cur.toUpperCase();
    const fx=state.cur==='usd'?1:state.cur==='sdg'?state.config?.currencies?.rate:curList().find(c=>c.code===state.cur)?.rate;
    return Number.isFinite(fx)&&fx>0?walletMoney(usd*fx,code):walletMoney(usd,'USD');
  }
  const moneyText=s=>'<bdi>'+esc(s)+'</bdi>';
  const orderStates=()=>({new:en('تم إنشاء الطلب','Order placed'),review:en('قيد المراجعة','In review'),progress:en('جاري التنفيذ','In progress'),complete:en('تم التسليم','Delivered'),cancelled:en('ملغي','Canceled'),failed:en('فشل التسليم','Delivery failed')});
  let orderSelection=null, orderMarkup='';
  const orderDate=(value,brief=false)=>{
    const d=new Date(value);if(!value||!Number.isFinite(d.getTime()))return '';
    return new Intl.DateTimeFormat(window.souqIsEnglish?'en':'ar',brief?{timeStyle:'short'}:{dateStyle:'medium',timeStyle:'short'}).format(d);
  };
  function receiptAmount(p,usd){return Number.isFinite(usd)?walletMoney(p.currency&&Number.isFinite(p.fx)&&p.fx>0?usd*p.fx:usd,p.currency&&Number.isFinite(p.fx)&&p.fx>0?p.currency:'USD'):'';}
  async function copyOrderText(value){
    if(navigator.clipboard?.writeText){try{await navigator.clipboard.writeText(value);return true;}catch{}}
    const active=document.activeElement, area=document.createElement('textarea');
    area.value=value;area.readOnly=true;area.className='od-clipboard-fallback';
    $('#panelOrder').append(area);
    try{area.focus({preventScroll:true});area.select();area.setSelectionRange(0,value.length);return document.execCommand('copy');}
    catch{return false;}
    finally{area.remove();active?.focus({preventScroll:true});}
  }
  function originalPackage(order){
    if(!order?.variant||!state.config)return null;
    const products=state.config.products||[], nameMatch=p=>p.name===order.product;
    const matches=(order.productId?products.filter(p=>p.id===order.productId):products.filter(nameMatch));
    const p=matches.length===1?matches[0]:null;
    if(!p||p.available===false||state.config.categories?.some(c=>c.id===p.category&&c.visible===false))return null;
    return (p.variants||[]).filter(v=>v.name===order.variant).length===1?p:null;
  }
  function renderOrderDetail(animate=false){
    if(!orderSelection || $('#acctView').dataset.view!=='order')return;
    const p=(acctData?.purchases||[]).find(o=>o.id===orderSelection);
    const id=esc(orderSelection), labels=orderStates(), status=p?.status;
    const title='<h3 class="od-title" tabindex="-1">'+ic('receipt')+esc(en('تفاصيل الطلب','Order details'))+'</h3>';
    const samePackage=originalPackage(p);
    const repeat=p?.status==='complete'&&p.deliveryRecorded===true&&samePackage?'<button type="button" class="mini-btn od-repeat" data-order-action="repeat">'+ic('cart')+esc(en('تكرار الطلب','Repeat order'))+'</button>':'';
    const footer='<footer class="od-surface od-footer"><div><small>'+esc(en('معرف الطلب','Order ID'))+'</small><bdi>'+id+'</bdi></div><button type="button" class="mini-btn od-primary" data-order-action="list">'+ic('bag')+esc(en('عرض الطلبات','View orders'))+'</button></footer>';
    const complete=p?.status==='complete'&&p.deliveryRecorded===true;
    const code=complete?p.code:'';
    const codeBox=code?'<section class="od-surface od-code"><h4>'+esc(en('بيانات التسليم','Delivery details'))+'</h4><div class="code-line" data-no-translate>'+esc(code)+'</div><button type="button" class="mini-btn od-copy" data-order-action="copy-code">'+esc(en('نسخ الكود','Copy code'))+'</button></section>':'';
    const date=orderDate(p?.at);
    const numberCopy=complete?'<button type="button" class="mini-btn od-copy" data-order-action="copy-id" aria-describedby="odCopyStatus">'+ic('receipt')+'<span>'+esc(en('نسخ رقم الطلب','Copy order number'))+'</span></button><small id="odCopyStatus" role="status" aria-live="polite" class="od-copy-status"></small>':'';
    const hero='<div class="od-hero"><div><small>'+esc(en('رقم الطلب','Order number'))+'</small><strong><bdi class="od-number">#'+id+'</bdi></strong>'+numberCopy+'</div><div><small>'+esc(en('التاريخ والوقت','Date and time'))+'</small>'+(date?'<time datetime="'+esc(p.at)+'">'+esc(date)+'</time>':'<span>'+esc(en('غير مسجل','Not recorded'))+'</span>')+'</div></div>';
    let body;
    if(!p){body='<section class="od-surface">'+hero+'<div class="od-wait" role="status">'+esc(en('تفاصيل الطلب لم تظهر بعد.','Order details are not available yet.'))+' <button type="button" class="mini-btn" data-order-action="refresh">'+esc(en('تحديث','Refresh'))+'</button></div></section>'+codeBox;}
    else{
      const steps=[['new',labels.new,orderDate(p.at,true),!!date||status==='new','receipt'],['review',labels.review,orderDate(p.stageTimes?.review,true),status==='review'||!!orderDate(p.stageTimes?.review,true)],['progress',labels.progress,orderDate(p.stageTimes?.progress,true),status==='progress'||!!orderDate(p.stageTimes?.progress,true)],['complete',labels.complete,orderDate(p.deliveredAt,true),complete,'gift']];
      const rank=['new','review','progress','complete'].indexOf(status), cap=status==='complete'&&!complete?-1:rank;
      const line=steps.map(([key,label,time,recorded],i)=>{
        const current=i===cap, automatic=!recorded&&complete&&p.instantDelivery&&(key==='review'||key==='progress'), covered=!recorded&&!p.instantDelivery&&i<cap, reached=recorded||covered||automatic;
        const stateLabel=(recorded&&time)||(current?en('الحالة الحالية','Current status'):recorded?en('مسجل','Recorded'):automatic?en('تجاوز تلقائياً','Skipped automatically'):covered?en('ضمن الحالة الحالية','Covered by current status'):en('غير مسجل','Not recorded'));
        return '<li data-stage="'+key+'" data-reached="'+reached+'" data-recorded="'+recorded+'"'+(current?' aria-current="step"':'')+'><span class="od-dot">'+(reached?ic('check'):'<span class="od-pending" aria-hidden="true">·</span>')+'</span><b>'+esc(label)+'</b><small>'+esc(stateLabel)+'</small></li>';
      }).join('');
      const method=p.paymentKind==='mixed'?en('المحفظة + رصيد المكافآت','Wallet + rewards credit'):p.paymentKind==='rewards'?en('رصيد المكافآت','Rewards credit'):p.paymentKind==='wallet'?en('رصيد المحفظة','Wallet balance'):'';
      const packageName=[en(p.product,p.productEn||T(p.product)),en(p.variant,p.variantEn||T(p.variant))].filter(Boolean).join(' · ')+(p.qty>1?' × '+p.qty:'');
      const rows=[['receipt',en('رقم الطلب','Order number'),p.id],...(p.ref?[['user',en('بيانات اللاعب / الطلب','Player / order details'),p.ref]]:[]),...(p.orderFields||[]).map(f=>['user',en(f.label,f.labelEn||f.label),f.value]),['gift',en('الباقة','Package'),packageName],['coin',Number.isFinite(p.paidUsd)?en('المبلغ المدفوع','Amount paid'):en('مبلغ الطلب','Order amount'),receiptAmount(p,Number.isFinite(p.paidUsd)?p.paidUsd:p.price)],['card',en('طريقة الدفع','Payment method'),method],['crown',en('نقاط الولاء','Loyalty points'),Number.isSafeInteger(p.pointsEarned)&&p.pointsEarned>0?'+'+p.pointsEarned+' '+en('نقطة','points'):'']];
      const rowsHtml=rows.map(([icon,label,value])=>'<div><dt><i>'+ic(icon)+'</i>'+esc(label)+'</dt><dd>'+(icon==='gift'&&samePackage?'<button type="button" class="od-package" data-order-action="package">'+esc(value)+'</button>':'<bdi data-no-translate>'+esc(value||en('غير مسجل','Not recorded'))+'</bdi>')+'</dd></div>').join('');
      const notice=complete?'<div class="od-success">'+ic('check')+'<div><strong>'+esc(en('الطلب مكتمل','Order complete'))+'</strong><small>'+esc(en('شكراً لاختيارك متجر أولاد فوزي','Thank you for choosing Awlad Fawzi Store'))+'</small></div></div>':(['cancelled','failed'].includes(status)?'<div class="od-outcome">'+ic('warn')+esc(labels[status])+'</div>':'');
      const awaiting=status==='new', details=['review','progress','complete','failed','cancelled'].includes(status);
      const detailCard=details?'<section class="od-surface"><dl class="od-data">'+rowsHtml+'</dl></section>':awaiting?'<p class="od-surface od-wait" role="status">'+esc(en('تم تسجيل الطلب. تظهر تفاصيله عند بدء المراجعة أو التنفيذ.','Order recorded. Details appear when review or processing begins.'))+'</p>':'';
      body='<section class="od-surface">'+hero+'</section><section class="od-surface od-status"><div class="od-status-title"><h4>'+ic('bag')+esc(en('حالة الطلب','Order status'))+'</h4><button class="mini-btn" type="button" data-order-action="refresh">'+esc(en('تحديث','Refresh'))+'</button></div><ol class="od-steps">'+line+'</ol>'+(complete&&p.instantDelivery?'<p class="od-automatic">'+esc(en('تسليم فوري: لا يحتاج هذا الطلب إلى مراجعة يدوية.','Instant delivery: this order did not require manual review.'))+'</p>':'')+'</section>'+detailCard+notice+codeBox;
    }
    const html=title+body+repeat+footer;
    if(html===orderMarkup)return;
    const panel=$('#panelOrder'),previous=panel.querySelector('[aria-current="step"]')?.dataset.stage;
    const focused=panel.contains(document.activeElement)?document.activeElement.dataset.orderAction:null;
    orderMarkup=html;panel.innerHTML=html;
    if(focused)panel.querySelector('[data-order-action="'+focused+'"]')?.focus({preventScroll:true});
    const current=panel.querySelector('[aria-current="step"]');
    if(animate && current && previous!==current.dataset.stage && matchMedia('(prefers-reduced-motion:no-preference)').matches) current.querySelector('.od-dot').animate([{scale:.78,opacity:.65},{scale:1.1,opacity:1},{scale:1,opacity:1}],{duration:300,easing:'ease-out'});
  }
  function openOrder(id){
    if(!acct||!id)return;
    if(history.state?.view==='order'&&orderSelection===String(id)){refreshAccount();return;}
    if(history.state?.view==='purchases')history.replaceState({...history.state,focus:String(id)},'');
    showAcctView('order',String(id));
    $('#panelOrder h3')?.focus({preventScroll:true});refreshAccount();
  }
  function returnToOrders(){
    if(history.state?.souqLayer==='account'&&history.state.view==='order'){saveNavigation();history.back();}
    else showAcctView('purchases');
  }
  function renderAccount() {
    if (!acctData || !state.config) return;
    ++balanceMotion;
    $("#acctName").textContent = acctData.name;
    var noEl = $("#acctNo");
    if (noEl) { noEl.hidden = !acctData.acctNo; noEl.textContent = acctData.acctNo ? en("رقم الحساب: ","Account: ") + acctData.acctNo : ""; }
    var usd = acctData.balance;
    $("#acctBalance").textContent = walletDisplay(usd);
    const rec=$('#recoveryProfile');rec.hidden=!acctData.recoveryEligible;
    $('#recoveryProfileTitle').textContent=en('استرداد الحساب بالبريد','Email account recovery');
    $('#recoveryProfileNote').textContent=acctData.recoveryVerified?en('بريد الاسترداد مؤكد.','Your recovery email is verified.'):recoveryEnabled?en('أكد بريد تسجيل الدخول الآن، لتقدر تسترد حسابك لو نسيت كلمة المرور.','Verify your sign-in email now so you can recover the account if you forget your password.'):en('إرسال رسائل الاسترداد غير مفعّل حالياً.','Recovery emails are not enabled yet.');
    $('#verifyRecoveryEmail').hidden=acctData.recoveryVerified||!recoveryEnabled;
    const rewards=acctData.rewards||{};
    renderRewards(rewards);
    renderPayMethods();

    const sums=acctData.activity || (acctData.transactions||[]).reduce((z,t)=>{if(Number.isFinite(t.amount)){z.count++;if(t.amount>=0)z.incoming+=Math.round(t.amount*100);else z.outgoing-=Math.round(t.amount*100);}return z;},{count:0,incoming:0,outgoing:0});
    const metrics=[[en('إجمالي الرصيد الوارد','Total credits'),walletDisplay(sums.incoming/100)],[en('إجمالي الرصيد الصادر','Total debits'),walletDisplay(sums.outgoing/100)],[en('عدد العمليات','Transaction count'),String(sums.count)]];
    $("#wStats").innerHTML=metrics.map(([label,value])=>'<div class="w-stat"><small>'+esc(label)+'</small><b>'+moneyText(value)+'</b></div>').join('');
    $("#walletFxNote").hidden=state.cur==='usd'||$("#acctView").dataset.view==='profile';
    $("#walletFxNote").textContent=state.cur==='usd'?'':en('الأرصدة والإجماليات معروضة بسعر الصرف الحالي. المبالغ الأصلية محفوظة.','Balances and totals use the current rate. Original amounts are unchanged.');
    const transferAllowed=acctData.canTransfer===true;
    $('#transferSec').hidden=$('#walletTransferOpen').hidden=!transferAllowed;
    if(!transferAllowed&&$('#acctView').dataset.view==='transfer'){const prev=history.state;if(prev?.souqLayer==='account')history.replaceState({...prev,view:'wallet'},'');showAcctView('wallet',null,true);}
    $('#transferAbout').textContent=en('التحويل من رصيد المحفظة بالدولار إلى حساب مسجل في المتجر. راجع رقم المستلم قبل التأكيد.','Send USD wallet balance to a registered store account. Check the recipient number before confirming.');
    renderPurchaseCards();

    var tx = acctData.transactions || [];
    $("#txnList").innerHTML = tx.length ? tx.map(function (t) {
      var pos = t.amount >= 0;
      return '<div class="txn-row"><span class="txn-ic ' + (pos ? "in" : "out") + '">' + ic(pos ? "coin" : "bag") + '</span>'
        + '<div class="txn-mid"><b>' + esc(T(t.note)) + "</b><small>" + (t.at || "").slice(0, 10) + "</small></div>"
        + '<span class="txn-amt ' + (pos ? "pos" : "neg") + '">' + (pos ? "+" : "−") + moneyText(walletDisplay(Math.abs(t.amount))) + (state.cur!=="usd"?'<small>'+esc(en("القيد: ","Ledger: "))+moneyText(walletMoney(Math.abs(t.amount),"USD"))+'</small>':'') + "</span></div>";
    }).join("") : '<p class="modal-note">لا معاملات بعد.</p>';
    const topups=acctData.topups||[];
    $("#walletTopupHistoryTitle").hidden=!topups.length;
    $("#walletTopupHistory").innerHTML=topups.map(t=>{
      const label={pending:en('معلق','Pending'),confirmed:en('مؤكد','Confirmed'),rejected:en('مرفوض','Rejected'),reversed:en('تم عكس الشحن','Reversed')}[t.status]||'';
      return '<div class="mini-item"><b>'+moneyText(walletDisplay(t.usd))+'</b><small>'+esc(t.id+' · '+label+' · '+(t.at||'').slice(0,10))+'</small><small>'+esc(en('مبلغ التحويل الأصلي: ','Original transfer: '))+moneyText(walletMoney(t.amount,t.currency))+'</small></div>';
    }).join('');
    var prof = $("#profileList");
    if (prof) {
      $('#profileLocked').textContent=acctData.profileContactRequiresGoogle?en('تغيير رقم التواصل غير متاح لحساب Google من هنا.','Contact number changes are not available here for Google sign-in.') :en('رقم التواصل البديل لا يغيّر بيانات تسجيل الدخول.','Your alternate contact number does not change your sign-in details.');
      $('#profileSave').textContent=en('حفظ البيانات','Save details');$('#profileCancel').textContent=en('تراجع عن التعديلات','Reset edits');
      const form=$('#profileForm');
      for(const [id,value,ar,english] of [['profileName',acctData.name,'الاسم المعروض','Display name'],['profileContact',acctData.contactPhone,'رقم تواصل بديل','Alternate contact number'],['profileCity',acctData.city,'المدينة','City'],['profileAddress',acctData.address,'العنوان','Address']]){
        if(form.dataset.dirty!=='true')$('#'+id).value=value||'';
        $('label[for="'+id+'"]').textContent=en(ar,english);
      }
      $('#profileContact').readOnly=!!acctData.profileContactRequiresGoogle;
      $('label[for="profilePassword"]').textContent=en('كلمة المرور الحالية لتغيير رقم التواصل','Current password to change contact number');
      var pr = '<div class="mini-item"><b>' + esc(acctData.name) + "</b><small>الاسم</small></div>";
      if (acctData.email) pr += '<div class="mini-item"><b class="ltr">' + esc(acctData.email) + "</b><small>الإيميل</small></div>";
      if (acctData.phone) pr += '<div class="mini-item"><b class="ltr">' + esc(acctData.phone) + "</b><small>رقم تسجيل الدخول</small></div>";
      if (acctData.acctNo) pr += '<div class="mini-item"><b>' + esc(acctData.acctNo) + "</b><small>رقم الحساب</small></div>";
      prof.innerHTML = pr;
    }
    renderOrderDetail(true);
    restoreAccountScroll();
    renderHomeWallet();
  }

  let walletRequestsExpanded=false,lastSubmittedTopup='';
  function renderWalletOrders(){
    const rows=(acctData?.topups||[]).slice().sort((a,b)=>(Date.parse(b.at)||0)-(Date.parse(a.at)||0)),more=$('#orderWalletMore');
    $('#orderWalletHeading').textContent=en('طلبات شحن المحفظة','Wallet top-up requests');
    $('#topupDoneOrders').textContent=en('عرض طلب الشحن','View top-up request');
    const st={pending:[en('قيد المراجعة','Under review'),'pending','clock'],confirmed:[en('تم الشحن','Credited'),'done','check'],rejected:[en('مرفوض','Rejected'),'stopped','close'],reversed:[en('تم عكس الشحن','Reversed'),'stopped','close']};
    $('#orderWalletRows').innerHTML=(walletRequestsExpanded?rows:rows.slice(0,2)).map(t=>{
      const [label,tone,icon]=st[t.status]||[en('الحالة غير مسجلة','Status not recorded'),'','clock'];
      const amount=Number.isFinite(t.amount)?walletMoney(t.amount,t.currency):en('المبلغ غير مسجل','Amount not recorded');
      const date=orderDate(t.at);
      return '<article class="mini-item wallet-order-row" data-topup-order="'+esc(t.id)+'" tabindex="-1"><div class="purchase-meta"><bdi class="purchase-id">#'+esc(t.id)+'</bdi><span class="purchase-badge '+tone+'">'+ic(icon)+esc(label)+'</span></div><b>'+moneyText(amount)+'</b>'+(date?'<small><time datetime="'+esc(t.at)+'">'+esc(date)+'</time></small>':'')+'</article>';
    }).join('')||'<p class="purchase-empty">'+esc(en('ما في طلبات شحن لسه.','No top-up requests yet.'))+'</p>';
    more.hidden=rows.length<=2;more.setAttribute('aria-expanded',String(walletRequestsExpanded));more.textContent=walletRequestsExpanded?en('عرض الأحدث فقط','Show recent only'):en('عرض كل طلبات الشحن','Show all top-up requests');
  }
  let purchaseFilter='all';
  function renderPurchaseCards(){
    renderWalletOrders();
    const all=acctData?.purchases||[];
    const rows=all.filter(p=>purchaseFilter==='all'||(purchaseFilter==='progress'&&['new','review','progress'].includes(p.status))||(purchaseFilter==='complete'&&p.status==='complete'&&p.deliveryRecorded===true)||(purchaseFilter==='closed'&&['cancelled','failed'].includes(p.status)));
    const filters={all:['جميع الطلبات','All orders'],progress:['قيد التنفيذ','In progress'],complete:['مكتملة','Completed'],closed:['ملغاة أو فاشلة','Cancelled or failed']};
    for(const btn of $$('#purchaseFilters button')){btn.textContent=en(...filters[btn.dataset.purchaseFilter]);btn.setAttribute('aria-pressed',String(btn.dataset.purchaseFilter===purchaseFilter));}
    $('#purchaseHeadingIcon').innerHTML=ic('bag');
    $('#purchasesTitle').textContent=en('مشترياتي','My purchases');
    $('#purchasesSubtitle').textContent=en('كل طلباتك السابقة في مكان واحد','All your orders in one place');
    const states=orderStates(), catalog=state.config?.products||[];
    $('#purchasesList').innerHTML=rows.length?rows.map(p=>{
      const complete=p.status==='complete'&&p.deliveryRecorded===true;
      const pending=['new','review','progress'].includes(p.status);
      const stop=p.status==='cancelled'||p.status==='failed';
      const status=complete?en('مكتمل','Completed'):states[p.status==='complete'?'':p.status]||en('غير مسجل','Not recorded');
      const label=p.status==='progress'?en('قيد التنفيذ','In progress'):status;
      const found=p.productId?catalog.find(x=>x.id===p.productId):catalog.filter(x=>x.name===p.product).slice(0,2);
      const item=Array.isArray(found)?(found.length===1?found[0]:null):found;
      const thumb=item?.image?'<img src="'+esc(imgUrl(item.image))+'" alt="" loading="lazy" decoding="async">':ic('bag');
      const stamp=complete&&p.deliveredAt?p.deliveredAt:p.at, date=orderDate(stamp), paid=p.price;
      const current=Number.isFinite(paid)?walletDisplay(paid):en('غير مسجل','Not recorded');
      const recorded=receiptAmount(p,paid),id=esc(p.id);
      const mini=pending?'<ol class="purchase-steps" aria-label="'+esc(en('مراحل الطلب','Order stages'))+'">'+[
        ['new',en('تم الطلب','Placed'),!!date||p.status==='new'],['review',en('المراجعة','Review'),!!orderDate(p.stageTimes?.review)||p.status==='review'],
        ['progress',en('التنفيذ','Processing'),!!orderDate(p.stageTimes?.progress)||p.status==='progress'],['complete',en('التسليم','Delivery'),false]
      ].map(([key,text,reached])=>'<li data-stage="'+key+'" data-reached="'+reached+'"'+(p.status===key?' aria-current="step"':'')+'><span aria-hidden="true">'+(reached?ic('check'):'·')+'</span><small>'+esc(text)+'</small></li>').join('')+'</ol>':'';
      return '<article class="purchase-card" data-order-id="'+id+'" tabindex="-1"><div class="purchase-content"><div class="purchase-thumb">'+thumb+'</div><div class="purchase-info"><div class="purchase-meta"><bdi class="purchase-id">#'+id+'</bdi>'+
        (complete?'<button type="button" class="purchase-copy" data-copy-order="'+id+'" aria-label="'+esc(en('نسخ رقم الطلب','Copy order number'))+'">'+ic('copy')+'</button>':'')+
        '<span class="purchase-badge '+(complete?'done':stop?'stopped':pending?'pending':'')+'">'+ic(complete?'check':stop?'close':'clock')+esc(label)+'</span></div>'+
        '<div class="purchase-date">'+ic('calendar')+(date?'<time datetime="'+esc(stamp)+'">'+esc((complete&&p.deliveredAt?en('تم التسليم: ','Delivered: '):en('تم الإنشاء: ','Created: '))+date)+'</time>':esc(en('التاريخ غير مسجل','Date not recorded')))+'</div>'+
        '<h3>'+esc(en(p.product,p.productEn||T(p.product)))+'</h3><p class="purchase-variant">'+esc([en(p.variant,p.variantEn||T(p.variant)),en('الكمية ','Qty ')+(p.qty||1)].filter(Boolean).join(' · '))+'</p>'+
        '<div class="purchase-money"><strong>'+moneyText(current)+'</strong>'+(recorded&&recorded!==current?'<small>'+esc(en('المبلغ المسجّل: ','Recorded amount: '))+moneyText(recorded)+'</small>':'')+'</div></div></div>'+mini+
        '<div class="purchase-action"><button type="button" class="order-open" data-open-order="'+id+'">'+ic('receipt')+'<span>'+esc(en('تفاصيل الطلب','Order details'))+'</span>'+ic('chevron')+'</button></div></article>';
    }).join(''):'<p class="purchase-empty">'+esc(all.length?en('لا توجد طلبات في هذه الحالة.','No orders with this status.'):en('لا توجد مشتريات بعد. ستظهر طلباتك هنا.','No purchases yet. Your orders will appear here.'))+'</p>';
  }

  function showAcctView(goto, order=null, restored=false){
    if(!acctViews.includes(goto))goto='wallet';
    if(goto==='order'&&!order)goto='purchases';
    if(goto==='transfer'&&!restored&&!acctData?.canTransfer)goto='wallet';
    if(!restored&&(history.state?.view!==goto||goto==='order'))pushNavigation({souqLayer:'account',view:goto,...(order?{order}:{})});
    if(goto==='order'){orderSelection=order;orderMarkup='';}
    if(goto!=='order'){orderSelection=null;orderMarkup='';$('#panelOrder').replaceChildren();}
    const label={transfer:'تحويل رصيد',order:'تفاصيل الطلب',wallet:'محفظتي',topup:'شحن الرصيد',txns:'سجل العمليات',purchases:'مشترياتي',profile:'حسابي'};
    $("#acctViewTitle").textContent=T(label[goto]);
    $("#walletBack").hidden=goto==='profile';
    $("#walletBackLabel").textContent=T(goto==='wallet'?'العودة إلى حسابي':'العودة إلى محفظتي');
    $("#walletBack").dataset.target=goto==='wallet'?'profile':'wallet';
    $('.wallet-sub').hidden=goto!=='wallet';$("#walletSummary").hidden=goto==='profile';$("#wStats").hidden=goto!=='wallet';$("#walletFxNote").hidden=goto==='profile'||state.cur==='usd';
    $("#acctView").dataset.view=goto;
    document.querySelectorAll('.wallet-actions button').forEach(x=>{const active=x.dataset.goto===goto;x.classList.toggle('on',active);if(active)x.setAttribute('aria-current','true');else x.removeAttribute('aria-current');});
    for(const [k,id] of Object.entries({topup:'panelWallet',transfer:'panelTransfer',purchases:'panelPurchases',txns:'panelTxns',profile:'panelProfile',order:'panelOrder'}))$("#"+id).hidden=goto!==k;
    scrollRoot().scrollTop=0;
    if(goto==='order')renderOrderDetail(!restored);
    if(goto==='profile'&&acct)checkRecovery();
  }
  let confirmedOrderIds=[];
  function showOrderConfirmation(ids){
    confirmedOrderIds=ids.filter(Boolean).map(String);
    $("#orderConfirmationTitle").textContent=en('✓ تم تسجيل طلبك','✓ Order placed');
    $("#orderConfirmationIds").textContent=confirmedOrderIds.join(' · ');
    $("#orderConfirmationTrack").textContent=en('متابعة الطلب','Track order');
    $("#orderConfirmation").hidden=false;
    if(confirmedOrderIds.length===1)openOrder(confirmedOrderIds[0]);
    $("#storeStatus").textContent=en('تم تسجيل طلبك. راجع حالة التسليم في مشترياتي.','Order placed. See delivery status in My purchases.');
  }
  function openAcct(goto, nav=null){
    closeReview();
    if(!acctViews.includes(goto))goto='profile';
    if(!nav){
      const view=history.state||{};
      if(view.souqLayer==='drawer'){
        nav={souqLayer:'account',view:goto,y:window.scrollY,search:state.search};
        history.replaceState(nav,'');hideLayers();
      }else if(view.souqLayer!=='account'||view.view!==goto)pushNavigation({souqLayer:'account',view:goto});
    }
    $("#codeModal").hidden=true;
    $("#topupDone").hidden=true;$("#orderConfirmation").hidden=goto!=='purchases'||!confirmedOrderIds.length;
    $("#acctAuth").hidden=!!acct;$("#acctView").hidden=!acct;
    $("#searchInput").disabled=!acct;
    $("#acctModal").hidden=false;document.body.style.overflow='hidden';
    $('#forgotForm').hidden=true;
    showAcctView(goto,acct?nav?.order:null,true);
    if(nav&&Number.isFinite(nav.scroll))pendingAcctScroll={view:$('#acctView').dataset.view,scroll:nav.scroll,focus:nav.focus};
    restoreAccountScroll();
    if(acct)refreshAccount();
  }
  function closeAcct(){$("#searchInput").disabled=false;pendingAcctScroll=null;$("#acctModal").hidden=true;document.body.style.overflow=$("#modal").hidden?'':'hidden';}
  function exitAccount(){
    if($('#acctView').dataset.view==='order'&&acct)returnToOrders();
    else if(history.state?.souqLayer==='account')closeAll();
    else closeAcct();
  }

  function logout() {
    $('#profileForm').reset();delete $('#profileForm').dataset.dirty;$('#profilePassword').required=false;$('#profilePasswordArea').hidden=true;$('#profileStatus').hidden=true;$('#profileStatus').textContent='';
    walletRequestsExpanded=false;lastSubmittedTopup='';
    acct = null; acctData = null;$('#walletTransferOpen').hidden=$('#transferSec').hidden=true;
    for(const line of state.cart)if(line.fields){if(Object.keys(line.fields).length)line.restoreFields=true;delete line.fields;}
    saveCart();
    invalidateCart();
    localStorage.removeItem("souq_acct");
    updateBuyBtn();
    renderHomeWallet();
    updateAuthUI();
    if(history.state?.souqLayer==='account')history.replaceState({y:window.scrollY,search:state.search},'',location.pathname);
    closeAcct();
  }

  /* ---------- Google sign-in (GIS) ---------- */
  let googleReady='',gsiScript,gsiFailed=false;
  function googleNotice(error){
    const status=$('#googleStatus'),retry=$('#googleRetry');
    status.hidden=false;retry.hidden=!error;
    status.textContent=error?en('تعذّر تحميل تسجيل الدخول بقوقل. حاول مجدداً أو ادخل بكلمة المرور.','Google sign-in could not load. Retry or sign in with a password.'):en('لو زر قوقل ما ظهر أو ما اشتغل، حدّث الصفحة أو ادخل بكلمة المرور.','If the Google button does not work, reload or sign in with a password.');
  }
  function loadGsi(){
    gsiFailed=false;gsiScript?.remove();gsiScript=document.createElement('script');gsiScript.src='https://accounts.google.com/gsi/client';gsiScript.async=true;
    gsiScript.onload=initGoogle;gsiScript.onerror=()=>{gsiFailed=true;if(!$('#googleWrap').hidden)googleNotice(true);};document.head.appendChild(gsiScript);
  }
  function initGoogle() {
    var cid = state.config && state.config.integrations && state.config.integrations.googleClientId;
    var wrap = $("#googleWrap");
    if (!wrap) return;
    if (!cid) { wrap.hidden = true; return; }
    wrap.hidden = false;
    if(gsiFailed){googleNotice(true);return;}
    if (googleReady===cid || !window.google?.accounts?.id) return;
    const button=$('#googleBtn');button.replaceChildren();
    try {
      google.accounts.id.initialize({client_id:cid,callback:onGoogleCred});
      google.accounts.id.renderButton(button,{theme:'outline',size:'large',width:280,text:'continue_with',locale:en('ar','en')});
      googleReady=cid;googleNotice(false);
    }catch{googleNotice(true);}
  }
  let authPending=false;
  function startAuth(label){
    if(authPending)return null;
    authPending=true;
    const controls=$$('#acctAuth input,#acctAuth button'), prior=controls.map(x=>x.disabled), btn=$('#authGo');
    const previous=btn.textContent,google=$('#googleBtn');
    google.inert=true;
    controls.forEach(x=>x.disabled=true);btn.setAttribute('aria-busy','true');btn.textContent=label;
    $('#authPending').textContent=label;$('#authPending').hidden=false;
    return ()=>{authPending=false;google.inert=false;controls.forEach((x,i)=>x.disabled=prior[i]);btn.removeAttribute('aria-busy');btn.textContent=previous;$('#authPending').hidden=true;};
  }
  function onGoogleCred(resp) {
    const finish=startAuth(en('جارٍ تسجيل الدخول بقوقل…','Signing in with Google…'));if(!finish)return;
    var err = $("#authError");
    err.hidden = true;
    walletCall("google_auth", { idToken: resp.credential }).then(function (res) {
      if (res.ok) {
        acct = { email: res.email, pin: res.pin };
        localStorage.setItem("souq_acct", JSON.stringify(acct));
        acctData = res.account;
        updateAuthUI();
        openAcct(history.state?.view==='order'?'purchases':history.state?.view); updateBuyBtn();toast(en("تم تسجيل الدخول","Signed in"));
      } else {
        err.textContent = res.error === "disabled" ? "الدخول بقوقل غير مفعل بعد." : "تعذر الدخول بقوقل، حاول مجددا.";
        err.hidden = false;
      }
    }).catch(function () { err.textContent = "فشل الاتصال، حاول مجددا."; err.hidden = false; }).finally(finish);
  }

  const validNewPassword=p=>typeof p==='string'&&p===p.trim()&&Array.from(p).length>=8&&Array.from(p).length<=40&&/\p{L}/u.test(p)&&/\p{Nd}/u.test(p)&&!/[\p{Cc}\p{Cf}]/u.test(p);
  const passwordRuleMessage=()=>en('استخدم ٨ إلى ٤٠ حرفاً ورقماً، بينها حرف ورقم على الأقل، دون مسافة في البداية أو النهاية.','Use 8 to 40 characters with at least one letter and one number, without leading or trailing spaces.');
  function updateStrength(){
    const input=$('#aPin'),box=$('#passwordStrength'),p=input.value.trim(),length=Array.from(p).length;
    const size=length>=8&&length<=40,letter=/\p{L}/u.test(p),number=/\p{Nd}/u.test(p),valid=validNewPassword(input.value);
    const score=!input.value?0:!valid?1:(length>=12&&new Set(Array.from(p.toLowerCase())).size>=7?3:2);
    box.dataset.score=score;const label=[en('لم تُكتب بعد','Not entered'),en('ضعيفة','Weak'),en('متوسطة','Moderate'),en('قوية','Strong')][score];
    const announce=$('#pwState');if(announce.textContent!==label)announce.textContent=label;
    $('#pwTitle').textContent=en('قوة كلمة المرور','Password strength');
    for(const [id,met,ar,english] of [['pwLength',size,en('٨ إلى ٤٠ حرفاً ورقماً','8 to 40 characters')],['pwLetter',letter,en('حرف واحد على الأقل','At least one letter')],['pwNumber',number,en('رقم واحد على الأقل','At least one number')]]){
      const el=$('#'+id);el.dataset.met=String(met);el.textContent=(met?'✓ ':'○ ')+ar;
    }
    return valid;
  }
  let recoveryEnabled=false, recoveryChecked=false;
  function checkRecovery(){if(recoveryChecked)return;recoveryChecked=true;walletCall('recovery_status').then(r=>{recoveryEnabled=r.enabled===true;if(acctData)renderAccount();}).catch(()=>{recoveryChecked=false;});}
  function authCopy(){
    const cfg=state.config?.authCopy||{};
    const set=(id,key,ar,english)=>{const el=$('#'+id);el.setAttribute('data-no-translate','');el.textContent=window.souqIsEnglish?(cfg[key]?.en||cfg[key]?.ar||english):(cfg[key]?.ar||ar);};
    const signup=authMode==='signup';
    $('#forgotPassword').hidden=signup;
    if(signup)$('#forgotForm').hidden=true;
    for(const [id,label] of [['forgotPassword',en('نسيت كلمة المرور؟','Forgot your password?')],['forgotLabel',en('البريد الإلكتروني المؤكد','Verified email address')],['forgotSend',en('إرسال رابط الاسترداد','Send reset link')],['verifyRecoveryEmail',en('تأكيد البريد لهذا الحساب','Verify this account’s email')]])$('#'+id).textContent=label;
    set('tabLogin','loginTab','تسجيل الدخول','Sign in');set('tabSignup','signupTab','حساب جديد','Create account');
    set('authTitle',signup?'signupTitle':'loginTitle',signup?'حساب جديد':'تسجيل الدخول',signup?'Create account':'Sign in');
    set('authIntro',signup?'signupIntro':'loginIntro','ادخل بحسابك أو أنشئ حسابا جديدا للشراء الفوري من رصيدك.','Sign in or create an account to buy using your wallet balance.');
    set('authGo',signup?'signupButton':'loginButton',signup?'تسجيل':'دخول',signup?'Sign up':'Sign in');
    set('authSwitch',signup?'loginSwitch':'signupSwitch',signup?'لديك حساب؟ ادخل':'ليس لديك حساب؟ سجل الآن',signup?'Already have an account? Sign in':'New here? Create an account');
    set('authGoogleHint','googleHint','ادخل أو سجل مباشرة بحساب قوقل — بدون رقم سري','Continue with Google without a store password.');
  }
  function setAuthMode(mode) {
    if(authPending)return;
    if(authMode!==mode)$('#aPin').value='';
    authMode = mode;
    authCopy();
    const signup=mode==='signup',pin=$('#aPin');
    pin.autocomplete=signup?'new-password':'current-password';
    $("#aLogin").disabled=signup;for(const id of ["aName","aEmail","aPhone"])$("#"+id).disabled=!signup;
    $('#passwordStrength').hidden=!signup;
    if(signup)pin.setAttribute('aria-describedby','pwRules');else pin.removeAttribute('aria-describedby');
    pin.removeAttribute('aria-invalid');updateStrength();
    $("#nameWrap").hidden = mode === "login";
    $("#rowLoginId").hidden = mode !== "login";
    $("#rowEmail").hidden = mode !== "signup";
    $("#rowPhone").hidden = mode !== "signup";
    $("#aPinLabel").textContent = signup?en("كلمة المرور", "Password"):en("كلمة المرور / الرقم السري","Password / PIN");
    var tl = $("#tabLogin"), ts = $("#tabSignup");
    if (tl) tl.classList.toggle("on", mode === "login");
    if (ts) ts.classList.toggle("on", mode === "signup");
    $("#authError").hidden = true;
  }

  function authGo() {
    if(authMode==='signup'&&!updateStrength()){
      const err=$('#authError'),pin=$('#aPin');err.textContent=passwordRuleMessage();err.hidden=false;pin.setAttribute('aria-invalid','true');pin.focus();return;
    }
    const finish=startAuth(authMode==='signup'?en('جارٍ إنشاء الحساب…','Creating account…'):en('جارٍ تسجيل الدخول…','Signing in…'));if(!finish)return;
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
          openAcct(history.state?.view==='order'?'purchases':history.state?.view);toast(en("تم إنشاء الحساب","Account created"));
        } else {
          err.textContent = res.error === "exists" ? "هذا الإيميل مسجل بالفعل، جرب الدخول." : (res.error === "exists_phone" ? "رقم الهاتف مسجل بحساب آخر." : (res.error==="password_rules"?passwordRuleMessage():en("تأكد من الاسم والإيميل ورقم الهاتف إن أدخلته.","Check your name, email and optional phone number.")));
          err.hidden = false;
        }
      }).catch(function () { err.textContent = "فشل الاتصال، حاول مجددا."; err.hidden = false; }).finally(finish);
    } else {
      var login = $("#aLogin").value.trim();
      walletCall("login", { login: login, pin: pin }).then(function (res) {
        if (res.ok) {
          acct = login.indexOf("@") > -1 ? { email: login.toLowerCase(), pin: pin } : { phone: login.replace(/[^0-9]/g, ""), pin: pin };
          localStorage.setItem("souq_acct", JSON.stringify(acct));
          acctData = res.account;
          updateAuthUI();
          openAcct(history.state?.view==='order'?'purchases':history.state?.view); updateBuyBtn();toast(en("تم تسجيل الدخول","Signed in"));
        } else {
          err.textContent = "بيانات الدخول غير صحيحة.";
          err.hidden = false;
        }
      }).catch(function () { err.textContent = "فشل الاتصال، حاول مجددا."; err.hidden = false; }).finally(finish);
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

  function renderProofMode(method){
    const mode=method?.proofMode||'either', both=mode==='both', image=mode!=='either';
    $('#tpTxnLabel').textContent=both?en('رقم العملية (إلزامي)','Transaction number (required)'):en('رقم العملية','Transaction number');
    $('#tpTxn').placeholder=mode==='receipt'?en('رقم العملية (اختياري)','Transaction number (optional)'):en('رقم العملية','Transaction number');
    $('#tpTxn').setAttribute('aria-required',String(both));$('#tpReceipt').setAttribute('aria-required',String(image));
    $('#tpProofHint').textContent=both?en('أرفق صورة الإشعار واكتب رقم العملية.','Attach the receipt image and enter the transaction number.'):image?en('صورة الإشعار إلزامية، ورقم العملية اختياري.','The receipt image is required. Transaction number is optional.'):en('أرفق صورة الإشعار أو اكتب رقم العملية. يكفي أحدهما.','Attach a receipt image or enter a transaction number. Either one is enough.');
  }
  function proofError(code){
    if(code==='proof_receipt')return en('أرفق صورة إشعار التحويل.','Attach the transfer receipt image.');
    if(code==='proof_reference')return en('اكتب رقم العملية.','Enter the transaction number.');
    return en('أدخل رقم العملية أو أرفق صورة الإشعار. يكفي أحدهما.','Enter a transaction number or attach a receipt image. Either one is enough.');
  }
  function topupGo() {
    var amount = parseFloat($("#topupAmount").value);
    var txn = $("#tpTxn").value.trim();
    var msg = $("#topupMsg");
    if (!(amount > 0)) { msg.textContent = "أدخل مبلغا صحيحا."; msg.hidden = false; return; }
    var method=payMethods()[selMethod];
    if(!method || (method.detailLabel && method.detailRequired && !$("#tpDetail").value.trim()) || !$("#tpDetail").checkValidity()){msg.textContent="أكمل بيانات وسيلة الدفع.";msg.hidden=false;return;}
    const extra=$$('#tpFields input');
    if(extra.some(f=>!f.checkValidity()||(f.required&&!f.value.trim()))){msg.textContent='أكمل بيانات وسيلة الدفع.';msg.hidden=false;return;}
    const values=Object.fromEntries(extra.map(f=>[f.dataset.field,f.value.trim()]));
    var hasReceipt = !!($("#tpReceipt").files && $("#tpReceipt").files[0]);
    const mode=method.proofMode||'either', problem=mode!=='either'&&!hasReceipt?'proof_receipt':mode==='both'&&!txn?'proof_reference':!txn&&!hasReceipt?'fields':'';
    if(problem){msg.textContent=proofError(problem);msg.hidden=false;return;}
    var btn = $("#topupGo");
    if(btn.disabled)return;
    msg.hidden=true;btn.setAttribute("aria-busy","true");
    btn.disabled = true; btn.textContent = en("جارٍ إرسال الطلب…","Sending request…");
    const owner=acct;
    const submittedCurrency=$("#topupCur").value;
    var file = $("#tpReceipt").files[0];
    var prep = file ? compressReceipt(file) : Promise.resolve(null);
    prep.then(function (dataUri) {
      if(!owner||owner!==acct)return null;
      var m=method;
      var payload = Object.assign(acctCred(), { amount: amount, currency: submittedCurrency, txnNo: txn, method: m?.name || "", methodId:m?.id||"", detail:$("#tpDetail").value.trim(),fields:values });
      if (dataUri) payload.receipt = dataUri;
      return walletCall("topup_request", payload);
    }).then(function (res) {
      btn.disabled = false; btn.removeAttribute("aria-busy"); btn.textContent = en("رفع الطلب","Submit request");
      if(!res||owner!==acct)return;
      if (res.ok) {
        lastSubmittedTopup=res.id||'';
        if(acctData&&res.topup){refreshVersion++;acctData.topups=[res.topup,...(acctData.topups||[]).filter(t=>t.id!==res.topup.id)];}
        msg.textContent = "تم تسجيل طلبك. يُضاف رصيدك بعد تأكيد التحويل.";
        $("#topupAmount").value = ""; $("#tpTxn").value = "";extra.forEach(f=>f.value="");
        var eta = copy(state.config.store,"topupEta").trim();
        $("#topupDoneEta").textContent = en("طلبك قيد المراجعة — " + (eta ? "بيتم شحن رصيدك خلال " + eta + " بإذن الله." : "بيتم شحن رصيدك بعد تأكيد التحويل."), "Your request is under review." + (eta ? " Expected top-up time: " + eta + "." : " We will add credit after confirming the transfer."));
        $("#topupDone").hidden = false;
        $("#tpReceipt").value = ""; $("#tpPreview").hidden = true; $("#tpFileName").hidden = true; $("#tpReceiptBox").classList.remove("has-file"); receiptData = null;
        refreshAccount();
      } else {
        msg.textContent = res.error === "amount" ? "المبلغ أكبر من الحد المسموح — قسم الطلب على دفعتين أو تواصل مع الدعم."
          : ["fields","proof_receipt","proof_reference"].includes(res.error) ? proofError(res.error)
          : res.error === "payment_fields" ? "أكمل بيانات وسيلة الدفع."
          : res.error === "receipt" ? "صورة الإشعار غير مقبولة — جرب صورة أوضح وأصغر."
          : res.error === "auth" ? "انتهت الجلسة — سجل الدخول مجددا."
          : "تعذر تسجيل الطلب، حاول مجددا.";
      }
      msg.hidden = false;
    }).catch(function (e) {
      btn.disabled = false; btn.removeAttribute("aria-busy"); btn.textContent = en("رفع الطلب","Submit request");
      msg.textContent = e && e.message === "too-big" ? "الصورة كبيرة جدا، خذ لقطة أوضح وأصغر." : "فشل الاتصال.";
      msg.hidden = false;
    });
  }

  function updateBuyBtn() {
    var btn = $("#mBuy");
    if (!state.product) { btn.hidden = true; return; }
    var v = (state.product.variants || [])[state.variant];
    var auto = state.product.delivery === "auto";
    $("#mFulfill").textContent = auto ? "تسليم فوري: يصلك الكود لحظيا في حسابك" : "تسليم يدوي: تابع حالة طلبك من مشترياتي";
    $("#mFulfill").className = "fulfill-badge " + (auto ? "auto" : "manual");
    if (!v) { btn.hidden = true; return; }
    if (purchasePending) return;
    if (state.config?.store?.checkoutMode==='review') {btn.hidden=false;btn.disabled=variantStock(state.product,v)===0;btn.textContent=btn.disabled?'نفد المخزون حاليا':'راجع الطلب';return;}
    if (!acct) { btn.hidden = false; btn.disabled = false; btn.textContent = "سجل الدخول للشراء من رصيدك"; return; }
    btn.hidden = false;
    var stock = variantStock(state.product, v);
    if (stock === 0) {
      btn.disabled = true;
      btn.textContent = "نفد المخزون حاليا";
      return;
    }
    var w=acctData?.rewards?.welcome;
    var bal = acctData ? acctData.balance + (w&&(!w.products?.length||w.products.includes(state.product.id))?w.amount:0) + (acctData.rewards?.loyaltyCredit||0) : 0;
    const amount=productQuote?.quote?productQuote.quote.total/100:effPrice(v)*(productQuantity()||1);
    if (bal >= amount || (state.product.showCoupon!==false && $('#mCoupon').value.trim())) {
      btn.disabled = false;
      btn.textContent = (auto ? "شراء فوري — " : "طلب من رصيدك — ") + fmtMain(amount);
    } else {
      btn.disabled = true;
      btn.textContent = "رصيدك غير كافٍ للشراء — اشحن رصيدك";
    }
  }

  var purchasePending = false, pendingRequest = null;
  async function buyQuotedProduct(t){
    if(productOrderRequest&&(productOrderRequest.owner!==acct||productOrderRequest.key!==t.key)){toast(en('راجع الطلب السابق أولاً.','Check the previous order first.'));return;}
    const existing=productOrderRequest, quote=existing?.quote||(productQuote?.key===t.key?productQuote:await getProductQuote(t));
    if(!quote||checkoutReview||state.product!==t.p||productTerms()?.key!==t.key)return;
    const owner=acct;
    openReview({items:[{p:t.p,v:t.v,...t.line,amount:quote.quote.total}],total:quote.quote.total,paid:quote.quote.paid,currency:quote.quote.currency,rate:quote.quote.rate,submit:async()=>{
      if(owner!==acct||purchasePending||productTerms()?.key!==t.key)return;
      purchasePending=true;
      productOrderRequest ||= {key:t.key,id:crypto.randomUUID(),quote,owner};
      try{
        const result=await walletCall('cart_checkout',Object.assign(acctCred(),{currency:t.currency,coupon:t.coupon,lines:[t.line],stamp:quote.stamp,requestId:productOrderRequest.id}));
        if(result.ok){productOrderRequest=null;hideLayers();history.replaceState(null,'');openAcct('purchases');showOrderConfirmation(result.ids);return;}
        productOrderRequest=null;resetProductQuote();reviewError(cartError(result.error));
        if(checkoutReview&&['price_changed','coupon','coupon_limit','order_fields','nostock'].includes(result.error))checkoutReview.stale=true;
      }catch{reviewError(cartError());}finally{purchasePending=false;updateBuyBtn();}
    }});
  }
  async function buyNow() {
    if (purchasePending) return;
    if (!acct) { openAcct(); return; }
    var p=state.product, v=p && (p.variants || [])[state.variant];
    if (!v) return;
    var btn=$("#mBuy"), msg=$("#mOrderMsg"), ref=$("#mInput").value.trim(), vi=state.variant;
    if (p.delivery!=="auto" && p.inputLabel && p.inputRequired!==false && !ref) { $("#mInput").focus(); msg.textContent="أكمل بيانات الطلب."; msg.hidden=false; return; }
    const terms=productTerms();if(!terms)return;
    if(terms.line.qty>1||terms.coupon||state.config?.store?.checkoutMode==='review'||productOrderRequest){
      if(pendingRequest){toast(en('راجع الطلب السابق أولاً.','Check the previous order first.'));return;}
      return buyQuotedProduct(terms);
    }
    const fields=terms.line.fields;
    var signature=JSON.stringify([acct.email || acct.phone,p.id,vi,ref,fields]);
    if (pendingRequest && pendingRequest.signature!==signature) { msg.textContent="تحقق من مشترياتك قبل طلب منتج آخر. نتيجة الطلب السابق غير مؤكدة."; msg.hidden=false; return; }
    const reward=acctData?.rewards, welcome=reward?.welcome;
    const promo=(welcome&&(!welcome.products?.length||welcome.products.includes(p.id))?Math.round(welcome.amount*100):0)+Math.round((reward?.loyaltyCredit||0)*100), total=Math.round(effPrice(v)*100), paid=Math.max(0,total-promo);
    const owner=acct, currency=state.cur, fx=rateOf(currency);
    openReview({items:[{p,v,qty:1,ref,fields,amount:total}],total,paid,currency:currency.toUpperCase(),rate:fx,submit:()=>{
      if(acct!==owner||purchasePending||state.product!==p||state.variant!==vi||state.cur!==currency||$('#modal').hidden)return;
      return submitDirectPurchase({btn,msg,p,vi,ref,fields,signature,total,paid,currency,fx});
    }});
  }
  function submitDirectPurchase({btn,msg,p,vi,ref,fields,signature,total,paid,currency,fx}){
    pendingRequest ||= {signature:signature,id:crypto.randomUUID()};
    purchasePending=true;btn.disabled=true;btn.setAttribute("aria-busy","true");btn.textContent="جارٍ تنفيذ الطلب…";msg.hidden=true;
    return walletCall("buy",Object.assign(acctCred(),{productId:p.id,variant:vi,ref:ref,fields,requestId:pendingRequest.id,expectedCents:total,expectedPaidCents:paid,currency:currency.toUpperCase(),expectedFx:fx})).then(function(res){
      if(res.ok){
        pendingRequest=null;hideLayers();history.replaceState(null,'');
        openAcct("purchases");showOrderConfirmation([res.id]);
      }else{
        if(["balance","nostock","auth","fields","product","price_changed","review_required","funding_changed","ref","order_fields","currency"].includes(res.error)) pendingRequest=null;
        msg.textContent=res.error==="nostock"?"نفد المخزون حاليا.":res.error==="balance"?"الرصيد لا يكفي.":["price_changed","funding_changed"].includes(res.error)?"السعر أو الرصيد تغيّر. حدّث الصفحة وراجع السعر قبل الطلب.":"تعذر تأكيد الطلب. راجع مشترياتك قبل المحاولة.";msg.hidden=false;if(checkoutReview)reviewError(msg.textContent);
      }
    }).catch(function(){msg.textContent="تعذر تأكيد النتيجة. راجع مشترياتك ثم أعد المحاولة لنفس الطلب إن لزم.";msg.hidden=false;if(checkoutReview)reviewError(msg.textContent);}).finally(function(){purchasePending=false;btn.removeAttribute("aria-busy");updateBuyBtn();});
  }

  function applyTheme(theme) {
    document.body.classList.toggle("light", theme === "light");
    localStorage.setItem("theme", theme);
    var btn = $("#themeBtn");
    if (btn) btn.innerHTML = theme === "light" ? ic("moon") : ic("sun");
  }

  // Touch browsers may not paint :active until release. Mark the pressed control immediately.
  function bindPressFeedback(){
    let press=null;
    const clear=()=>{if(press){press.el.removeAttribute('data-pressed');press=null;}};
    const opts={capture:true,passive:true};
    document.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0)return;
      clear();
      const el=e.target.closest('button:not(:disabled),a[href],.card[data-id]:not(.soon)');
      if(!el||el.closest('[aria-disabled="true"]'))return;
      press={el,id:e.pointerId,x:e.clientX,y:e.clientY};el.setAttribute('data-pressed','');
    },opts);
    document.addEventListener('pointermove',e=>{if(press&&press.id===e.pointerId&&(Math.abs(e.clientX-press.x)>9||Math.abs(e.clientY-press.y)>9))clear();},opts);
    for(const name of ['pointerup','pointercancel'])document.addEventListener(name,e=>{if(press?.id===e.pointerId)clear();},opts);
    window.addEventListener('blur',clear);
  }

  document.addEventListener("DOMContentLoaded", function () {
    bindPressFeedback();drawerState(false);
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden&&acct&&!$('#acctModal').hidden&&['order','purchases'].includes($('#acctView').dataset.view))refreshAccount();
    });
    $('#agentApplyForm').addEventListener('submit',async e=>{
      e.preventDefault();const form=e.currentTarget,submit=form.querySelector('button'),msg=$('#agentApplyStatus');if(submit.disabled)return;
      const fields=new FormData(form),phone=window.souqContacts.phone(fields.get('phone'));
      if(!phone){msg.textContent=en('أدخل رقم تواصل صحيحاً.','Enter a valid phone number.');return;}
      submit.disabled=true;msg.textContent=en('جارٍ الإرسال…','Sending…');
      try{const result=await walletCall('apply_to_be_agent',{name:fields.get('name'),phone,area:fields.get('area'),website:fields.get('website'),consent:fields.has('consent')});
        if(result.ok){form.reset();msg.textContent=en('تم استلام طلبك للمراجعة.','Your application was received.');}
        else if(result.error==='duplicate'){msg.textContent=en('سبق استلام طلب بهذا الرقم مؤخراً.','A recent application already used this number.');}
        else if(result.error==='closed'){msg.textContent=en('التقديم مغلق الآن.','Applications are closed.');}
        else if(result.error==='fields'){msg.textContent=en('راجع الاسم ورقم التواصل.','Check your name and phone number.');}
        else msg.textContent=en('تعذّر استلام الطلب. حاول لاحقاً.','Could not accept the application. Try again later.');
      }catch{msg.textContent=en('تعذّر تأكيد الإرسال. حاول لاحقاً.','Could not confirm submission. Try again later.');}
      finally{submit.disabled=false;}
    });
    const top=$('.site-head');
  document.body.classList.add('shared-store-header');
    const bottom=$('#bnav');
    const placePanels=()=>{const st=document.documentElement.style;st.setProperty('--store-header-height',top.getBoundingClientRect().height+'px');st.setProperty('--store-nav-height',bottom.getBoundingClientRect().height+'px');};
    placePanels();window.addEventListener('load',placePanels);window.addEventListener('orientationchange',placePanels);if('ResizeObserver' in window){const layout=new ResizeObserver(placePanels);layout.observe(top);layout.observe(bottom);}else window.addEventListener('resize',placePanels);
    $("#orderConfirmationTrack").addEventListener("click",()=>{
      const row=$$("#purchasesList [data-order-id]").find(x=>confirmedOrderIds.includes(x.dataset.orderId));
      if(row)openOrder(row.dataset.orderId);
      else toast(en('جاري تحديث الطلبات، حاول بعد لحظة.','Orders are updating. Try again in a moment.'));
    });
    $('#mOrderFields').addEventListener('input',()=>{$('#mOrderMsg').hidden=true;});
    $('#purchasesList').addEventListener('click',async e=>{const b=e.target.closest('[data-open-order]');if(b){openOrder(b.dataset.openOrder);return;}const copy=e.target.closest('[data-copy-order]');if(!copy)return;const ok=await copyOrderText(copy.dataset.copyOrder,$('#purchasesList'));toast(ok?en('تم نسخ رقم الطلب','Order number copied'):en('تعذّر النسخ','Could not copy'));});
    $('#purchaseFilters').addEventListener('click',e=>{const b=e.target.closest('[data-purchase-filter]');if(!b)return;purchaseFilter=b.dataset.purchaseFilter;renderPurchaseCards();});
    $('#panelOrder').addEventListener('click',async e=>{
      const b=e.target.closest('[data-order-action]');if(!b||!orderSelection)return;
      const action=b.dataset.orderAction,id=orderSelection;
      if(action==='list'){returnToOrders();return;}
      if(action==='repeat'||action==='package'){
        const order=acctData?.purchases?.find(p=>p.id===id), product=originalPackage(order);
        if(!product){toast(en('الباقة لم تعد متاحة.','This package is no longer available.'));return;}
        if(action==='repeat'&&!(order.status==='complete'&&order.deliveryRecorded===true))return;
        openModal(product,false,order.variant);closeAcct();document.body.style.overflow='hidden';return;
      }
      if(action==='refresh'){b.disabled=true;b.setAttribute('aria-busy','true');const ok=await refreshAccount();b.disabled=false;b.removeAttribute('aria-busy');if(orderSelection===id)toast(ok?en('تم التحقق من حالة الطلب','Checked order status'):en('تعذّر تحديث حالة الطلب','Could not refresh order status'));return;}
      const value=action==='copy-id'?id:$('#panelOrder .code-line')?.textContent;
      if(!value)return;
      b.setAttribute('aria-busy','true');
      const result=await copyOrderText(value);
      b.removeAttribute('aria-busy');if(orderSelection!==id)return;
      const done=en('تم النسخ','Copied'), failure=en('تعذّر النسخ. حدّد الرقم بالضغط المطوّل.','Could not copy. Press and hold the number to select it.');
      const current=$('#panelOrder [data-order-action="'+action+'"]');
      if(action==='copy-id'){
        const status=$('#odCopyStatus');if(!status)return;status.textContent=result?done:failure;
        if(result&&current){current.dataset.copied='true';setTimeout(()=>{delete current.dataset.copied;},1400);}
      }else toast(result?done:failure);
    });
    const profileForm=$('#profileForm'),profileName=$('#profileName'),profileSave=$('#profileSave'),profileStatus=$('#profileStatus');
    let profileSaving=false;
    const statusProfile=text=>{profileStatus.hidden=!text;profileStatus.textContent=text;};
    const profileContact=$('#profileContact'),profilePassword=$('#profilePassword'),profilePassArea=$('#profilePasswordArea');
    function contactChanged(){return profileContact.value.trim().replace(/[^0-9+]/g,'')!==(acctData?.contactPhone||'');}
    profileForm.addEventListener('input',()=>{profileForm.dataset.dirty='true';profilePassArea.hidden=!contactChanged()||profileContact.readOnly;profilePassword.required=!profilePassArea.hidden;});
    $('#profileCancel').addEventListener('click',()=>{delete profileForm.dataset.dirty;profilePassword.value='';profilePassword.required=false;profilePassArea.hidden=true;statusProfile('');renderAccount();});
    profileForm.addEventListener('submit',async e=>{
      e.preventDefault();if(!acct||!acctData||profileSaving)return;
      const name=profileName.value.trim(),phone=profileContact.value.trim(),changed=contactChanged();if(!name){profileName.focus();return;}
      if(changed&&!profilePassword.value){profilePassArea.hidden=false;profilePassword.focus();return;}
      const owner=acct, payload=Object.assign(acctCred(),{name,city:$('#profileCity').value,address:$('#profileAddress').value},changed?{contactPhone:phone,reAuth:profilePassword.value}:{});
      profilePassword.value='';profileSaving=true;profileSave.disabled=true;$('#profileCancel').disabled=true;
      for(const input of profileForm.querySelectorAll('input'))input.disabled=true;
      profileForm.setAttribute('aria-busy','true');statusProfile(en('جارٍ الحفظ…','Saving…'));
      try{
        const result=await walletCall('profile_update',payload);
        if(owner!==acct)return;
        if(!result.ok){statusProfile(result.error==='profile_reauth'?en('كلمة المرور غير صحيحة أو لا يمكن تعديل رقم التواصل لهذا الحساب.','Incorrect password, or contact number changes are unavailable for this account.'):result.error==='auth'?en('سجّل الدخول من جديد لحفظ البيانات.','Sign in again to save your details.'):en('راجع بيانات الحساب وحاول مرة أخرى.','Check your details and try again.'));return;}
        ++refreshVersion;delete profileForm.dataset.dirty;profilePassword.required=false;profilePassArea.hidden=true;acctData={...acctData,name:result.name,city:result.city,address:result.address,contactPhone:result.contactPhone};renderAccount();
        statusProfile(en('تم حفظ البيانات','Details saved'));refreshAccount();
      }catch{if(owner===acct)statusProfile(en('تعذّر الاتصال. حاول مرة أخرى.','Could not connect. Try again.'));}
      finally{profileSaving=false;profileSave.disabled=false;$('#profileCancel').disabled=false;for(const input of profileForm.querySelectorAll('input'))input.disabled=false;profileForm.removeAttribute('aria-busy');}
    });
    $("#toastUndo").addEventListener("click",()=>{const undo=undoAdd;undoAdd=null;undo?.();});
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
      const best=$('#bestSec'),target=best.hidden?$('#sections'):best;
      target.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth',block:'start'});
    });

    const configFrom=url=>fetch(url).then(r=>{if(!r.ok)throw Error('catalog');return r.json();}).then(cfg=>{if(!Array.isArray(cfg?.products))throw Error('catalog');return cfg;});
    const remoteUrl="/api/config?t="+Date.now();
    const catalogReady=configFrom("config.json").then(local=>{
      applyConfig(local);initGoogle();
      return configFrom(remoteUrl).then(remote=>{if(JSON.stringify(remote)!==JSON.stringify(local)){applyConfig(remote);initGoogle();}}).catch(()=>{});
    },()=>configFrom(remoteUrl).then(cfg=>{applyConfig(cfg);initGoogle();})).catch(()=>{
      const section=$('#sections');section.removeAttribute('aria-busy');
      section.textContent=en('تعذّر تحميل المنتجات. حدّث الصفحة للمحاولة من جديد.','Could not load products. Refresh to try again.');
    });

    $("#currencySelect").addEventListener("change",function(){setCur(this.value);});
    $("#walletCurrency").addEventListener("change",function(){setCur(this.value);});
    function restoreView(view){
      clearTimeout(navScrollTimer);navScrollTimer=null;restoringNav=true;
      try{
        if(typeof view.search==='string'&&view.search!==state.search){
          state.search=view.search;$('#searchInput').value=state.search;$('#searchSuggestions').hidden=true;
          if(state.config)renderSections();
        }
        closeAcct();
        if(view.souqLayer==='modal'&&state.product?.id===view.product&&!$('#modal').hidden){
          if(Number.isFinite(view.scroll))$('#modal .modal-card').scrollTop=view.scroll;
        }else{
          hideLayers();$('#codeModal').hidden=true;
          if(view.souqLayer==='drawer')openDrawer(true);
          if(view.souqLayer==='cart')openCart(true);
          if(view.souqLayer==='account')openAcct(view.view,view);
          if(view.souqLayer==='modal'&&state.config){
            const product=visibleProducts().find(p=>p.id===view.product&&p.available!==false);
            if(product){openModal(product,true,view.package);if(Number.isFinite(view.scroll))$('#modal .modal-card').scrollTop=view.scroll;}
          }
        }
        if(state.config)scrollCatalog(view);
        if(!view.souqLayer)backMotion($('#sections'));
        const active={drawer:'bnCats',account:view.view==='purchases'||view.view==='order'?'bnOrders':view.view==='profile'?'bnAcct':'bnWallet'}[view.souqLayer]||'bnHome';
        bnActivate(active);
      }finally{restoringNav=false;}
    }
    window.addEventListener('popstate',e=>{
      if($('#storeConfirm').open)$('#storeConfirm').close('cancel');
      if(checkoutReview){const same=e.state?.souqLayer===checkoutReview.origin?.souqLayer&&e.state?.product===checkoutReview.origin?.product;closeReview(true);if(same)return;}
      if(e.state?.souqLayer==='checkoutReview'){history.replaceState({...e.state.parent,y:e.state.y,search:e.state.search},'');}
      restoreView(history.state||{});
    });
    const queueScrollSave=()=>{if(restoringNav||navScrollTimer)return;navScrollTimer=setTimeout(()=>{navScrollTimer=null;saveNavigation();},300);};
    window.addEventListener('scroll',queueScrollSave,{passive:true});
    scrollRoot().addEventListener('scroll',queueScrollSave,{passive:true});
    $('#modal .modal-card').addEventListener('scroll',queueScrollSave,{passive:true});
    window.addEventListener('pagehide',saveNavigation);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)saveNavigation();});
    history.scrollRestoration='manual';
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
      clearTimeout(searchT);searchSuggestions();
      searchT = setTimeout(function () { state.search = e.target.value;if(state.config)renderSections(); }, 150);
    });

    const searchInput=$('#searchInput'),suggestions=$('#searchSuggestions');
    searchInput.addEventListener('focus',searchSuggestions);
    searchInput.addEventListener('keydown',e=>{if(e.key==='Escape')suggestions.hidden=true;if(e.key==='ArrowDown'&&!suggestions.hidden){e.preventDefault();suggestions.querySelector('button')?.focus();}});
    suggestions.addEventListener('keydown',e=>{if(e.key==='Escape'){searchInput.focus();suggestions.hidden=true;}});
    document.addEventListener('focusin',e=>{if(e.target!==searchInput&&!suggestions.contains(e.target))suggestions.hidden=true;});
    document.addEventListener('pointerdown',e=>{if(e.target!==searchInput&&!suggestions.contains(e.target))suggestions.hidden=true;},{passive:true});
    suggestions.addEventListener('click',e=>{
      const b=e.target.closest('[data-suggestion]');if(!b)return;
      const p=visibleProducts().find(p=>p.id===b.dataset.suggestion&&p.available!==false);if(!p)return;
      clearTimeout(searchT);state.search=searchInput.value;renderSections();suggestions.hidden=true;searchInput.blur();openModal(p);
    });
    document.addEventListener('click',e=>{
      const b=e.target.closest('[data-favorite]');if(!b)return;
      const id=b.dataset.favorite,on=!favorites.has(id);
      if(on&&favorites.size>=500){toast(en('بلغت حد المفضلة','Favorites limit reached'));return;}
      if(on)favorites.add(id);else favorites.delete(id);
      try{localStorage.setItem('souq-favorites',JSON.stringify([...favorites]));}catch{}
      for(const el of $$('[data-favorite]'))if(el.dataset.favorite===id){el.setAttribute('aria-pressed',String(on));el.textContent=on?'♥':'♡';}
      toast(on?en('أضيف للمفضلة','Added to favorites'):en('أزيل من المفضلة','Removed from favorites'));
      if(matchMedia('(prefers-reduced-motion:no-preference)').matches)b.animate([{scale:1},{scale:1.18},{scale:1}],{duration:190});
    });
    $("#sections").addEventListener("click", function (e) {
      if(e.target.closest("[data-favorite]"))return;
      var c = e.target.closest(".card");
      if (!c) return;
      var p = (state.config.products || []).find(function (x) { return x.id === c.getAttribute("data-id"); });
      if (p && p.available !== false) openModal(p);
    });
    $("#mVariants").addEventListener("click", function (e) {
      var b = e.target.closest(".variant");
      if (!b) return;
      state.variant = parseInt(b.getAttribute("data-i"), 10) || 0;
      resetProductQuote();renderVariants();
    });
    $("#modalClose").addEventListener("click", closeModal);
    $("#modal").addEventListener("click", function (e) { if (e.target === $("#modal")) closeModal(); });

    $("#menuBtn").addEventListener("click", function () { if($("#drawer").hidden)openDrawer();else closeAll(); });
    function goHome(e) {
      if (e) e.preventDefault();
      hideLayers(); closeAcct();
      history.replaceState({y:0,search:state.search},"",location.pathname);
      $("#modal").hidden = true; $("#codeModal").hidden = true;
      document.body.style.overflow = "";
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    $("#brandHome").addEventListener("click", goHome);
    $("#drawerBrand").addEventListener("click", function(e){goHome(e);var d=$("#drawer");if(d)d.hidden=true;var o=$("#drawerClose");o&&o.click();});
    $("#drawerHome").addEventListener("click", goHome);
    $("#acctHome").addEventListener("click", goHome);
    $("#drawerClose").addEventListener("click", closeAll);
    updateAuthUI();
    $("#tabLogin").addEventListener("click", function () { setAuthMode("login"); });
    $("#tabSignup").addEventListener("click", function () { setAuthMode("signup"); });
    $('#googleRetry').addEventListener('click',()=>{googleReady='';loadGsi();});
    loadGsi();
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
        if (acct) {logout();closeAll();} else openAcct();
        return;
      }
      var g = b.getAttribute("data-goto");
      if (g) openAcct(g);
    });
    var aboutToggle=$('#dAboutBtn'),aboutGroup=$('#dAboutSub');
    aboutToggle.addEventListener('click',()=>{const open=aboutGroup.hidden;aboutGroup.hidden=!open;aboutToggle.setAttribute('aria-expanded',String(open));aboutToggle.classList.toggle('open',open);});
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
      goHome();
      var el = document.getElementById("cat-" + b.getAttribute("data-cat"));
      if (el) setTimeout(function () { el.scrollIntoView({ behavior: "smooth", block: "start" }); }, 60);
    });
    var hrBtn = $("#headRegister");
    if (hrBtn) hrBtn.addEventListener("click", function () { setAuthMode("signup"); openAcct(); });

    $("#cartBtn").addEventListener("click", openCart);
    $("#cartClose").addEventListener("click", closeAll);

    $("#acctBtn").addEventListener("click", openAcct);
    $("#acctExit").addEventListener("click",exitAccount);
    $("#acctModal").addEventListener("click", function (e) { if (e.target === $("#acctModal")) exitAccount(); });
    $('#aPin').addEventListener('input',()=>{if(authMode==='signup'){updateStrength();$('#aPin').removeAttribute('aria-invalid');$('#authError').hidden=true;}});
    $("#accountCredentials").addEventListener("submit",e=>{e.preventDefault();authGo();});
    function forgotSupport(){
      const el=$('#forgotSupport'),phone=window.souqContacts.phone(state.config?.store?.support);
      el.textContent=en('ما عندك بريد مؤكد أو ما وصل الرابط؟ تواصل مع الدعم الفني.','No verified email or no link? Contact store support.');
      if(phone){const a=document.createElement('a'),chat=window.souqContacts.whatsapp(phone);a.href=chat||'tel:'+phone;if(chat){a.target='_blank';a.rel='noopener noreferrer';}a.dir='ltr';a.textContent=(chat?'WhatsApp · ':'')+phone;el.append(' ',a);}
    }
    $('#forgotPassword').addEventListener('click',async()=>{
      const form=$('#forgotForm');form.hidden=!form.hidden;if(form.hidden)return;
      forgotSupport();
      $('#forgotStatus').textContent=en('جاري التحقق من توفر خدمة الاسترداد…','Checking recovery availability…');$('#forgotSend').disabled=true;
      try{recoveryEnabled=(await walletCall('recovery_status')).enabled===true;}catch{recoveryEnabled=false;}
      $('#forgotSend').disabled=!recoveryEnabled;$('#forgotEmail').disabled=!recoveryEnabled;
      $('#forgotSend').hidden=$('#forgotEmail').hidden=$('#forgotLabel').hidden=!recoveryEnabled;
      $('#forgotStatus').textContent=recoveryEnabled?'':en('إرسال روابط الاسترداد بالبريد غير مفعّل حالياً.','Recovery emails are not enabled yet.');
      if(recoveryEnabled)$('#forgotEmail').focus();
    });
    $('#forgotForm').addEventListener('submit',async e=>{
      e.preventDefault();const button=$('#forgotSend');if(button.disabled||!recoveryEnabled)return;button.disabled=true;
      try{await walletCall('recovery_reset_request',{recoveryEmail:$('#forgotEmail').value.trim()});$('#forgotStatus').textContent=en('إذا كان البريد مؤكداً لهذا الحساب، سيصلك رابط الاسترداد. راجع البريد غير المرغوب أيضاً.','If this email is verified for the account, a reset link will arrive. Check spam as well.');}
      catch{$('#forgotStatus').textContent=en('تعذر الاتصال، حاول مرة أخرى.','Could not connect. Try again.');}finally{button.disabled=false;}
    });
    $('#verifyRecoveryEmail').addEventListener('click',async()=>{
      const button=$('#verifyRecoveryEmail'),msg=$('#recoveryProfileStatus'),owner=acct;
      if(button.disabled||!owner)return;button.disabled=true;
      try{const r=await walletCall('recovery_verify_request',acctCred());if(owner!==acct)return;msg.textContent=r.ok?en('أرسلنا رابط التأكيد إلى بريد التسجيل.','We sent a verification link to your sign-in email.'):r.error==='rate'?en('حاول مرة أخرى لاحقاً.','Try again later.'):en('تعذّر إرسال رابط التأكيد. تواصل مع الدعم.','Could not send the link. Contact support.');}
      catch{if(owner===acct)msg.textContent=en('تعذّر الاتصال.','Could not connect.');}finally{button.disabled=false;}
    });

    $("#authSwitch").addEventListener("click", function () { setAuthMode(authMode === "login" ? "signup" : "login"); });
    $("#acctLogout").addEventListener("click", logout);
    var redeemId=null;
    $("#redeemPoints").addEventListener("click",async function(){
      var b=this,r=acctData?.rewards,msg=$("#rewardMsg");if(b.disabled||!r?.min)return;
      const owner=acct;if(!redeemId&&!await storeConfirm(en('استبدال النقاط','Redeem points'),b.textContent))return;
      if(!owner||acct!==owner||b.disabled||$('#acctModal').hidden)return;
      redeemId ||= crypto.randomUUID();b.disabled=true;b.setAttribute("aria-busy","true");b.textContent=en("جارٍ استبدال النقاط…","Redeeming points…");msg.textContent="";
      walletCall('redeem_points',Object.assign(acctCred(),{requestId:redeemId})).then(x=>{redeemId=null;msg.textContent=x.ok?'تم الاستبدال إلى رصيد شراء منفصل.':'تعذر الاستبدال.';refreshAccount();}).catch(()=>{msg.textContent='تعذر تأكيد الاستبدال. أعد المحاولة للتحقق.';}).finally(()=>{b.removeAttribute("aria-busy");renderRewards(acctData?.rewards||{});});
    });
    $("#topupGo").addEventListener("click", topupGo);
    $('#orderWalletMore').addEventListener('click',()=>{walletRequestsExpanded=!walletRequestsExpanded;renderWalletOrders();});
    $('#topupDoneOrders').addEventListener('click',()=>{
      if(!acct)return;
      bnActivate('bnOrders');openAcct('purchases');
      requestAnimationFrame(()=>{
        const row=$$('#orderWalletRows [data-topup-order]').find(t=>t.dataset.topupOrder===lastSubmittedTopup)||$('#orderWalletHeading');
        row.scrollIntoView({block:'start'});row.focus({preventScroll:true});
      });
    });
    $("#topupDoneOk").addEventListener("click", function () { $("#topupDone").hidden = true; });
    $("#pcCopy").addEventListener("click", function () {
      var n = $("#pcNumber").textContent.trim();
      if (!n || n === "—") return;
      var done=()=>toast(en("تم نسخ رقم الحساب ✓","Account number copied ✓"));
      var failed=()=>toast(en("تعذّر النسخ. انسخ الرقم يدوياً.","Couldn't copy. Select the number to copy it manually."));
      if(navigator.clipboard?.writeText)navigator.clipboard.writeText(n).then(done,failed);
      else {var t=document.createElement("textarea");t.value=n;document.body.appendChild(t);t.select();var ok=false;try{ok=document.execCommand("copy");}catch(e){}t.remove();(ok?done:failed)();}
    });
    var walletTransferRequest = null;
    $("#trAmount").addEventListener("input", transferEquivalents);
    $("#trGo").addEventListener("click", async function () {
      if(!acctData?.canTransfer)return;
      var to = $("#trTo").value.trim();
      var amount = parseFloat($("#trAmount").value);
      var msg = $("#trMsg");
      msg.hidden = true;
      if (!/^[0-9]{1,15}$/.test(to) || !(amount > 0)) { msg.textContent = "اكتب رقم هاتف المستلم والمبلغ."; msg.hidden = false; return; }
      var btn = $("#trGo");
      if (btn.disabled) return;
      var sig=JSON.stringify([acct?.email || acct?.phone,to,amount]);
      if (walletTransferRequest && walletTransferRequest.sig!==sig) {msg.textContent="راجع السجل لحسم التحويل السابق أولا.";msg.hidden=false;return;}
      const owner=acct;if(!walletTransferRequest&&!await storeConfirm(en('تأكيد التحويل','Confirm transfer'),en('تحويل $'+amount+' إلى الحساب أو الهاتف '+to,'Transfer $'+amount+' to account or phone '+to)))return;
      if(!owner||acct!==owner||!acctData?.canTransfer||btn.disabled||$('#acctModal').hidden)return;
      walletTransferRequest ||= {sig,id:crypto.randomUUID()};
      btn.disabled = true; btn.setAttribute("aria-busy","true");btn.textContent = "جارٍ الإرسال…";
      walletCall("transfer", Object.assign(acctCred(), { to: to, amount: amount, requestId:walletTransferRequest.id })).then(function (res) {
        btn.disabled = false; btn.removeAttribute("aria-busy");btn.textContent = "إرسال التحويل";
        if (res.ok) {
          walletTransferRequest=null;
          msg.textContent = "تم التحويل إلى " + (res.toName || to) + ". المرجع: " + (res.transferId || "");
          $("#trTo").value = ""; $("#trAmount").value = ""; transferEquivalents();
          refreshAccount();
        } else {
          if (["recipient","balance","denied","auth","fields"].includes(res.error)) walletTransferRequest=null;
          msg.textContent = res.error === "recipient" ? "الرقم غير مسجل في المتجر." : res.error === "balance" ? "رصيدك غير كافٍ لهذا التحويل." : res.error === "denied" ? "صلاحية التحويل غير مفعلة لحسابك — تواصل مع المتجر." : "تعذر التحويل، حاول مجددا.";
        }
        msg.hidden = false;
      }).catch(function () {
        btn.disabled = false; btn.removeAttribute("aria-busy");btn.textContent = "إرسال التحويل";
        msg.textContent = "تعذر تأكيد النتيجة. راجع السجل أو أعد نفس الطلب."; msg.hidden = false;
      });
    });
    $("#tpMethods").addEventListener("click", function (e) {
      var b = e.target.closest(".tp-chip");
      if (!b) return;
      selMethod = parseInt(b.getAttribute("data-i"), 10) || 0;
      renderPayMethods();
    });
    $("#walletBack").addEventListener('click',function(){showAcctView(this.dataset.target);backMotion($('#acctView'));});
    $("#acctOpenWallet").addEventListener('click',()=>showAcctView('wallet'));
    document.querySelectorAll('.wallet-actions button').forEach(b=>b.addEventListener('click',()=>showAcctView(b.dataset.goto)));
    $("#tpReceipt").addEventListener("change", function () {
      var f = this.files[0];
      if (!f) { $("#tpPreview").hidden = true; $("#tpFileName").hidden = true; $("#tpReceiptBox").classList.remove("has-file"); return; }
      $("#tpFileName").textContent = f.name;
      $("#tpFileName").hidden = false;
      $("#tpReceiptBox").classList.add("has-file");
      compressReceipt(f).then(function (d) { receiptData = d; $("#tpPreview").src = d; $("#tpPreview").hidden = false; })
        .catch(function () { $("#tpPreview").hidden = true; toast("تعذر قراءة الصورة"); });
    });
    const cancelReview=()=>{if(!checkoutReview||$('#checkoutReviewBack').disabled)return;history.back();};
    $('#checkoutReviewBack').addEventListener('click',cancelReview);$('#checkoutReviewCancel').addEventListener('click',cancelReview);
    $('#checkoutReviewGo').addEventListener('click',async()=>{
      const review=checkoutReview;if(!review||$('#checkoutReviewGo').disabled)return;
      $('#checkoutReviewError').hidden=true;reviewBusy(true);
      try{await review.submit();}finally{if(checkoutReview===review){reviewBusy(false);if(review.stale)$('#checkoutReviewGo').disabled=true;}}
    });
    $("#mBuy").addEventListener("click", buyNow);
    $("#mAddCart").addEventListener("click",addCart);
    for(const id of ['mCoupon','mQty','mInput','mOrderFields'])$('#'+id).addEventListener('input',()=>{resetProductQuote();if(state.product)renderVariants();});
    $('#mCouponApply').addEventListener('click',()=>{if(!acct){openAcct();return;}const terms=productTerms();if(terms?.coupon)getProductQuote(terms);});
    $("#cartQuote").addEventListener("click",()=>cartRun(false));
    $("#cartPay").addEventListener("click",()=>cartRun(true));
    $("#cartCoupon").addEventListener("input",()=>{$("#cartMsg").hidden=true;invalidateCart();renderCart();});
    $("#cartItems").addEventListener("change",e=>{var x=e.target.closest(".ci-qty"),n=x&&Number(x.value);if(!x||cartBusy||cartRequest)return;if(Number.isInteger(n)&&n>=1&&n<=25){state.cart[Number(x.dataset.i)].qty=n;saveCart();invalidateCart();}renderCart();});
    $("#codeClose").addEventListener("click", function () { $("#codeModal").hidden = true; document.body.style.overflow = ""; });
    $("#codeCopy").addEventListener("click", function () {
      var t = $("#codeValue").textContent;
      if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { toast("تم نسخ الكود"); });
    });
    setAuthMode("login");
    if (acct) refreshAccount();
    renderHomeWallet();

    /* Restore this tab's current entry after catalog layout is ready. */
    const q=new URLSearchParams(location.search),go=q.get('go');
    const prior=q.get('from');
    let fromPage=false;
    if(priorPages.includes(prior)&&document.referrer){
      const ref=new URL(document.referrer);
      fromPage=ref.origin===location.origin&&ref.pathname==='/'+prior;
      try{if(!fromPage&&ref.origin===location.origin&&q.has('u')&&sessionStorage.getItem('souq-reload-origin')===prior)fromPage=true;sessionStorage.removeItem('souq-reload-origin');}catch{}
    }
    let initialView=history.state;
    if(initialView?.souqLayer==='checkoutReview'){
      initialView={...initialView.parent,y:initialView.y,search:initialView.search};
      history.replaceState(initialView,'');
    }
    if(!initialView&&go){
      if(go==='signup')setAuthMode('signup');
      initialView={...(go==='cart'?{souqLayer:'cart'}:{souqLayer:'account',view:acctViews.includes(go)&&go!=='order'?go:'profile'}),direct:true,fromPage};
      history.replaceState(initialView,'');
    }
    catalogReady.then(()=>{
      catalogPending=false;
      if(initialView&&history.state?.souqLayer===initialView.souqLayer&&history.state?.product===initialView.product&&history.state?.view===initialView.view&&history.state?.order===initialView.order)restoreView(initialView);
    });
    if (!Number.isFinite(initialView?.y)&&location.hash && location.hash.indexOf("#cat-") === 0) {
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
      state.search = ""; $("#searchInput").value = "";suggestions.hidden=true;
      renderSections();
      var el = document.getElementById("cat-" + b.getAttribute("data-cat"));
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    $("#bestRow").addEventListener("click", function (e) {
      if(e.target.closest("[data-favorite]"))return;
      var c = e.target.closest("[data-id]");
      if (!c || !state.config) return;
      var p = (state.config.products || []).find(function (x) { return x.id === c.getAttribute("data-id"); });
      if (p && p.available !== false) openModal(p);
    });
    $("#hwTopup").addEventListener("click", function () { openAcct("topup"); });
    $("#hwTxns").addEventListener("click", function () { openAcct("txns"); });
    $("#hwLogin").addEventListener("click", function () { openAcct("wallet"); });
    $("#headWallet").addEventListener("click", function () { openAcct("wallet"); });
    function bnActivate(id) {
      $$("#bnav .bn-item").forEach(function (x) { x.classList.toggle("on", x.id === id); });
    }
    $("#bnHome").addEventListener("click", function () { bnActivate("bnHome"); goHome(); });
    $("#bnCats").addEventListener("click", function () { if(!$("#drawer").hidden){closeAll();bnActivate("bnHome");return;}bnActivate("bnCats");openDrawer(); });
    $("#bnOrders").addEventListener("click", function () { bnActivate("bnOrders"); openAcct("purchases"); });
    $("#bnWallet").addEventListener("click", function () { bnActivate("bnWallet"); openAcct("wallet"); });
    $("#bnAcct").addEventListener("click", function () { bnActivate("bnAcct"); openAcct("profile"); });
    $("#cartItems").addEventListener("click", function (e) {
      var b = e.target.closest(".ci-del");
      if (!b || cartBusy || cartRequest) return;
      invalidateCart();
      state.cart.splice(parseInt(b.getAttribute("data-i"), 10), 1);
      saveCart(); renderCart();
    });
  });
})();
