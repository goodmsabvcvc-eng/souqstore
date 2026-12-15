import { createHash, randomUUID, randomBytes, randomInt, scryptSync, timingSafeEqual } from "crypto";
import * as mail from '../lib/recovery-mail.mjs';
import {waitUntil} from '../lib/host-runtime.mjs';

const REPO = process.env.DATA_REPO || "goodmsabvcvc-eng/souqstore-data";
const CONFIG_REPO = process.env.REPO || "goodmsabvcvc-eng/souqstore";
const TOKEN = process.env.GITHUB_TOKEN;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const HEADERS = {
  Authorization: "Bearer " + TOKEN,
  Accept: "application/vnd.github+json",
  "Content-Type": "application/json",
  "User-Agent": "souqstore-wallet"
};

const validNewPassword=p=>typeof p==='string'&&p===p.trim()&&Array.from(p).length>=8&&Array.from(p).length<=40&&/\p{L}/u.test(p)&&/\p{Nd}/u.test(p)&&!/[\p{Cc}\p{Cf}]/u.test(p);

function pinHash(phone, pin) {
  return createHash("sha256").update("souq|" + phone + "|" + pin).digest("hex");
}

async function readData() {
  const r = await fetch("https://api.github.com/repos/" + REPO + "/contents/data.json?ref=main", { headers: HEADERS });
  if (!r.ok) throw new Error("read");
  const j = await r.json();
  return { sha: j.sha, data: JSON.parse(Buffer.from(j.content, "base64").toString("utf8")) };
}

async function writeData(sha, data, message) {
  const content = Buffer.from(JSON.stringify(data, null, 2) + "\n", "utf8").toString("base64");
  const r = await fetch("https://api.github.com/repos/" + REPO + "/contents/data.json", {
    method: "PUT", headers: HEADERS,
    body: JSON.stringify({ message: message || "wallet update", content, sha, branch: "main" })
  });
  if (!r.ok) throw new Error("write");
}

// Run a read-modify-write cycle with retries: if two requests write at the
// same time, the loser's sha is stale and GitHub rejects it. Re-read and
// re-apply the mutation instead of failing the user.
// mutate(data) may return { abort, status, payload } to answer without writing,
// or any other object which is merged into the success response.
async function transact(message, mutate) {
  let lastErr = null;
  for (let i = 0; i < 5; i++) {
    const { sha, data } = await readData();
    const out = await mutate(data);
    if (out && out.abort) return out;
    try {
      await writeData(sha, data, message);
      return out || {};
    } catch (e) {
      lastErr = e;
      await new Promise(function (r) { setTimeout(r, 150 * (i + 1)); });
    }
  }
  throw lastErr || new Error("write");
}

async function readConfig() {
  const r = await fetch("https://api.github.com/repos/" + CONFIG_REPO + "/contents/config.json?ref=main", { headers: HEADERS });
  if (!r.ok) throw new Error("config");
  const j = await r.json();
  return JSON.parse(Buffer.from(j.content, "base64").toString("utf8"));
}

function findAccount(data, phone) {
  return data.accounts.find(function (a) { return a.phone === phone; });
}
function findAccountAny(data, key) {
  const k = String(key || "").trim();
  const kl = k.toLowerCase();
  return data.accounts.find(function (a) {
    return (a.phone && a.phone === k.replace(/[^0-9]/g, "")) || (a.acctNo && a.acctNo === k) || (a.email && a.email === kl);
  });
}
/* assign a unique account number to any account missing one */
async function ensureAcctNos() {
  const pre = await readData();
  if (!(pre.data.accounts || []).some(function (a) { return !a.acctNo; })) return;
  await transact("acctno backfill", function (data) {
    data.acctSeq = data.acctSeq || 100000;
    (data.accounts || []).forEach(function (a) { if (!a.acctNo) a.acctNo = String(++data.acctSeq); });
  });
}

function credentialMatches(a, pin){
  if(a.passwordV2){
    const [salt,hash]=a.passwordV2.split('$');if(!/^[0-9a-f]{32}$/.test(salt)||!(/^[0-9a-f]{128}$/.test(hash)))return false;
    const got=scryptSync(pin,Buffer.from(salt,'hex'),64);
    return timingSafeEqual(got,Buffer.from(hash,'hex'));
  }
  return Boolean((a.phone&&a.pinHash===pinHash(a.phone,pin))||(a.email&&a.pinHash===pinHash('e|'+a.email,pin)));
}
function setCustomerPassword(a,pin){
  const salt=randomBytes(16);a.passwordV2=salt.toString('hex')+'$'+scryptSync(pin,salt,64).toString('hex');
  delete a.pinHash;delete a.mailVerify;delete a.mailReset;
}
function authAccount(data,body){
  if(typeof body.pin!=='string'||body.pin.length>256)return null;
  const email=typeof body.email==='string'?body.email.trim().toLowerCase():'',phone=typeof body.phone==='string'?body.phone.replace(/[^0-9]/g,''):'';
  const a=email?data.accounts.find(x=>x.email===email):phone?findAccount(data,phone):null;
  return a&&credentialMatches(a,body.pin)?a:null;
}

function agentHash(name, pass) {
  return createHash("sha256").update("souq-agent|" + name + "|" + pass).digest("hex");
}

// Owner: full access. Agent (وكيل): perms stored in the private data repo.
function authorizeAdmin(body, data) {
  if (body.password === ADMIN_PASSWORD) return { role: "owner", perms: { topups: true, stock: true, view: true, accounts: true, transfer: true } };
  const agents = (data && data.agents) || [];
  const a = agents.find(function (x) { return x.passHash === agentHash(String(x.name), String(body.password || "")); });
  if (!a) return null;
  const perms = a.perms || {};
  return { role: "agent", id: a.id, name: a.name, perms: { topups: !!perms.topups, stock: !!perms.stock, transfer: !!perms.transfer, view: true, accounts: false } };
}

// A linked agent's grant is authoritative. Standalone customer grants remain intact.
function transferPolicy(data, account) {
  const matches = (data.agents || []).filter(agent => agent.walletAcct ? agent.walletAcct === account.acctNo : account.phone && agent.phone === account.phone);
  if (matches.length && data.accounts.filter(x=>x.phone===account.phone).length!==1) return {managed:true,allowed:false};
  return { managed: matches.length > 0, allowed: matches.length === 1 ? matches[0].perms?.transfer === true : matches.length === 0 && account.canTransfer === true };
}
function reject(status, error) { return { abort: true, status, payload: { ok:false, error } }; }
function transferKey(body){return body.requestId == null ? randomUUID() : /^[0-9a-f-]{36}$/i.test(body.requestId) ? body.requestId : null;}
function moveBalance(data, source, targetKey, units, actor, id) {
  const previous=(data.transfers || []).find(x=>x.id===id && x.from===source.acctNo);
  if(previous) return previous.targetKey === targetKey && Math.round(previous.amount*100) === units ? {balance:source.balance,toName:data.accounts.find(x=>x.acctNo===previous.to)?.name,transferId:id} : reject(409,'request_conflict');
  const matches = data.accounts.filter(a => a.phone === targetKey || a.acctNo === targetKey);
  const target = matches.length === 1 && matches[0];
  if (!source.acctNo || !target?.acctNo || target === source) return reject(404, "recipient");
  const from = Math.round(source.balance * 100), to = Math.round(target.balance * 100);
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from < units || !Number.isSafeInteger(to + units)) return reject(400, "balance");
  source.balance = (from - units) / 100;
  target.balance = (to + units) / 100;
  const at = new Date().toISOString();
  const transfer = {id, from: source.acctNo, to: target.acctNo, amount: units / 100, actor, at, targetKey};
  (data.transfers ||= []).push(transfer);
  (source.transactions ||= []).push({type:"transfer_out", amount:-transfer.amount, note:"تحويل رصيد إلى " + target.name, transferId:id, at});
  (target.transactions ||= []).push({type:"transfer_in", amount:transfer.amount, note:"تحويل رصيد من " + source.name, transferId:id, at});
  return { balance: source.balance, toName: target.name, transferId: id };
}

const STATES = {new:['review','progress','complete','cancelled'],review:['progress','complete','cancelled'],progress:['complete','failed','cancelled'],failed:['review','progress','cancelled'],complete:[],cancelled:[]};
function customerStageTimes(p){
  const times={};
  if(Array.isArray(p.audit))for(const entry of p.audit){
    const stage=entry?.kind==='edit'&&entry.before?.status!==entry.after?.status?entry.after?.status:null;
    if((stage==='review'||stage==='progress')&&typeof entry.at==='string'&&Number.isFinite(Date.parse(entry.at))&&!times[stage])times[stage]=entry.at;
  }
  return times;
}
function orderStatus(order) { return order.status || 'complete'; }
function orderOwner(data, order) { return data.accounts.find(a => order.account ? a.acctNo === order.account : (a.phone || a.email) === order.phone); }
function ledger(a, units, type, id, at) {
  a.balance = (Math.round(a.balance * 100) + units) / 100;
  if (units) (a.transactions ||= []).push({type,amount:units/100,note:'طلب ' + id,orderId:id,at});
}
function validRewards(r,cfg){
  const ids=x=>Array.isArray(x)&&x.length<=200&&x.every(id=>cfg.products.some(p=>p.id===id));
  const l=r.loyalty,w=r.welcome;
  return l&&w&&typeof l.enabled==='boolean'&&typeof w.enabled==='boolean'&&ids(l.products)&&ids(w.products)&&(!l.enabled||(Number.isInteger(l.points)&&l.points>=1&&l.points<=1000&&Number.isFinite(l.value)&&l.value>=0.0001&&l.value<=1&&Number.isInteger(l.min)&&l.min>=1&&l.min<=100000&&l.min*l.value>=0.01&&l.min*l.value<=100))&&(!w.enabled||(Number.isFinite(w.amount)&&w.amount>=0.01&&w.amount<=20&&Number.isInteger(w.days)&&w.days>=1&&w.days<=365&&Number.isInteger(w.cap)&&w.cap>=1&&w.cap<=1000));
}
function rewardRules(data){return data.commercial?.rewards || {};}
function grantWelcome(data,account,subject){
  const w=rewardRules(data).welcome;
  if(!(w?.amount>0)||!w?.enabled || !subject || account.welcome || !account.googleJoined) return;
  const claims=data.welcomeClaims ||= [];
  if(claims.length>=w.cap || claims.some(x=>x.subject===subject || x.email===account.email))return;
  account.welcome={units:Math.round(w.amount*100),expires:new Date(Date.now()+w.days*86400000).toISOString(),products:w.products||[]};
  claims.push({subject,email:account.email,account:account.acctNo,at:new Date().toISOString()});
}
function bonuses(a,p){
  const valid=x=>x?.units>0 && Date.now()<Date.parse(x.expires) && (!(x.products||[]).length || x.products.includes(p));
  return {welcome:valid(a.welcome)?a.welcome.units:0,loyalty:valid(a.loyaltyCredit)?a.loyaltyCredit.units:0};
}
function chargeOrder(account,order,units,at){
  const bonus=bonuses(account,order.productId), welcome=Math.min(units,bonus.welcome), loyalty=Math.min(units-welcome,bonus.loyalty), paid=units-welcome-loyalty;
  if(Math.round(account.balance*100)<paid)return false;
  if(welcome)account.welcome.units-=welcome;
  if(loyalty)account.loyaltyCredit.units-=loyalty;
  order.charge={welcome,loyalty,paid};ledger(account,-paid,'buy',order.id,at);return true;
}
function refundOrder(account,order,units,at){
  const charge=order.charge||{paid:units,welcome:0,loyalty:0};
  if(charge.welcome&&account.welcome)account.welcome.units+=charge.welcome;
  if(charge.loyalty&&account.loyaltyCredit)account.loyaltyCredit.units+=charge.loyalty;
  ledger(account,charge.paid,'refund',order.id,at);
  return charge.paid/100;
}
function rewardOrder(data,account,order,at){
  const l=rewardRules(data).loyalty;
  if(!l?.enabled || order.pointsAwarded || !(order.charge?.paid>0) || (l.products?.length&&!l.products.includes(order.productId)))return;
  const points=l.points;
  if(!Number.isSafeInteger(points)||points<1)return;
  order.pointsAwarded=points;account.points=(account.points||0)+points;
  (account.pointsLog ||= []).push({amount:points,kind:'earned',order:order.id,at});
}
function catalogItem(cfg, pid, vi) {
  const p = (cfg.products || []).find(x => x.id === pid);
  const v = Number.isInteger(vi) && p?.variants?.[vi];
  return p && p.available !== false && v && !(cfg.categories||[]).some(c=>c.id===p.category&&c.visible===false) ? {p,v} : null;
}
function skuCost(data,p,v,qty) {
  const cost=(data.commercial?.costs||[]).find(x=>x.productId===p.id&&x.variant===v.name)?.usd;
  return Number.isFinite(cost)?Math.round(cost*qty*100)/100:undefined;
}
function manualRemaining(data,p,v,exclude){
  if(p.delivery==='auto'||!Number.isSafeInteger(v.manualLimit))return null;
  const used=(data.purchases||[]).reduce((n,o)=>n+(o.id!==exclude&&orderStatus(o)!=='cancelled'&&(o.productId===p.id||(!o.productId&&o.product===p.name))&&o.variant===v.name?(o.qty||1):0),0);
  return Math.max(0,v.manualLimit-used);
}
function unitsForVariant(v, now = Date.now()) {
  const start = v.saleStart ? Date.parse(v.saleStart) : -Infinity;
  const end = v.saleEnd ? Date.parse(v.saleEnd) : Infinity;
  return Math.round(((v.sale > 0 && v.sale < v.price && now >= start && now <= end) ? v.sale : v.price) * 100);
}
function adminRate(cfg, code) {
  if (code === 'USD') return 1;
  const rate = code === 'SDG' ? cfg.currencies?.rate : cfg.currencies?.list?.find(x=>x.code===code)?.rate;
  return Number.isFinite(rate) && rate > 0 ? rate : null;
}
function orderFields(product,input){
  const fields=product.orderFields||[];
  if(input!=null&&(typeof input!=='object'||Array.isArray(input)))return null;
  const values=input||{};
  if(Object.keys(values).some(id=>!fields.some(f=>f.id===id)))return null;
  const submitted=[];
  for(const f of fields){
    if(Object.hasOwn(values,f.id)&&typeof values[f.id]!=='string')return null;
    const value=(Object.hasOwn(values,f.id)?values[f.id]:'').trim();
    if(!value){if(f.required)return null;continue;}
    if(value.length>250||/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(value))return null;
    if(f.type==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))return null;
    if(f.type==='tel'&&(!/^\+?[0-9 ().-]+$/.test(value)||!/^\d{7,15}$/.test(value.replace(/\D/g,''))))return null;
    if(f.type==='url'){try{const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password)return null;}catch{return null;}}
    submitted.push({id:f.id,label:f.label,labelEn:f.en?.label||'',value});
  }
  return submitted;
}
function cartTerms(cfg,data,account,body) {
  const lines=body.lines;
  if (!Array.isArray(lines) || !lines.length || lines.length>20) return reject(400,'cart');
  const currency=String(body.currency || 'USD');
  const rate=adminRate(cfg,currency);
  if (!rate) return reject(400,'currency');
  const seen=new Set(), stock=new Map(), manualQuantities=new Map(), items=[];
  for (const line of lines) {
    if (!line || typeof line !== 'object') return reject(400,'cart');
    const item=catalogItem(cfg,line.productId,Number(line.variant));
    const qty=Number(line.qty), ref=String(line.ref || '').trim().slice(0,500);
    if (!item || !Number.isSafeInteger(qty) || qty<1 || qty>25) return reject(400,'cart');
    const {p,v}=item, manual=p.delivery!=='auto', sku=JSON.stringify([p.id,v.name]);
    if (manual && p.inputLabel && p.inputRequired!==false && !ref) return reject(400,'ref');
    if (p.inputType==='url' && ref) {try {if (new URL(ref).protocol!=='https:') return reject(400,'ref');} catch {return reject(400,'ref');}}
    const fields=orderFields(p,line.fields);if(!fields)return reject(400,'order_fields');
    const key=JSON.stringify([sku,ref,fields.map(f=>[f.id,f.value])]);if(seen.has(key))return reject(400,'cart');seen.add(key);
    if(!manual) stock.set(sku,(stock.get(sku)||0)+qty);
    else {const remaining=manualRemaining(data,p,v), accumulated=(manualQuantities.get(sku)||0)+qty; if(remaining!==null&&accumulated>remaining)return reject(409,'nostock');manualQuantities.set(sku,accumulated);}
    const unit=unitsForVariant(v); if(!Number.isSafeInteger(unit)||unit<1||unit>1000000)return reject(400,'price');
    items.push({p,v,qty,unit,ref,fields,manual,variant:Number(line.variant),subtotal:unit*qty,discount:0});
  }
  const available=stockCounts(data);
  for(const [sku,qty] of stock){const [pid,vn]=JSON.parse(sku);if((available[pid]?.[vn]||0)<qty)return reject(409,'nostock');}
  const subtotal=items.reduce((n,x)=>n+x.subtotal,0), key=String(body.coupon||'').trim().toUpperCase();
  let coupon=null, discount=0;
  if(key){
    if(!account)return reject(401,'auth');
    coupon=(data.commercial?.coupons||[]).find(x=>x.code===key && x.enabled===true);
    const denom=coupon?adminRate(cfg,coupon.currency||'USD'):null;
    if(!coupon||!denom||(coupon.expires&&Date.now()>Date.parse(coupon.expires))||subtotal<Math.round((coupon.min||0)/denom*100))return reject(400,'coupon');
    const uses=(data.couponUses||[]).filter(x=>x.code===key);
    if((coupon.max>0 && uses.length>=coupon.max)||(coupon.once && uses.some(x=>x.account===account.acctNo)))return reject(409,'coupon_limit');
    const excluded=new Set(Array.isArray(coupon.excludedProducts)?coupon.excludedProducts:[]);
    const eligible=items.filter(x=>!excluded.has(x.p.id)&&(!(coupon.scope||'').length||(coupon.scope==='product'&&x.p.id===coupon.target)||(coupon.scope==='category'&&x.p.category===coupon.target)||(coupon.scope==='selected'&&((coupon.products||[]).includes(x.p.id)||(coupon.categories||[]).includes(x.p.category)))));
    const basis=eligible.reduce((n,x)=>n+x.subtotal,0);
    if(!basis)return reject(400,'coupon');
    discount=Math.min(basis, coupon.kind==='percent'?Math.round(basis*coupon.value/100):Math.round(coupon.value/denom*100));
    if(!Number.isSafeInteger(discount)||discount<0)return reject(400,'coupon');
    let previous=0, accumulated=0;eligible.forEach(x=>{accumulated+=x.subtotal;const allocated=Math.floor(discount*accumulated/basis);x.discount=allocated-previous;previous=allocated;});
  }
  const total=subtotal-discount;
  const availableBonus={welcome:account?.welcome?.units||0,loyalty:account?.loyaltyCredit?.units||0};
  let promotional=0;
  for(const x of items){const b=account?bonuses(account,x.p.id):{welcome:0,loyalty:0};const need=x.subtotal-x.discount;const w=Math.min(need,b.welcome,availableBonus.welcome);const l=Math.min(need-w,b.loyalty,availableBonus.loyalty);availableBonus.welcome-=w;availableBonus.loyalty-=l;promotional+=w+l;}
  const quote={currency,rate,subtotal,discount,total,promotional,paid:total-promotional,lines:items.map(x=>({product:x.p.name,variant:x.v.name,qty:x.qty,unit:x.unit,discount:x.discount,total:x.subtotal-x.discount}))};
  const stamp=createHash('sha256').update(JSON.stringify([quote,key,lines.map((l,i)=>items[i].fields.length?[l.productId,l.variant,l.ref||'',items[i].fields]:[l.productId,l.variant,l.ref||''])])).digest('hex');
  return {items,quote,key,stamp};
}
function stockSlot(data, product, variant, create) {
  if (create) data.stock ||= {};
  if (!data.stock || ['__proto__','constructor','prototype'].includes(product) || ['__proto__','constructor','prototype'].includes(variant)) return null;
  if (create && !Object.hasOwn(data.stock, product)) data.stock[product] = {};
  const slot = Object.hasOwn(data.stock, product) && data.stock[product];
  if (!slot || typeof slot !== 'object') return null;
  if (create && !Object.hasOwn(slot,variant)) slot[variant]=[];
  return Object.hasOwn(slot,variant) && Array.isArray(slot[variant]) ? slot[variant] : null;
}
function usedCodes(data) {
  return new Set((data.purchases || []).flatMap(o => [...(o.codes || []), ...String(o.code || '').split('\n').map(x=>x.trim()).filter(Boolean)]));
}
function heldCodes(data) {return (data.purchases || []).flatMap(o => o.reservation?.codes || []);}
function releaseReservation(data,order) {
  const hold=order.reservation;
  if (!hold) return;
  const slot=stockSlot(data,hold.pid,hold.variant,true);
  if(!slot) throw new Error('reservation');
  slot.push(...hold.codes.filter(x=>!slot.includes(x)));
  delete order.reservation;
}
function stockCounts(data) {
  const used=new Set([...usedCodes(data),...heldCodes(data)]), out=Object.create(null);
  for (const [pid, slots] of Object.entries(data.stock || {})) out[pid] = Object.fromEntries(Object.entries(slots || {}).map(([vn,codes])=>[vn,Array.isArray(codes)?[...new Set(codes)].filter(c=>!used.has(c)).length:0]));
  return out;
}
function consumeCodes(data, pid, vn, qty) {
  const slot=stockSlot(data,pid,vn,false);
  if (!slot) return null;
  const used=new Set([...usedCodes(data),...heldCodes(data)]);
  const available=[...new Set(slot)].filter(c => !used.has(c));
  if (available.length<qty) return null;
  const selected=available.slice(0,qty);
  slot.splice(0,slot.length,...slot.filter(c=>!selected.includes(c)));
  return selected;
}

// Reverse only a credit that was explicitly linked to this top-up and account.
function linkedTopupCredit(data, t) {
  const c=t.credit, units=Math.round(Number(t.usd)*100);
  if(!c || typeof c.acctNo!=='string'||!c.acctNo||!Number.isSafeInteger(units)||units<=0||c.units!==units||typeof c.at!=='string'||!c.at)return null;
  const accounts=data.accounts.filter(x=>x.acctNo===c.acctNo);
  if(accounts.length!==1)return null;
  const a=accounts[0], rows=(a.transactions||[]).filter(x=>x.topupId===t.id);
  return rows.length===1&&rows[0].type==='topup'&&rows[0].amount===units/100&&rows[0].at===c.at?{a,units}:null;
}
function profileContact(a){return {contactPhone:a?.contactPhone||'',address:a?.address||'',city:a?.city||''};}
function publicTopup(t){const {id,amount,currency,usd,status,at}=t;return {id,amount,currency,usd,status,at};}
function customerTopups(account,data){
  const contact=account.phone||account.email||'';
  const uniqueAcct=account.acctNo&&data.accounts.filter(a=>a.acctNo===account.acctNo).length===1;
  const uniqueContact=contact&&data.accounts.filter(a=>a.phone===contact||(a.email&&a.email.toLowerCase()===contact.toLowerCase())).length===1;
  return data.topups.filter(t=>{
    const submitted=t.submittedAcctNo,credited=t.credit?.acctNo;
    if(submitted&&credited&&submitted!==credited)return false;
    const linked=submitted||credited;
    return linked?uniqueAcct&&linked===account.acctNo:uniqueContact&&t.phone===contact;
  }).map(publicTopup).reverse();
}
function publicAccount(a, data) {
  const contact = a.phone || a.email || "";
  const activity=(a.transactions||[]).reduce((out,t)=>{if(Number.isFinite(t.amount)){const cents=Math.round(t.amount*100);if(cents>=0)out.incoming+=cents;else out.outgoing-=cents;out.count++;}return out;},{incoming:0,outgoing:0,count:0});
  return {
    activity,
    name: a.name,
    ...profileContact(a),
    profileContactRequiresGoogle:a.googleJoined===true,
    recoveryEligible:!!a.email&&!a.googleJoined, recoveryVerified:a.recoveryEmail===a.email&&!!a.email,
    phone: a.phone || "",
    email: a.email || "",
    acctNo: a.acctNo || "",
    balance: a.balance,
    rewards:{points:a.points||0,pointsLog:(a.pointsLog||[]).slice(-30).reverse(),welcome:a.welcome&&Date.now()<Date.parse(a.welcome.expires)?{amount:a.welcome.units/100,expires:a.welcome.expires,products:a.welcome.products||[]}:null,loyaltyCredit:a.loyaltyCredit&&Date.now()<Date.parse(a.loyaltyCredit.expires)?a.loyaltyCredit.units/100:0,min:rewardRules(data).loyalty?.enabled?rewardRules(data).loyalty.min:0,value:rewardRules(data).loyalty?.enabled?rewardRules(data).loyalty.value:0},
    canTransfer: transferPolicy(data, a).allowed,
    topups: customerTopups(a,data),
    purchases: data.purchases.filter(function (p) { return p.account ? p.account === a.acctNo : p.phone === contact; }).map(function (p) {
      const charge=p.charge;
      const hasCharge=Number.isSafeInteger(charge?.paid)&&charge.paid>=0;
      const bonus=hasCharge&&Boolean(charge.welcome||charge.loyalty);
      return { id: p.id, productId:typeof p.productId==='string'?p.productId:undefined, product: p.product, variant: p.variant, productEn:p.productEn, variantEn:p.variantEn, code: orderStatus(p) === "complete" ? (p.code || (p.codes || []).join("\n")) : "", price: p.price, currency:p.currency, fx:p.fx, at: p.at, ref: p.ref || "", status: orderStatus(p), qty: p.qty || 1, delivery: p.delivery || "auto", deliveredAt: p.deliveredAt || "",
        orderFields:Array.isArray(p.orderFields)?p.orderFields.map(({label,labelEn,value})=>({label,labelEn,value})):undefined,
        deliveryRecorded:p.status==='complete'||(!p.status&&!!(p.deliveredAt||p.code||p.codes?.length)),
        instantDelivery:p.delivery==='auto'&&p.deliveredBy==='النظام',
        stageTimes:customerStageTimes(p),
        paidUsd:hasCharge?charge.paid/100:undefined,
        paymentKind:hasCharge?(bonus?(charge.paid>0?'mixed':'rewards'):(charge.paid>0?'wallet':undefined)):undefined,
        pointsEarned:Number.isSafeInteger(p.pointsAwarded)&&p.pointsAwarded>0?p.pointsAwarded:undefined };
    }).reverse(),
    transactions: (a.transactions || []).slice(-40).reverse()
  };
}

export default async function handler(req, res) {
  if (req.method !== "POST") { res.status(405).json({ ok: false }); return; }
  if (!TOKEN || !ADMIN_PASSWORD) { res.status(500).json({ ok: false }); return; }

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = null; } }
  if (!body || typeof body.action !== "string") { res.status(400).json({ ok: false, error: "shape" }); return; }

  try {
    const action = body.action;
    const mailReady=data=>mail.mailAvailable()&&data.recoverySender?.verified===true;
    const ok=()=>res.status(200).json({ok:true});
    const stop=(status,error)=>res.status(status).json({ok:false,error});
    const now=Date.now(),useWindow=20*60000;
    const hashTicket=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{43}$/.test(value)?mail.secretHash(value):null;
    if(action==='recovery_status'){
      if(!mail.mailAvailable())return res.status(200).json({ok:true,enabled:false});
      const {data}=await readData();return res.status(200).json({ok:true,enabled:mailReady(data)});
    }
    if(['admin_recovery_mail','admin_recovery_save','admin_recovery_confirm','admin_recovery_disable'].includes(action)){
      if(body.password!==ADMIN_PASSWORD)return stop(401,'auth');
      if(!mail.mailAvailable())return stop(503,'unavailable');
      if(action==='admin_recovery_mail'){
        const {data}=await readData(),configured=data.recoverySender;
        return res.status(200).json({ok:true,sender:configured?.sender||'',name:configured?.name||'',verified:configured?.verified===true,pending:!!configured?.challenge&&configured.challenge.until>now});
      }
      if(action==='admin_recovery_disable'){
        await transact('Disable recovery sender',data=>{delete data.recoverySender;for(const a of data.accounts){delete a.mailVerify;delete a.mailReset;}});return ok();
      }
      if(action==='admin_recovery_confirm'){
        if(typeof body.code!=='string'||!/^[0-9]{8}$/.test(body.code))return stop(400,'code');
        const r=await transact('Verify store sender',data=>{
          const m=data.recoverySender,c=m?.challenge;
          if(!c||c.until<=now||c.attempts>=5)return reject(400,'code');
          c.attempts++;
          if(!mail.equalHash(c.hash,mail.secretIndex('activate|'+m.sender+'|'+body.code))){return {verified:false};}
          m.verified=true;delete m.challenge;return {verified:true};
        });
        return r.verified?ok():stop(400,'code');
      }
      const sender=mail.emailAddress(body.sender),name=typeof body.name==='string'?body.name.trim():'',pin=typeof body.smtpKey==='string'?body.smtpKey.replace(/ /g,''):'';
      if(!/^[a-z0-9][a-z0-9.]+@gmail\.com$/.test(sender)||!name||name.length>60||/[\p{Cc}\p{Cf}]/u.test(name)||!/^[a-z0-9]{16}$/i.test(pin))return stop(400,'fields');
      const code=String(randomInt(10000000,100000000)), candidate={sender,name,key:mail.seal(pin,sender),verified:false,challenge:{hash:mail.secretIndex('activate|'+sender+'|'+code),until:now+600000,attempts:0}};
      const throttle=await transact('Reserve sender test',data=>mail.mailRate(data,'store-mail-config',3600000,4,now)?{}:reject(429,'rate'));
      if(throttle.abort)return stop(throttle.status,throttle.payload.error);
      try{await mail.sendRecovery(candidate,sender,'activate',code);}catch{return stop(502,'mail_delivery');}
      await transact('Store protected recovery sender',data=>{data.recoverySender=candidate;for(const a of data.accounts){delete a.mailVerify;delete a.mailReset;}});return ok();
    }
    if(action==='recovery_verify_request'||action==='recovery_reset_request'){
      if(!mail.mailAvailable())return action==='recovery_verify_request'?stop(503,'unavailable'):ok();
      const verify=action==='recovery_verify_request',email=mail.emailAddress(typeof body.recoveryEmail==='string'?body.recoveryEmail.trim():'');
      if(!verify&&!email)return ok();
      const raw=mail.newOpaque(),hash=mail.secretHash(raw);
      const {data:before}=await readData();
      if(!mailReady(before))return verify?stop(503,'unavailable'):ok();
      let result;
      if(verify){
        const a=authAccount(before,body);
        if(!a||!a.email||a.googleJoined)return stop(403,'auth');
        result=await transact('Request recovery email proof',data=>{
          const a=authAccount(data,body);
          if(!a||!a.email||a.googleJoined||!mailReady(data))return reject(403,'auth');
          if(!mail.mailRate(data,'verify|'+a.email,3600000,3,now)||(!mail.mailRate(data,'recovery-send-global',3600000,24,now)||!mail.mailRate(data,'recovery-send-day',86400000,150,now)))return reject(429,'rate');
          a.mailVerify={hash,until:now+useWindow,email:a.email};return {accountEmail:a.email,sender:data.recoverySender};
        });
      }else{
        // A fixed generic response. Only a previously proven mailbox may receive an account reset.
        const ip=String(req.headers?.['x-vercel-forwarded-for']||'unknown').split(',')[0].trim().slice(0,80);
        result=await transact('Receive recovery request',data=>{
          if(!mailReady(data)||!mail.mailRate(data,'reset-window-global',60000,24,now)||!mail.mailRate(data,'reset-ip|'+ip,3600000,8,now)||!mail.mailRate(data,'reset-mail|'+email,3600000,3,now))return reject(429,'rate');
          const a=data.accounts.find(x=>x.email===email&&x.recoveryEmail===email&&!x.googleJoined);
          if(!a||(!mail.mailRate(data,'recovery-send-global',3600000,24,now)||!mail.mailRate(data,'recovery-send-day',86400000,150,now)))return {};
          a.mailReset={hash,until:now+useWindow,email};return {accountEmail:email,sender:data.recoverySender};
        });
      }
      if(!result.abort&&result.sender){
        const send=mail.sendRecovery(result.sender,result.accountEmail,verify?'verify':'reset',raw);
        if(verify){try{await send;}catch{return stop(502,'mail_delivery');}}
        else await waitUntil(send.catch(()=>{}));
      }
      return verify&&result.abort?stop(result.status,result.payload.error):ok();
    }
    if(action==='recovery_verify_confirm'||action==='recovery_reset_confirm'){
      const verify=action==='recovery_verify_confirm',hash=hashTicket(body.token),field=verify?'mailVerify':'mailReset';
      if(!hash||!mail.mailAvailable())return stop(400,'link');
      if(!verify&&!validNewPassword(body.newPassword))return stop(400,'password_rules');
      const {data:before}=await readData();
      const allowed=a=>!a.googleJoined&&a.email&&a[field]?.email===a.email&&a[field].until>Date.now()&&mail.equalHash(a[field].hash,hash)&&(verify||a.recoveryEmail===a.email);
      if(!mailReady(before)||!before.accounts.some(allowed))return stop(400,'link');
      const r=await transact(verify?'Confirm recovery mailbox':'Change customer password',data=>{
        const a=data.accounts.find(allowed);
        if(!a||!mailReady(data))return reject(400,'link');
        if(verify){a.recoveryEmail=a.email;delete a.mailVerify;delete a.mailReset;}
        else setCustomerPassword(a,body.newPassword);
        return {};
      });
      return r.abort?stop(r.status,r.payload.error):ok();
    }


    if (action === "signup") {
      const phone = String(body.phone || "").replace(/[^0-9]/g, "");
      const pin = String(body.pin || "");
      const name = String(body.name || "").trim().slice(0, 60);
      const email = String(body.email || "").trim().toLowerCase().slice(0, 120);
      if(!validNewPassword(body.pin)){res.status(400).json({ok:false,error:"password_rules"});return;}
      if (email) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || !name) {
          res.status(400).json({ ok: false, error: "fields" }); return;
        }
        if (phone && (phone.length < 9 || phone.length > 15)) {
          res.status(400).json({ ok: false, error: "fields" }); return;
        }
        const r = await transact("signup " + email, function (data) {
          if (data.accounts.some(function (x) { return x.email === email; })) return { abort: true, status: 409, payload: { ok: false, error: "exists" } };
          if (phone && findAccount(data, phone)) return { abort: true, status: 409, payload: { ok: false, error: "exists_phone" } };
          data.acctSeq = data.acctSeq || 100000;
          const account={phone,email,name,acctNo:String(++data.acctSeq),balance:0,transactions:[],at:new Date().toISOString()};setCustomerPassword(account,pin);data.accounts.push(account);
        });
        if (r.abort) { res.status(r.status).json(r.payload); return; }
        res.status(200).json({ ok: true });
        return;
      }
      if (phone.length < 9 || phone.length > 15 || !name) {
        res.status(400).json({ ok: false, error: "fields" }); return;
      }
      const r = await transact("signup " + phone, function (data) {
        if (findAccount(data, phone)) return { abort: true, status: 409, payload: { ok: false, error: "exists" } };
        data.acctSeq = data.acctSeq || 100000;
        const account={phone,name,acctNo:String(++data.acctSeq),balance:0,transactions:[],at:new Date().toISOString()};setCustomerPassword(account,pin);data.accounts.push(account);
      });
      if (r.abort) { res.status(r.status).json(r.payload); return; }
      res.status(200).json({ ok: true });
      return;
    }

    if (action === "stock") {
      const {data}=await readData();
      const counts=stockCounts(data);
      if(body.productId){const p=(await readConfig()).products.find(x=>x.id===body.productId);if(p?.delivery!=='auto'&&p)counts[p.id]=Object.fromEntries((p.variants||[]).filter(v=>Number.isSafeInteger(v.manualLimit)).map(v=>[v.name,manualRemaining(data,p,v)]));}
      res.status(200).json({ok:true,counts});return;
    }

    if (action === "login") {
      await ensureAcctNos();
      // single "email or phone" field
      if (typeof body.login === "string" && body.login.trim()) {
        const l = body.login.trim();
        if (l.indexOf("@") > -1) { body.email = l; delete body.phone; }
        else { body.phone = l; delete body.email; }
      }
      const { data } = await readData();
      const a = authAccount(data, body);
      if (!a) { res.status(401).json({ ok: false, error: "auth" }); return; }
      res.status(200).json({ ok: true, account: publicAccount(a, data) });
      return;
    }

    if (action === "profile_update") {
      const fields=['name','contactPhone','address','city'];
      const clean=(key,max)=>{if(!Object.hasOwn(body,key))return undefined;if(typeof body[key]!=='string')return null;const value=body[key].trim().normalize('NFC');return Array.from(value).length>max||/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(value)?null:value;};
      const name=clean('name',80),phone=clean('contactPhone',25),address=clean('address',160),city=clean('city',80);
      const nextPhone=phone?.replace(/[^0-9+]/g,'');
      if([name,phone,address,city].includes(null)||name===''||(phone&&(!/^\+?[0-9 ().-]+$/.test(phone)||!/^\+?\d{7,15}$/.test(nextPhone)))||Object.keys(body).some(key=>!['action','pin','email','phone','reAuth',...fields].includes(key))){res.status(400).json({ok:false,error:'fields'});return;}
      const r=await transact('Update customer contact profile',data=>{
        const a=authAccount(data,body);if(!a)return reject(401,'auth');
        if(nextPhone!==undefined&&nextPhone!==(a.contactPhone||'')){
          if(a.googleJoined||typeof body.reAuth!=='string'||!body.reAuth||body.reAuth.length>80||authAccount(data,{phone:body.phone,email:body.email,pin:body.reAuth})!==a)return reject(403,'profile_reauth');
          a.contactPhone=nextPhone;
        }
        if(name!==undefined)a.name=name;
        if(address!==undefined)a.address=address;
        if(city!==undefined)a.city=city;
        return {name:a.name,...profileContact(a)};
      });
      if(r.abort){res.status(r.status).json(r.payload);return;}
      res.status(200).json({ok:true,...r});return;
    }

    if (action === "google_auth") {
      const idToken = String(body.idToken || "");
      if (!idToken || idToken.length > 8192) { res.status(400).json({ ok: false, error: "token" }); return; }
      const cfgG = await readConfig();
      const cid = cfgG.integrations && cfgG.integrations.googleClientId;
      if (!cid) { res.status(400).json({ ok: false, error: "disabled" }); return; }
      const vr = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(idToken));
      if (!vr.ok) { res.status(401).json({ ok: false, error: "google" }); return; }
      const gp = await vr.json();
      if (gp.aud !== cid || String(gp.email_verified) !== "true" || !gp.email) {
        res.status(401).json({ ok: false, error: "google" }); return;
      }
      const email = String(gp.email).trim().toLowerCase().slice(0, 120);
      const name = String(gp.name || email.split("@")[0]).trim().slice(0, 60) || "زبون";
      const sessionPin = randomBytes(32).toString("base64url");
      const r = await transact("google auth", function (data) {
        let a = data.accounts.find(function (x) { return x.email === email; });
        if (!a) {
          data.acctSeq = data.acctSeq || 100000;
          a = { phone: "", email: email, pinHash: "", name: name, acctNo: String(++data.acctSeq), balance: 0, transactions: [], at: new Date().toISOString(), googleJoined:true };
          data.accounts.push(a);
          if (typeof gp.sub === "string" && /^[0-9]{8,40}$/.test(gp.sub)) grantWelcome(data,a,gp.sub);
        }
        if(!a.googleJoined&&(a.passwordV2||a.recoveryEmail))return reject(409,"password_account");
        a.pinHash = pinHash("e|" + email, sessionPin);
        return { account: a };
      });
      if (r.abort) { res.status(r.status).json(r.payload); return; }
      const { data } = await readData();
      const acc = data.accounts.find(function (x) { return x.email === email; });
      res.status(200).json({ ok: true, email: email, pin: sessionPin, account: publicAccount(acc, data) });
      return;
    }

    if (action === "topup_request") {
      const amount = Number(body.amount);
      const cfg = await readConfig();
      const currency = String(body.currency || "USD").toUpperCase().slice(0, 5);
      let rate = 1;
      if (currency === "USD") { rate = 1; }
      else if (currency === "SDG") { rate = cfg.currencies && cfg.currencies.rate > 0 ? cfg.currencies.rate : 1; }
      else {
        const list = cfg.currencies && Array.isArray(cfg.currencies.list) ? cfg.currencies.list : [];
        const f = list.find(function (x) { return x.code === currency; });
        if (!f || !(f.rate > 0)) { res.status(400).json({ ok: false, error: "currency" }); return; }
        rate = f.rate;
      }
      const senderName = String(body.senderName || "").trim().slice(0, 80);
      const txnNo = String(body.txnNo || "").trim().slice(0, 60);
      const method = String(body.method || "").trim().slice(0, 40);
      const methods=cfg.paymentMethods || [], selected=methods.find(m=>m.enabled && (m.number||m.link) && (body.methodId ? m.id===body.methodId : m.name===method));
      const detail=String(body.detail || '').trim().slice(0,200);
      if ((methods.length&&!selected)||(selected?.detailLabel&&selected.detailRequired&&!detail)) {res.status(400).json({ok:false,error:'payment_fields'});return;}
      if(selected?.detailLabel&&selected.detailType==='url'&&detail){try {if(new URL(detail).protocol!=='https:')throw Error();} catch {res.status(400).json({ok:false,error:'payment_fields'});return;}}
      const fields=[];
      for(const def of selected?.fields||[]){
        const value=typeof body.fields?.[def.id]==='string'?body.fields[def.id].trim().slice(0,200):'';
        if(def.required&&!value){res.status(400).json({ok:false,error:'payment_fields'});return;}
        if(value&&def.type==='url'){try{if(new URL(value).protocol!=='https:')throw Error();}catch{res.status(400).json({ok:false,error:'payment_fields'});return;}}
        if(value&&def.type==='tel'&&(!/^[+0-9(). -]{7,25}$/.test(value)||value.replace(/\D/g,'').length<7)){res.status(400).json({ok:false,error:'payment_fields'});return;}
        if(value)fields.push({id:def.id,label:def.label,labelEn:def.en?.label||undefined,value});
      }
      const initial=await readData();if(!authAccount(initial.data,body)){res.status(401).json({ok:false,error:'auth'});return;}

      const usd = Math.round((amount / rate) * 100) / 100;
      if (!(usd > 0) || usd > 5000) { res.status(400).json({ ok: false, error: "amount" }); return; }

      const proof=selected?.proofMode||'either';
      const hasReceipt=typeof body.receipt==='string'&&body.receipt.length>0;
      if(proof!=='either'&&!hasReceipt){res.status(400).json({ok:false,error:'proof_receipt'});return;}
      if(proof==='both'&&!txnNo){res.status(400).json({ok:false,error:'proof_reference'});return;}

      // Receipt image (JPEG data URI, compressed client-side).
      // Stored as its own file in the data repo so data.json stays small.
      let receiptPath = "";
      if (typeof body.receipt === "string" && body.receipt.length) {
        const m = /^data:image\/jpeg;base64,(.+)$/.exec(body.receipt);
        if (!m || body.receipt.length > 460000) { res.status(400).json({ ok: false, error: "receipt" }); return; }
        receiptPath = "receipts/" + Date.now() + "-" + Math.random().toString(36).slice(2, 8) + ".jpg";
        const wr = await fetch("https://api.github.com/repos/" + REPO + "/contents/" + receiptPath, {
          method: "PUT", headers: HEADERS,
          body: JSON.stringify({ message: "topup receipt", content: m[1], branch: "main" })
        });
        if (!wr.ok) { res.status(502).json({ ok: false, error: "receipt" }); return; }
      }
      if (!txnNo && !receiptPath) { res.status(400).json({ ok: false, error: "fields" }); return; }
      const r = await transact("topup request", function (data) {
        const a = authAccount(data, body);
        if (!a) return { abort: true, status: 401, payload: { ok: false, error: "auth" } };
        const id = "T" + (data.seq++);
        const row={ id, phone: a.phone || a.email || "", submittedAcctNo:a.acctNo||undefined, amount, currency, usd, senderName, txnNo, method, detail:selected?.detailLabel ? detail : "",detailLabel:selected?.detailLabel||"", fields, receiptPath, status: "pending", at: new Date().toISOString() };
        data.topups.push(row);
        return {id,topup:publicTopup(row)};
      });
      if (r.abort) { res.status(r.status).json(r.payload); return; }
      res.status(200).json({ok:true,id:r.id,topup:r.topup});
      return;
    }

    if (action === "buy") {
      const cfg=await readConfig(), item=catalogItem(cfg, body.productId, Number(body.variant));
      if (!item) { res.status(404).json({ok:false,error:"product"}); return; }
      const {p,v}=item, qty=1;
      const currency=String(body.currency||'USD'), fx=adminRate(cfg,currency);
      if(!fx){res.status(400).json({ok:false,error:'currency'});return;}
      const units=unitsForVariant(v);
      const key=String(body.requestId || (p.delivery==='auto' ? randomUUID() : ''));
      const manual=p.delivery !== 'auto', ref=String(body.ref || '').trim().slice(0,500);
      if (manual && p.inputType==='url' && ref) {try{if(new URL(ref).protocol!=='https:')throw Error();}catch{res.status(400).json({ok:false,error:'ref'});return;}}
      if (!Number.isSafeInteger(units) || units<=0 || (manual && p.inputLabel && p.inputRequired!==false && !ref) || !/^[0-9a-f-]{36}$/i.test(key)) { res.status(400).json({ok:false,error:"fields"}); return; }
      const r=await transact('order create',function(data){
        const account=authAccount(data,body);
        if (!account || !account.acctNo) return reject(401,'auth');
        const prev=data.purchases.find(o=>o.account===account.acctNo && o.requestId===key);
        if (prev) return {id:prev.id, status:orderStatus(prev), code:orderStatus(prev)==='complete' ? prev.code : '', balance:account.balance};
        const fields=orderFields(p,body.fields);if(!fields)return reject(400,'order_fields');
        if (body.expectedFx!==undefined && body.expectedFx!==fx) return reject(409,"price_changed");
        if (body.requestId && body.expectedCents !== units) return reject(409,"price_changed");
        if (cfg.store?.checkoutMode==='review') return reject(409,'review_required');
        const credit=bonuses(account,p.id);
        const due=Math.max(0,units-credit.welcome-credit.loyalty);
        if(body.expectedPaidCents!==undefined && body.expectedPaidCents!==due) return reject(409,'funding_changed');
        if(due!==units && body.expectedPaidCents===undefined) return reject(409,'funding_changed');
        if(manual && manualRemaining(data,p,v)===0)return reject(409,'nostock');
        const codes=manual ? [] : consumeCodes(data,p.id,v.name,qty);
        if (!codes) return reject(409,'nostock');
        const at=new Date().toISOString(), id='P'+(data.seq++);
        const order={ id, requestId:key, account:account.acctNo, phone:account.phone || account.email, product:p.name, productEn:p.en?.name||undefined, productId:p.id, variant:v.name, variantEn:v.en?.name||undefined, vi:Number(body.variant), qty, price:units/100, currency, fx, grossUsd:units/100, costUsd:skuCost(data,p,v,1), ref, ...(fields.length?{orderFields:fields}:{}), at, status:manual?'new':'complete', delivery:manual?'manual':'auto', codes, code:codes.join('\n'), rev:1, audit:[] };
        if (!manual) {order.deliveredAt=at;order.deliveredBy='النظام';}
        order.audit.push({at,actor:'customer',kind:'created',status:order.status,price:order.price});
        if(!chargeOrder(account,order,units,at))return reject(402,'balance');
        if(!manual)rewardOrder(data,account,order,at);
        data.purchases.push(order);
        return {id, status:order.status, code:order.code, balance:account.balance};
      });
      if (r.abort) {res.status(r.status).json(r.payload);return;}
      res.status(200).json({ok:true,...r});return;
    }

    if (action === 'cart_quote' || action === 'cart_checkout') {
      const cfg=await readConfig(), quoteOnly=action==='cart_quote';
      const run=function(data) {
        const account=authAccount(data,body);
        if (!quoteOnly && !account?.acctNo) return reject(401,'auth');
        const requestId=String(body.requestId||'');
        if(!quoteOnly){
          if(!/^[0-9a-f-]{36}$/i.test(requestId))return reject(400,'fields');
          const prev=(data.checkouts||[]).find(x=>x.account===account.acctNo&&x.requestId===requestId);
          if(prev)return prev.answer;
        }
        const terms=cartTerms(cfg,data,account,body);
        if(terms.abort)return terms;
        const {items,quote,key,stamp}=terms;
        if(quoteOnly)return {quote,stamp};
        if(body.stamp!==stamp)return reject(409,'price_changed');
        const at=new Date().toISOString(), ids=[];
        for(const x of items){
          const {p,v,qty}=x, codes=x.manual?[]:consumeCodes(data,p.id,v.name,qty);
          if(!codes)return reject(409,'nostock');
          const id='P'+(data.seq++), status=x.manual?'new':'complete';ids.push(id);
          const order={id,checkout:requestId,account:account.acctNo,phone:account.phone||account.email,product:p.name,productEn:p.en?.name||undefined,productId:p.id,variant:v.name,variantEn:v.en?.name||undefined,vi:x.variant,qty,price:(x.subtotal-x.discount)/100,grossUsd:x.subtotal/100,costUsd:skuCost(data,p,v,qty),ref:x.ref,...(x.fields.length?{orderFields:x.fields}:{}),at,status,delivery:x.manual?'manual':'auto',codes,code:codes.join('\n'),rev:1,currency:quote.currency,fx:quote.rate,coupon:key||undefined,discount:x.discount/100,audit:[{at,actor:'customer',kind:'created',status}]};
          if(!x.manual){order.deliveredAt=at;order.deliveredBy='النظام';}
          if(!chargeOrder(account,order,x.subtotal-x.discount,at))return reject(402,'balance');
          if(!x.manual)rewardOrder(data,account,order,at);
          data.purchases.push(order);
        }
        if(key)(data.couponUses ||= []).push({code:key,account:account.acctNo,requestId,discount:quote.discount/100,at});
        const answer={ids,balance:account.balance,quote};(data.checkouts ||= []).push({account:account.acctNo,requestId,answer});return answer;
      };
      const r=quoteOnly?run((await readData()).data):await transact('cart checkout',run);
      if(r.abort){res.status(r.status).json(r.payload);return;}
      res.status(200).json({ok:true,...r});return;
    }
    if(action==='redeem_points'){
      const r=await transact('redeem points',function(data){
        const account=authAccount(data,body),l=rewardRules(data).loyalty;
        if(!account)return reject(401,'auth');
        if(!l?.enabled)return reject(403,'disabled');
        const id=String(body.requestId||'');if(!/^[0-9a-f-]{36}$/i.test(id))return reject(400,'fields');
        if((account.pointsLog||[]).some(x=>x.id===id))return {points:account.points};
        if((account.points||0)<l.min)return reject(400,'points');
        const units=Math.round(l.min*l.value*100);if(!Number.isSafeInteger(units)||units<=0)return reject(400,'fields');
        account.points-=l.min;
        const credit=account.loyaltyCredit ||= {units:0,expires:'9999-12-31T00:00:00.000Z'};
        credit.units+=units;
        (account.pointsLog ||= []).push({id,amount:-l.min,kind:'redeemed',at:new Date().toISOString()});
        return {points:account.points};
      });
      if(r.abort){res.status(r.status).json(r.payload);return;}
      res.status(200).json({ok:true,...r});return;
    }
    if (action === "transfer") {
      const units = Math.round(Number(body.amount) * 100);
      const to = String(body.to || "").trim();
      if (!Number.isSafeInteger(units) || units <= 0 || units > 1000000 || !/^[0-9]{1,15}$/.test(to)) { res.status(400).json({ok:false,error:"fields"}); return; }
      const id = transferKey(body);
      if (!id) {res.status(400).json({ok:false,error:"fields"});return;}
      const r = await transact("wallet transfer", function (data) {
        const account = authAccount(data, body);
        if (!account) return reject(401,"auth");
        if (!transferPolicy(data, account).allowed) return reject(403,"denied");
        return moveBalance(data, account, to, units, { kind:"wallet", account: account.acctNo }, id);
      });
      if (r.abort) { res.status(r.status).json(r.payload); return; }
      res.status(200).json({ ok:true, ...r });
      return;
    }

    if(action==='apply_to_be_agent'){
      const name=typeof body.name==='string'?body.name.trim():'',phone=typeof body.phone==='string'?body.phone.trim():'',area=typeof body.area==='string'?body.area.trim():'';
      if(body.consent!==true||body.website||name.length<2||name.length>80||area.length>80||!/^\+?[0-9]{7,15}$/.test(phone)){res.status(400).json({ok:false,error:'fields'});return;}
      const cfg=await readConfig();
      if(cfg.agentProgram?.recruiting!==true){res.status(403).json({ok:false,error:'closed'});return;}
      const time=Date.now(), id=randomUUID(), clean=phone.replace(/^\+/,'');
      const result=await transact('agent application',async data=>{
        if((await readConfig()).agentProgram?.recruiting!==true)return reject(403,'closed');
        const rows=data.agentApplications||[];
        if(rows.some(o=>o.phone.replace(/^\+/,'')===clean&&time-Date.parse(o.at)<7*86400000))return reject(409,'duplicate');
        if(rows.length>=250||rows.filter(o=>time-Date.parse(o.at)<3600000).length>=20)return reject(429,'full');
        (data.agentApplications||=[]).push({id,name,phone,area,at:new Date(time).toISOString()});return {};
      });
      if(result.abort){res.status(result.status).json(result.payload);return;}
      res.status(200).json({ok:true});return;
    }

    /* ---------- admin (owner + agents) ---------- */
    /* public directory for the وكلاءنا page: names + optional WhatsApp, no auth */
    if (action === "agents_public") {
      const cfg=await readConfig();if(cfg.agentProgram?.directoryVisible===false){res.status(404).json({ok:false,error:'hidden'});return;}
      const { data } = await readData();
      res.status(200).json({ ok: true, agents: (data.agents || []).filter(function (x) { return x.public !== false; }).map(function (x) { return { name: x.name, phone: x.phone || "" }; }) });
      return;
    }

    let authz = null;
    if (body.password === ADMIN_PASSWORD) {
      authz = { role: "owner", perms: { topups: true, stock: true, view: true, accounts: true } };
    } else {
      const ad = await readData();
      authz = authorizeAdmin(body, ad.data);
    }
    if (!authz) { res.status(401).json({ ok: false, error: "auth" }); return; }
    const perms = authz.perms;

    if(action==='admin_agent_applications'||action==='admin_agent_application_delete'){
      if(authz.role!=='owner'){res.status(403).json({ok:false,error:'perm'});return;}
      if(action==='admin_agent_applications'){
        const {data}=await readData();res.status(200).json({ok:true,rows:(data.agentApplications||[]).slice().reverse()});return;
      }
      if(typeof body.id!=='string'||!/^[-a-f0-9]{36}$/.test(body.id)){res.status(400).json({ok:false,error:'fields'});return;}
      const result=await transact('remove agent application',data=>{
        const rows=data.agentApplications||[], i=rows.findIndex(x=>x.id===body.id);
        if(i<0)return reject(404,'missing');rows.splice(i,1);return {};
      });
      if(result.abort){res.status(result.status).json(result.payload);return;}
      res.status(200).json({ok:true});return;
    }

    /* ---------- agents management (owner only) ---------- */
    if (action === "admin_agents") {
      if (authz.role !== "owner") { res.status(403).json({ ok: false, error: "perm" }); return; }
      const { data } = await readData();
      res.status(200).json({ ok: true, agents: (data.agents || []).map(function (x) { return { id: x.id, name: x.name, phone: x.phone || "", public: x.public !== false, perms: x.perms || {}, at: x.at || "" }; }) });
      return;
    }

    /* agent transfers credit from his own wallet (matched by his phone) to a customer */
    if (action === "agent_transfer") {
      if (authz.role !== "agent" || !perms.transfer) { res.status(403).json({ ok: false, error: "perm" }); return; }
      const amount = Math.round(Number(body.amount) * 100) / 100;
      const to = String(body.to || "").trim();
      const cfg = await readConfig();
      const code = String(body.currency || "USD").toUpperCase().slice(0, 5);
      let rate = 1;
      if (code === "SDG") { rate = cfg.currencies?.rate; if (!Number.isFinite(rate) || rate <= 0) { res.status(400).json({ok:false,error:"currency"}); return; } }
      else if (code !== "USD") {
        const list = cfg.currencies && Array.isArray(cfg.currencies.list) ? cfg.currencies.list : [];
        const f = list.find(function (x) { return x.code === code; });
        if (!f || !(f.rate > 0)) { res.status(400).json({ ok: false, error: "currency" }); return; }
        rate = f.rate;
      }
      const usd = Math.round((amount / rate) * 100) / 100;
      if (!(usd > 0) || usd > 10000 || !/^[0-9]{1,15}$/.test(to)) { res.status(400).json({ ok: false, error: "fields" }); return; }
      const id = transferKey(body);
      if (!id) {res.status(400).json({ok:false,error:"fields"});return;}
      const r = await transact("agent transfer", function (data) {
        const check = authorizeAdmin(body, data);
        if (!check || check.role !== "agent" || !check.perms.transfer) return reject(403,"perm");
        const rec = (data.agents || []).find(x => x.id === check.id);
        const wallets = rec?.walletAcct ? data.accounts.filter(x=>x.acctNo===rec.walletAcct) : rec?.phone ? data.accounts.filter(x=>x.phone===rec.phone) : [];
        const source = wallets.length===1 && wallets[0];
        if (!source) return reject(400,"no_wallet");
        if (!transferPolicy(data, source).allowed) return reject(403,"perm");
        return moveBalance(data, source, to, Math.round(usd * 100), { kind:"agent", agent:rec.id }, id);
      });
      if (r.abort) { res.status(r.status).json(r.payload); return; }
      res.status(200).json({ ok:true, ...r });
      return;
    }

    if (action === "admin_agent_save") {
      if (authz.role !== "owner") { res.status(403).json({ ok: false, error: "perm" }); return; }
      const name = String(body.name || "").trim().slice(0, 40);
      const pass = String(body.pass || "");
      const phone = String(body.phone || "").replace(/[^0-9]/g, "").slice(0, 15);
      const editing = !!body.id;
      if (!name || (!editing && pass.length < 4) || (editing && pass && pass.length < 4)) { res.status(400).json({ ok: false, error: "fields" }); return; }
      const r = await transact("agent save", function (data) {
        data.agents = data.agents || [];
        let a = body.id ? data.agents.find(function (x) { return x.id === body.id; }) : null;
        if (!a) {
          if (editing) return reject(404,"agent");
          if (data.agents.length >= 10) return { abort: true, status: 400, payload: { ok: false, error: "limit" } };
          if (data.agents.some(function (x) { return x.name === name; })) return { abort: true, status: 409, payload: { ok: false, error: "exists" } };
          a = { id: "G" + Date.now().toString(36), name: name, at: new Date().toISOString() };
          data.agents.push(a);
        } else if (data.agents.some(function (x) { return x.name === name && x.id !== a.id; })) {
          return { abort: true, status: 409, payload: { ok: false, error: "exists" } };
        }
        if (editing && a.name!==name && !pass) return reject(400,"password_required");
        a.name = name;
        if (pass) a.passHash = agentHash(name, pass);
        if (phone && data.agents.some(x => x.id !== a.id && x.phone === phone)) return reject(409,"agent_phone");
        const wallets = phone ? data.accounts.filter(x=>x.phone===phone) : [];
        if (body.transfer === true && wallets.length!==1) return reject(400,"no_wallet");
        if (wallets.length===1 && (data.agents || []).some(x=>x.id!==a.id && x.walletAcct===wallets[0].acctNo)) return reject(409,"agent_phone");
        a.walletAcct = wallets.length===1 ? wallets[0].acctNo : "";
        a.phone = phone;
        a.public = body.public !== false;
        a.perms = { topups: !!body.topups, stock: !!body.stock, transfer: !!body.transfer };
        return { id: a.id };
      });
      if (r.abort) { res.status(r.status).json(r.payload); return; }
      res.status(200).json({ ok: true, id: r.id });
      return;
    }

    if (action === "admin_agent_delete") {
      if (authz.role !== "owner") { res.status(403).json({ ok: false, error: "perm" }); return; }
      const r = await transact("agent delete", function (data) {
        data.agents = (data.agents || []).filter(function (x) { return x.id !== body.id; });
        return {};
      });
      if (r.abort) { res.status(r.status).json(r.payload); return; }
      res.status(200).json({ ok: true });
      return;
    }

    if (action === "admin_state") {
      if (!perms.view) { res.status(403).json({ ok: false, error: "perm" }); return; }
      await ensureAcctNos();
      const { data } = await readData();
      const accounts = data.accounts.map(function (x) {
        return { name: x.name, ...(perms.accounts?profileContact(x):{}), phone: x.phone || "", email: x.email || "", acctNo: x.acctNo || "", balance: x.balance, at: x.at || "", canTransfer: transferPolicy(data, x).allowed, transferManaged: transferPolicy(data, x).managed, transactions: (x.transactions || []).slice(-30).reverse() };
      });
      const stock = {};
      let stockCodes = 0;
      Object.keys(data.stock || {}).forEach(function (pid) {
        stock[pid] = {};
        Object.keys(data.stock[pid]).forEach(function (vn) {
          stock[pid][vn] = data.stock[pid][vn].length;
          stockCodes += data.stock[pid][vn].length;
        });
      });
      const confirmed = data.topups.filter(function (t) { return t.status === "confirmed"; });
      const stats = {
        accounts: data.accounts.length,
        totalBalance: Math.round(data.accounts.reduce(function (s, a) { return s + (a.balance || 0); }, 0) * 100) / 100,
        salesCount: data.purchases.length,
        salesUsd: Math.round(data.purchases.reduce((s,p)=>s+(Number.isFinite(p.grossUsd)?p.grossUsd:(Number(p.price)||0)+(Number(p.discount)||0)),0)*100)/100,
        topupsConfirmedCount: confirmed.length,
        topupsConfirmedUsd: Math.round(confirmed.reduce(function (s, t) { return s + (t.usd || 0); }, 0) * 100) / 100,
        pendingTopups: data.topups.filter(function (t) { return t.status === "pending"; }).length,
        stockCodes: stockCodes
      };
      res.status(200).json({
        ok: true,
        topups: data.topups.slice(-50).reverse().map(function (t) {
          return { id: t.id, phone: t.phone, amount: t.amount, currency: t.currency, usd: t.usd, status: t.status, at: t.at, senderName: t.senderName || "", txnNo: t.txnNo || "", method: t.method || "", detail:t.detail||"", detailLabel:t.detailLabel||"", fields:t.fields||[], hasReceipt: !!t.receiptPath, ...(authz.role==='owner'?{reverseEligible:t.status==='confirmed'&&!!linkedTopupCredit(data,t),reversal:t.reversal||undefined}:{}) };
        }),
        purchases: data.purchases.slice(-50).reverse().map(function (p) {
          return { id: p.id, phone: p.phone, product: p.product, variant: p.variant, price: p.price, at: p.at };
        }),
        accounts, stock, stats,
        role: authz.role, perms: perms, agentName: authz.name || ""
      });
      return;
    }

    if (action === "admin_receipt") {
      if (!perms.topups) { res.status(403).json({ ok: false, error: "perm" }); return; }
      const { data } = await readData();
      const t = data.topups.find(function (x) { return x.id === body.id; });
      if (!t || !t.receiptPath) { res.status(404).json({ ok: false, error: "receipt" }); return; }
      const rr = await fetch("https://api.github.com/repos/" + REPO + "/contents/" + t.receiptPath + "?ref=main", { headers: HEADERS });
      if (!rr.ok) { res.status(502).json({ ok: false, error: "receipt" }); return; }
      const rj = await rr.json();
      res.status(200).json({ ok: true, image: "data:image/jpeg;base64," + String(rj.content || "").replace(/\n/g, "") });
      return;
    }

    if(action==='admin_commercial' || action==='admin_commercial_save'){
      if(!perms.accounts){res.status(403).json({ok:false,error:'perm'});return;}
      if(action==='admin_commercial'){
        const {data}=await readData();res.status(200).json({ok:true,commercial:data.commercial||{revision:0,coupons:[],costs:[]}});return;
      }
      const cfg=await readConfig(), {coupons,costs}=body;
      const productIds=new Set(cfg.products.map(p=>p.id));
      const validExclusions=value=>value===undefined||(Array.isArray(value)&&value.length<=200&&value.every(id=>typeof id==='string'&&productIds.has(id)));
      const rewards=body.rewards;
      if(rewards?.welcome?.amount===0)rewards.welcome.enabled=false;
      if(rewards && !validRewards(rewards,cfg)){res.status(400).json({ok:false,error:'rewards'});return;}
      if(!Array.isArray(coupons)||coupons.length>100||new Set(coupons.map(x=>x?.code)).size!==coupons.length||!Array.isArray(costs)||costs.length>3000){res.status(400).json({ok:false,error:'commercial'});return;}
      if(coupons.some(x=>!x||!validExclusions(x.excludedProducts)||!/^([A-Z0-9_-]{2,32})$/.test(x.code)||!['percent','fixed'].includes(x.kind)||!Number.isFinite(x.value)||x.value<=0||!Number.isFinite(adminRate(cfg,x.currency||'USD'))||x.value>(x.kind==='percent'?100:10000*adminRate(cfg,x.currency||'USD'))||!Number.isFinite(x.min)||x.min<0||!Number.isSafeInteger(x.max)||x.max<0||!['','product','category','selected'].includes(x.scope)||(x.scope==='selected'&&(!Array.isArray(x.products)||!Array.isArray(x.categories)||x.products.length+x.categories.length<1||x.products.length>200||x.categories.length>30||x.products.some(id=>!cfg.products.some(p=>p.id===id))||x.categories.some(id=>!cfg.categories.some(c=>c.id===id))))||(x.scope==='product'&&!cfg.products.some(p=>p.id===x.target))||(x.scope==='category'&&!cfg.categories.some(p=>p.id===x.target))||(x.expires&&!Number.isFinite(Date.parse(x.expires))))||costs.some(x=>!x||!Number.isFinite(x.usd)||x.usd<0||x.usd>10000||!cfg.products.some(p=>p.id===x.productId&&p.variants.some(v=>v.name===x.variant)))){res.status(400).json({ok:false,error:'commercial'});return;}
      const r=await transact('commercial settings',function(data){
        const rev=data.commercial?.revision||0;if(body.revision!==rev)return reject(409,'stale');
        const priorCoupons=new Map((data.commercial?.coupons||[]).map(c=>[c.code,c]));
        data.commercial={revision:rev+1,coupons:coupons.map(({code,kind,value,currency,min,max,scope,target,products,categories,excludedProducts,expires,enabled,once})=>{
          const excluded=excludedProducts===undefined?priorCoupons.get(code)?.excludedProducts:excludedProducts;
          return {code,kind,value,currency:currency||'USD',min,max,scope,target,products:scope==='selected'?[...new Set(products)]:undefined,categories:scope==='selected'?[...new Set(categories)]:undefined,excludedProducts:Array.isArray(excluded)&&excluded.length?[...new Set(excluded)]:undefined,expires,enabled:enabled===true,once:once===true};
        }),costs:costs.map(({productId,variant,usd})=>({productId,variant,usd})),rewards:rewards ?? data.commercial?.rewards};return {revision:rev+1};
      });
      if(r.abort){res.status(r.status).json(r.payload);return;}
      res.status(200).json({ok:true,...r});return;
    }
    if (action === 'admin_sales_report') {
      if (!perms.accounts) {res.status(403).json({ok:false,error:'perm'});return;}
      const {data}=await readData();
      const from=String(body.from||''), to=String(body.to||'');
      if ((from&&!/^\d{4}-\d{2}-\d{2}$/.test(from))||(to&&!/^\d{4}-\d{2}-\d{2}$/.test(to))||(from&&to&&from>to)){res.status(400).json({ok:false,error:'fields'});return;}
      const rows=data.purchases.filter(o=>{const day=String(o.at||'').slice(0,10);return (!from||day>=from)&&(!to||day<=to);});
      const money=n=>Math.round(n*100)/100;
      const purchases=new Set(), cartCheckouts=new Set();
      const out={orders:rows.length,orderLines:rows.length,purchases:0,cartCheckouts:0,directPurchases:0,complete:0,cancelled:0,grossUsd:0,discountUsd:0,completedUsd:0,refundedUsd:0,pendingUsd:0,products:{},currencies:{},withCost:0,profitUsd:0,legacyFxCount:0};
      for(const o of rows){
        const amount=Number(o.price)||0, q=Number(o.qty)||1, st=orderStatus(o);
        const cartKey=o.checkout?JSON.stringify([o.account||o.phone||'',o.checkout]):null;
        if(cartKey){cartCheckouts.add(cartKey);purchases.add('cart:'+cartKey);}else purchases.add('direct:'+o.id);
        const known=/^[A-Z]{3,5}$/.test(o.currency||'')&&Number.isFinite(o.fx)&&o.fx>0, code=known?o.currency:'USD', fx=known?o.fx:1;
        if(!known)out.legacyFxCount++;
        const gross=Number.isFinite(o.grossUsd)?o.grossUsd:amount+(Number(o.discount)||0);
        out.grossUsd+=gross;out.discountUsd+=Number(o.discount)||0;
        const sums=out.currencies[code] ||= {original:0,usd:0,grossOriginal:0,grossUsd:0};
        sums.grossOriginal+=gross*fx;sums.grossUsd+=gross;
        if(st==='cancelled'){out.cancelled++;out.refundedUsd+=Number(o.refunded)||0;continue;}
        if(st!=='complete'){out.pendingUsd+=amount;continue;}
        out.complete++;const cash=Number.isFinite(o.charge?.paid)?o.charge.paid/100:amount;out.completedUsd+=cash;
        const product=String(o.product||'');if(!Object.hasOwn(out.products,product))Object.defineProperty(out.products,product,{value:0,writable:true,enumerable:true});out.products[product]+=q;
        sums.original+=cash*fx;sums.usd+=cash;
        if(Number.isFinite(o.costUsd)){out.withCost++;out.profitUsd+=cash-o.costUsd;}
      }
      out.purchases=purchases.size;out.cartCheckouts=cartCheckouts.size;out.directPurchases=purchases.size-cartCheckouts.size;
      for(const k of ['grossUsd','discountUsd','completedUsd','refundedUsd','pendingUsd','profitUsd'])out[k]=money(out[k]);
      for(const sums of Object.values(out.currencies))for(const k of Object.keys(sums))sums[k]=money(sums[k]);
      res.status(200).json({ok:true,...out});return;
    }
    if (action === 'admin_orders' || action === 'admin_transfers' || action === 'admin_coupon_usage') {
      if (!perms.accounts) {res.status(403).json({ok:false,error:'perm'});return;}
      const {data}=await readData();
      if(action==='admin_coupon_usage'){const counts={};for(const x of data.couponUses || [])counts[x.code]=(counts[x.code]||0)+1;res.status(200).json({ok:true,counts});return;}
      const rows=action==='admin_orders' ? data.purchases : (data.transfers || []);
      const offset=Math.min(1000000,Math.max(0,parseInt(body.offset,10)||0));
      const page=rows.slice(Math.max(0,rows.length-offset-25),Math.max(0,rows.length-offset)).reverse();
      res.status(200).json({ok:true,rows:action==='admin_orders'?page.map(({reservation,...o})=>({...o,customerProfile:profileContact(orderOwner(data,o)),reserved:reservation?.codes.length || 0})):page,total:rows.length,offset});return;
    }
    if (action === 'admin_order_edit') {
      if (!perms.accounts) {res.status(403).json({ok:false,error:'perm'});return;}
      const cfg=await readConfig();
      const next=String(body.status || ''), reason=String(body.reason || '').trim().slice(0,250), note=String(body.note || '').trim().slice(0,500);
      const qty=Number(body.qty), units=Math.round(Number(body.price)*100), mode=body.delivery;
      if (!Object.hasOwn(STATES,next) || !reason || !Number.isSafeInteger(qty) || qty<1 || qty>25 || !Number.isSafeInteger(units) || units<0 || units>1000000 || !['auto','manual'].includes(mode)) {res.status(400).json({ok:false,error:'fields'});return;}
      const r=await transact('order edit',function(data){
        const order=data.purchases.find(o=>o.id===body.id);
        if (!order) return reject(404,'order');
        if ((order.rev || 0)!==body.rev) return reject(409,'stale');
        const prior=orderStatus(order), before={status:prior,product:order.product,variant:order.variant,qty:order.qty||1,price:order.price,ref:order.ref||'',delivery:order.delivery||'auto'};
        if (next!==prior && !STATES[prior].includes(next)) return reject(409,'transition');
        const final=prior==='complete'||prior==='cancelled';
        const item=!final && next!=='cancelled' && catalogItem(cfg,body.productId,Number(body.vi));
        if (item && mode==='auto' && item.p.delivery!=='auto') return reject(400,'product');
        if (!final && next!=='cancelled' && !item) return reject(400,'product');
        const account=orderOwner(data,order), at=new Date().toISOString(), old=Math.round(order.price*100);
        if (!final && (!account || !Number.isSafeInteger(old) || old<0)) return reject(409,'account');
        if (!final && next==='cancelled') {
          releaseReservation(data,order);
          order.refunded=refundOrder(account,order,old,at);
        } else if (!final) {
          const remaining=manualRemaining(data,item.p,item.v,order.id);
          if(remaining!==null&&qty>remaining&&!(order.productId===item.p.id&&order.variant===item.v.name&&qty<=(order.qty||1)))return reject(409,'nostock');
          const promoted=Boolean(order.charge?.welcome||order.charge?.loyalty);
          if(promoted && (units!==old||item.p.id!==order.productId))return reject(409,'promo_edit');
          if (!promoted && Math.round(account.balance*100)+old-units<0)return reject(402,'balance');
          const ref=String(body.ref || '').trim().slice(0,500);
          if (mode==='manual' && item.p.inputLabel && item.p.inputRequired!==false && !ref && next==='complete') return reject(400,'ref');
          const needsCodes=mode==='auto' && ['progress','complete'].includes(next);
          if(order.reservation && (!needsCodes || order.reservation.pid!==item.p.id || order.reservation.variant!==item.v.name || order.reservation.codes.length!==qty)) releaseReservation(data,order);
          if(needsCodes && !order.reservation){
            const codes=consumeCodes(data,item.p.id,item.v.name,qty);
            if(!codes) return reject(409,'nostock');
            order.reservation={pid:item.p.id,variant:item.v.name,codes};
          }
          if(next==='complete' && mode==='auto'){
            order.codes=order.reservation.codes; order.code=order.codes.join('\n'); delete order.reservation;
          }
          if (next==='complete' && mode==='manual') {
            const message=String(body.delivered || '').trim().slice(0,1000);
            const blocked=new Set([...usedCodes(data),...heldCodes(data),...Object.values(data.stock || {}).flatMap(x=>Object.values(x).flat())]);
            if (message.split('\n').some(x=>blocked.has(x.trim()))) return reject(409,'duplicate_delivery');
            order.code=message;
          }
          if(!promoted&&units!==old){ledger(account,old-units,'order_adjust',order.id,at);order.charge={paid:units,welcome:0,loyalty:0};}
          Object.assign(order,{product:item.p.name,productEn:item.p.en?.name||undefined,productId:item.p.id,variant:item.v.name,variantEn:item.v.en?.name||undefined,vi:Number(body.vi),qty,price:units/100,costUsd:skuCost(data,item.p,item.v,qty),ref,delivery:mode});
          if (next==='complete') {order.deliveredAt=at;order.deliveredBy='المالك';rewardOrder(data,account,order,at);}
        }
        order.status=next;order.rev=(order.rev||0)+1;
        const after={status:next,product:order.product,variant:order.variant,qty:order.qty||1,price:order.price,ref:order.ref||'',delivery:order.delivery||'auto',refund:next==='cancelled'?order.refunded:undefined};
        (order.audit ||= []).push({at,actor:'المالك',kind:'edit',reason,note,before,after});
        return {order};
      });
      if(r.abort){res.status(r.status).json(r.payload);return;}
      res.status(200).json({ok:true,...r});return;
    }

    if (action === "admin_transfer_toggle") {
      if (!perms.accounts) { res.status(403).json({ ok: false, error: "perm" }); return; }
      const r = await transact("transfer toggle", function (data) {
        const a = data.accounts.find(x => body.acct ? x.acctNo === body.acct : x.phone && x.phone === body.phone);
        if (a && transferPolicy(data,a).managed) return reject(409,"agent_managed");
        if (!a) return { abort: true, status: 404, payload: { ok: false, error: "account" } };
        a.canTransfer = !!body.allow;
        return { canTransfer: a.canTransfer };
      });
      if (r.abort) { res.status(r.status).json(r.payload); return; }
      res.status(200).json({ ok: true, canTransfer: r.canTransfer });
      return;
    }

    if (action === "admin_adjust") {
      if (!perms.accounts) { res.status(403).json({ ok: false, error: "perm" }); return; }
      const amount = Math.round(Number(body.amount) * 100) / 100;
      const note = String(body.note || "").trim().slice(0, 120);
      const cfg = await readConfig();
      const code = String(body.currency || "USD").toUpperCase().slice(0, 5);
      let rate = 1, label = "";
      if (code === "SDG") { rate = cfg.currencies && cfg.currencies.rate > 0 ? cfg.currencies.rate : 1; label = "ج.س"; }
      else if (code !== "USD") {
        const list = cfg.currencies && Array.isArray(cfg.currencies.list) ? cfg.currencies.list : [];
        const f = list.find(function (x) { return x.code === code; });
        if (!f || !(f.rate > 0)) { res.status(400).json({ ok: false, error: "currency" }); return; }
        rate = f.rate; label = f.name || f.code;
      }
      const usdAmount = Math.round((amount / rate) * 100) / 100;
      if (!usdAmount || Math.abs(usdAmount) > 10000) { res.status(400).json({ ok: false, error: "fields" }); return; }
      const orig = code !== "USD" ? (Math.abs(amount).toLocaleString("en-US") + " " + label + " ≈ $" + Math.abs(usdAmount)) : "";
      const r = await transact("admin adjust", function (data) {
        const a = findAccountAny(data, body.phone || body.acct);
        if (!a) return { abort: true, status: 404, payload: { ok: false, error: "account" } };
        if (usdAmount < 0 && a.balance + usdAmount < 0) return { abort: true, status: 400, payload: { ok: false, error: "balance" } };
        a.balance = Math.round((a.balance + usdAmount) * 100) / 100;
        a.transactions = a.transactions || [];
        a.transactions.push({
          type: usdAmount > 0 ? "admin_add" : "admin_deduct",
          amount: usdAmount,
          note: (usdAmount > 0 ? "إضافة رصيد من الإدارة" : "سحب رصيد من الإدارة") + (orig ? " — " + orig : "") + (note ? " — " + note : ""),
          at: new Date().toISOString()
        });
        return { balance: a.balance };
      });
      if (r.abort) { res.status(r.status).json(r.payload); return; }
      res.status(200).json({ ok: true, balance: r.balance });
      return;
    }

    if (action === "admin_reset_pin") {
      if (!perms.accounts) { res.status(403).json({ ok: false, error: "perm" }); return; }
      const pin = String(body.pin || "");
      if (!validNewPassword(body.pin)) { res.status(400).json({ ok: false, error: "password_rules" }); return; }
      const r = await transact("reset pin", function (data) {
        const a = findAccountAny(data, body.phone || body.acct);
        if (!a) return { abort: true, status: 404, payload: { ok: false, error: "account" } };
        setCustomerPassword(a,pin);
        return {};
      });
      if (r.abort) { res.status(r.status).json(r.payload); return; }
      res.status(200).json({ ok: true });
      return;
    }

    if (action === "admin_confirm" || action === "admin_reject") {
      if (!perms.topups) { res.status(403).json({ ok: false, error: "perm" }); return; }
      const confirm = action === "admin_confirm";
      const r = await transact(action, function (data) {
        const t = data.topups.find(function (x) { return x.id === body.id; });
        if (!t || t.status !== "pending") return { abort: true, status: 404, payload: { ok: false, error: "topup" } };
        // Recharge rows store the exact login phone or email, not a loosely normalized lookup.
        const key=typeof t.phone==='string'?t.phone.trim():'';
        const matches=key?data.accounts.filter(a=>a.phone===key||(a.email&&a.email.toLowerCase()===key.toLowerCase())):[];
        const a=matches.length===1?matches[0]:null;
        const at = new Date().toISOString();
        if (confirm) {
          const units=Math.round(Number(t.usd)*100), balance=Math.round(Number(a?.balance)*100);
          if(!a || typeof a.acctNo!=='string'||!a.acctNo||data.accounts.filter(x=>x.acctNo===a.acctNo).length!==1)return reject(409,'account');
          if(!Number.isSafeInteger(units)||units<=0||!Number.isSafeInteger(balance)||!Number.isSafeInteger(balance+units))return reject(409,'topup');
          if((a.transactions||[]).some(x=>x.topupId===t.id))return reject(409,'topup');
          t.status='confirmed';t.credit={acctNo:a.acctNo,units,at,actor:authz.name||'المالك'};
          a.balance=(balance+units)/100;
          (a.transactions||=[]).push({type:'topup',amount:units/100,note:'شحن رصيد '+t.amount+' '+t.currency,topupId:t.id,at});
        } else {
          t.status = "rejected";
        }
      });
      if (r.abort) { res.status(r.status).json(r.payload); return; }
      res.status(200).json({ ok: true });
      return;
    }

    if (action === 'admin_topup_reverse') {
      if(authz.role!=='owner'){res.status(403).json({ok:false,error:'perm'});return;}
      const reason=typeof body.reason==='string'?body.reason.trim():'';
      if(body.confirm!==true||!reason||reason.length>200||typeof body.id!=='string'){res.status(400).json({ok:false,error:'fields'});return;}
      const r=await transact('topup reversal',data=>{
        const t=data.topups.find(x=>x.id===body.id);
        if(!t||t.status!=='confirmed')return reject(409,'topup');
        const credit=linkedTopupCredit(data,t);
        if(!credit)return reject(409,'unlinked');
        const {a,units}=credit,balance=Math.round(Number(a.balance)*100);
        if(!Number.isSafeInteger(balance)||balance<units)return reject(409,'balance');
        const at=new Date().toISOString();
        a.balance=(balance-units)/100;
        (a.transactions||=[]).push({type:'topup_reversal',amount:-units/100,note:'عكس شحن الرصيد '+t.id,topupId:t.id,at});
        t.status='reversed';t.reversal={at,reason,actor:'المالك',usd:units/100};
        return {balance:a.balance};
      });
      if(r.abort){res.status(r.status).json(r.payload);return;}
      res.status(200).json({ok:true,balance:r.balance});return;
    }

    if (action === 'admin_stock_add' || action === 'admin_stock_withdraw' || action === 'admin_stock_info') {
      if (!perms.stock) {res.status(403).json({ok:false,error:'perm'});return;}
      const pid=String(body.productId || ''), vn=String(body.variant || '').trim();
      const item=(await readConfig()).products.find(p=>p.id===pid && p.delivery==='auto' && (p.variants || []).some(v=>v.name===vn));
      if (!item) {res.status(400).json({ok:false,error:'product'});return;}
      if (action==='admin_stock_info') {
        const {data}=await readData();
        const used=(data.purchases || []).filter(o=>(o.productId===pid || (!o.productId && o.product===item.name)) && o.variant===vn && orderStatus(o)==='complete').reduce((n,o)=>n+((o.codes?.length)||(o.code?1:0)),0);
        const audit=(data.stockAudit || []).filter(x=>x.pid===pid && x.variant===vn).slice(-50).reverse().map(x=>({pid:x.pid,variant:x.variant,qty:x.qty,kind:x.kind,reason:x.reason,actor:x.actor,at:x.at,withdrawalRef:x.withdrawalRef,availableAfter:x.availableAfter}));
        res.status(200).json({ok:true,available:stockCounts(data)[pid]?.[vn] || 0,used,reserved:(data.purchases || []).reduce((n,o)=>n+(o.reservation?.pid===pid && o.reservation.variant===vn ? o.reservation.codes.length : 0),0),audit});return;
      }
      const add=action==='admin_stock_add', lines=String(body.codes || '').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
      const qty=Number(body.qty), reason=String(body.reason || '').trim().slice(0,200);
      if (add ? (!lines.length || lines.length>500 || lines.some(x=>x.length>500)) : (!Number.isSafeInteger(qty)||qty<1||qty>500||body.confirm!==true||!reason)) {res.status(400).json({ok:false,error:'fields'});return;}
      const r=await transact(add?'stock add':'stock withdraw',function(data){
        const caller=authorizeAdmin(body,data);
        if (!caller?.perms.stock) return reject(403,'perm');
        const slot=stockSlot(data,pid,vn,true);
        if (!slot) return reject(400,'product');
        const used=new Set([...usedCodes(data),...heldCodes(data)]), old=[...new Set(slot)].filter(x=>!used.has(x));
        let changed=0;
        if (add) {
          const seen=new Set([...used,...Object.values(data.stock).flatMap(o=>Object.values(o).flat())]);
          const fresh=[...new Set(lines)].filter(x=>!seen.has(x));
          changed=fresh.length; slot.push(...fresh);
        } else {
          if(old.length<qty) return reject(409,'nostock');
          const removed=new Set(old.slice(0,qty)); changed=qty;
          slot.splice(0,slot.length,...slot.filter(x=>!removed.has(x)));
        }
        const count=stockCounts(data)[pid]?.[vn] || 0;
        let withdrawalRef;
        if(!add){do{withdrawalRef='SW-'+randomUUID().replaceAll('-','').slice(0,12).toUpperCase();}while((data.stockAudit||[]).some(x=>x.withdrawalRef===withdrawalRef));}
        if(changed) (data.stockAudit ||= []).push({pid,variant:vn,qty:changed,kind:add?'add':'withdraw',reason:reason||undefined,actor:caller.name||'المالك',at:new Date().toISOString(),withdrawalRef,availableAfter:add?undefined:count});
        return {count,changed,skipped:add?lines.length-changed:0,withdrawalRef};
      });
      if(r.abort){res.status(r.status).json(r.payload);return;}
      res.status(200).json({ok:true,...r});return;
    }

    res.status(400).json({ ok: false, error: "action" });
  } catch (e) {
    res.status(502).json({ ok: false, error: String(e && e.message || e) });
  }
}
