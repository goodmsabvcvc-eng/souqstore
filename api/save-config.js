export default async function handler(req, res) {
  if (req.method !== "POST") { res.status(405).json({ ok: false }); return; }
  const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
  const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
  const REPO = process.env.REPO || "goodmsabvcvc-eng/souqstore";
  const BRANCH = process.env.BRANCH || "main";
  if (!GITHUB_TOKEN || !ADMIN_PASSWORD) { res.status(500).json({ ok: false }); return; }

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = null; } }
  if (!body || typeof body.password !== "string" || body.password !== ADMIN_PASSWORD) {
    res.status(401).json({ ok: false, error: "auth" }); return;
  }
  if (body.check === true) { res.status(200).json({ ok: true }); return; }

  const config = body.config;
  const invalid = validateConfig(config);
  if (invalid) { res.status(400).json({ ok: false, error: invalid }); return; }

  const headers = {
    Authorization: "Bearer " + GITHUB_TOKEN,
    Accept: "application/vnd.github+json",
    "Content-Type": "application/json",
    "User-Agent": "souqstore-admin"
  };
  const api = "https://api.github.com/repos/" + REPO + "/contents/config.json";
  try {
    const cur = await fetch(api + "?ref=" + encodeURIComponent(BRANCH), { headers });
    if (!cur.ok) { res.status(502).json({ ok: false, error: "read" }); return; }
    const sha = (await cur.json()).sha;
    if (body.revision !== sha) {res.status(409).json({ok:false,error:"stale"});return;}
    const content = Buffer.from(JSON.stringify(config, null, 2) + "\n", "utf8").toString("base64");
    const put = await fetch(api, {
      method: "PUT", headers,
      body: JSON.stringify({ message: "Update store settings", content, sha, branch: BRANCH })
    });
    if (!put.ok) { res.status(502).json({ ok: false, error: "write" }); return; }
    const out = await put.json();
    res.status(200).json({ ok: true, revision: out.content?.sha, commit: out.commit && out.commit.sha ? out.commit.sha.slice(0, 7) : null });
  } catch (e) {
    res.status(502).json({ ok: false, error: "net" });
  }
}

function validateConfig(c) {
  if (!c || typeof c !== "object" || Array.isArray(c)) return "shape";
  if (!c.store || typeof c.store.name !== "string" || typeof c.store.whatsapp !== "string") return "store";
  const validContacts=rows=>rows===undefined||(Array.isArray(rows)&&rows.length<=12&&rows.every(x=>x&&typeof x.label==='string'&&x.label.trim()&&x.label.length<=60&&typeof x.phone==='string'&&/^\+?[0-9]{7,15}$/.test(x.phone)));
  if(!validContacts(c.store.contacts))return 'contacts';
  if(c.agentProgram!==undefined&&(!c.agentProgram||Array.isArray(c.agentProgram)||typeof c.agentProgram.directoryVisible!=='boolean'||typeof c.agentProgram.recruiting!=='boolean'))return 'agent_program';
  if(c.store.logo){
    const logo=c.store.logo;
    if(typeof logo!=='string'||logo.length>1024)return 'logo';
    if(!/^assets\/[a-z0-9][a-z0-9._-]*\.(?:jpg|jpeg|png|webp|avif|gif)$/i.test(logo)){
      try{const u=new URL(logo);if(!/^https:\/\//i.test(logo)||u.protocol!=='https:'||u.username||u.password)return 'logo';}catch{return 'logo';}
    }
  }
  if(c.store.palette && (typeof c.store.palette.enabled!=='boolean'||!/^#[0-9a-f]{6}$/i.test(c.store.palette.accent)||!/^#[0-9a-f]{6}$/i.test(c.store.palette.secondary)))return 'palette';
  if(c.sideMenu!==undefined){
    const keys=['home','account','about','usage','agents','app','games'], m=c.sideMenu;
    if(!m||typeof m!=='object'||Array.isArray(m)||!Array.isArray(m.order)||m.order.length!==keys.length||new Set(m.order).size!==keys.length||m.order.some(k=>!keys.includes(k))||!Array.isArray(m.hidden)||m.hidden.length>keys.length||new Set(m.hidden).size!==m.hidden.length||m.hidden.some(k=>!keys.includes(k)))return 'side_menu';
  }
  if(c.authCopy!==undefined){
    const a=c.authCopy,keys=['loginTab','signupTab','loginTitle','signupTitle','loginIntro','signupIntro','loginButton','signupButton','loginSwitch','signupSwitch','googleHint'];
    if(!a||typeof a!=='object'||Array.isArray(a)||Object.entries(a).some(([k,v])=>!keys.includes(k)||!v||Object.keys(v).some(x=>x!=='ar'&&x!=='en')||typeof v.ar!=='string'||typeof v.en!=='string'||v.ar.length>220||v.en.length>220))return 'auth_copy';
  }
  if(c.home!==undefined){
    const h=c.home,blocks=['hero','categories','featured','wallet','features'],keys=['bestTitle','bannerNote','feat1Title','feat1Text','feat2Title','feat2Text','feat3Title','feat3Text','footerNote'];
    if(!h||typeof h!=='object'||!Array.isArray(h.order)||h.order.length!==blocks.length||new Set(h.order).size!==blocks.length||h.order.some(x=>!blocks.includes(x))||!Array.isArray(h.hidden)||h.hidden.length>blocks.length||h.hidden.some(x=>!blocks.includes(x))||!h.copy||typeof h.copy!=='object'||Array.isArray(h.copy)||Object.entries(h.copy).some(([key,v])=>!keys.includes(key)||!v||typeof v.ar!=='string'||typeof v.en!=='string'||v.ar.length>220||v.en.length>220))return 'home';
    if(h.notice!==undefined&&(!h.notice||typeof h.notice.visible!=='boolean'||!['announcement','contest','warning'].includes(h.notice.kind)))return 'home';
  }
  if(c.hero?.slides!==undefined){
    const validImage=image=>{
      if(typeof image!=='string'||image.length>1024)return false;
      if(image===''||/^assets\/[a-z0-9][a-z0-9._-]*\.(?:jpg|jpeg|png|webp|avif|gif)$/i.test(image))return true;
      try{const u=new URL(image);return /^https:\/\//i.test(image)&&u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}
    };
    if(!Array.isArray(c.hero.slides)||c.hero.slides.length>12||c.hero.slides.some(x=>!x||typeof x!=='object'||Array.isArray(x)||!validImage(x.image??'')||(!x.title&&!x.image)||['title','sub','cta'].some(k=>x[k]!==undefined&&(typeof x[k]!=='string'||x[k].length>500))))return 'hero_slides';
  }
  if(c.hero?.cover && !(/^https:\/\//.test(c.hero.cover)||/^assets\//.test(c.hero.cover)))return 'image';
  if (!c.currencies || typeof c.currencies.rate !== "number" || !(c.currencies.rate > 0)) return "currencies";
  const list=c.currencies.list || [];
  if(!Array.isArray(list)||list.length>20||list.some(x=>!x||!/^([A-Z]{3,5})$/.test(x.code)||['USD','SDG'].includes(x.code)||!Number.isFinite(x.rate)||x.rate<=0||typeof x.name!=='string')||new Set(list.map(x=>x.code)).size!==list.length)return 'currencies';
  if (!Array.isArray(c.categories) || !Array.isArray(c.products)) return "lists";
  if (c.categories.length > 30 || c.products.length > 200) return "lists";
  for (const cat of c.categories) {
    if (!cat || typeof cat.id !== "string" || typeof cat.name !== "string") return "categories";
  }
  for (const p of c.products) {
    if (!p || typeof p.id !== "string" || typeof p.name !== "string") return "products";
    if(!validContacts(p.contacts))return 'contacts';
    if(p.orderFields!==undefined&&(!Array.isArray(p.orderFields)||p.orderFields.length>6||new Set(p.orderFields.map(f=>f?.id)).size!==p.orderFields.length||p.orderFields.some(f=>!f||typeof f.id!=='string'||!/^f_[a-z0-9]{8,30}$/.test(f.id)||typeof f.label!=='string'||!f.label.trim()||f.label.length>80||!['text','tel','email','url'].includes(f.type)||typeof f.required!=='boolean'||(f.en?.label!==undefined&&(typeof f.en.label!=='string'||f.en.label.length>80)))))return 'order_fields';
    if (!Array.isArray(p.variants)||[p.showStock,p.showCoupon].some(x=>x!==undefined&&typeof x!=='boolean')) return "products";
    for (const v of p.variants) {
      if (!v || typeof v.name !== "string" || typeof v.price !== "number" || !(v.price >= 0)) return "variants";
      if(v.manualLimit!=null&&(!Number.isSafeInteger(v.manualLimit)||v.manualLimit<0||v.manualLimit>1000000))return "variants";
      if(v.compareAt!==undefined&&(!Number.isFinite(v.compareAt)||v.compareAt<=v.price))return 'variants';
      if(v.compareAtInput!==undefined&&(!Number.isFinite(v.compareAtInput)||v.compareAtInput<=0||!Number.isFinite(v.compareAt)))return 'variants';
      if(v.salePercent!=null&&(!Number.isFinite(v.salePercent)||v.salePercent<=0||v.salePercent>=100))return "variants";
    }
  }
  if(Object.hasOwn(c,'coupons') || c.products.some(p=>p.variants.some(v=>Object.hasOwn(v,'costUsd')))) return 'private_fields';
  for(const m of c.paymentMethods || []){
    if(m.proofMode!==undefined&&!['either','receipt','both'].includes(m.proofMode))return 'payment';
    if(m.fields!==undefined&&(!Array.isArray(m.fields)||m.fields.length>5||new Set(m.fields.map(x=>x?.id)).size!==m.fields.length||m.fields.some(f=>!f||!/^([a-z][a-z0-9_-]{0,23})$/.test(f.id)||typeof f.label!=='string'||!f.label.trim()||f.label.length>80||!['text','tel','url'].includes(f.type)||typeof f.required!=='boolean'||(f.en?.label!==undefined&&(typeof f.en.label!=='string'||f.en.label.length>80)))))return 'payment';
    if(m.detailType&&!['text','tel','url'].includes(m.detailType))return 'payment';
    if(m.link){try{if(new URL(m.link).protocol!=='https:')return 'payment';}catch{return 'payment';}}
  }
  const localized=[c.store,...c.categories,...c.products,...c.products.flatMap(p=>p.variants),...(c.hero?.slides||[]),...(c.paymentMethods||[])];
  if(localized.some(x=>x.en!=null && (typeof x.en!=='object'||Array.isArray(x.en)||Object.keys(x.en).length>8||Object.values(x.en).some(y=>typeof y!=='string'||y.length>500))))return 'translation';
  if (JSON.stringify(c).length > 200000) return "size";
  return null;
}
