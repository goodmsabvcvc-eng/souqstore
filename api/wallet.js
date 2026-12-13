import { createHash, randomUUID } from "crypto";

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

function authAccount(data, body) {
  if (typeof body.pin !== "string") return null;
  if (typeof body.email === "string" && body.email.trim()) {
    const em = body.email.trim().toLowerCase();
    const a = data.accounts.find(function (x) { return x.email && x.email === em; });
    if (!a || a.pinHash !== pinHash("e|" + em, body.pin)) return null;
    return a;
  }
  if (typeof body.phone !== "string") return null;
  const phone = body.phone.replace(/[^0-9]/g, "");
  if (!phone) return null;
  const a = findAccount(data, phone);
  if (!a) return null;
  if (a.pinHash === pinHash(phone, body.pin)) return a;
  // email-identity account that also has a phone number: salt is the email
  if (a.email && a.pinHash === pinHash("e|" + a.email, body.pin)) return a;
  return null;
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

const STATES = {new:['review','progress','cancelled'],review:['progress','cancelled'],progress:['complete','failed','cancelled'],failed:['review','progress','cancelled'],complete:[],cancelled:[]};
function orderStatus(order) { return order.status || 'complete'; }
function orderOwner(data, order) { return data.accounts.find(a => order.account ? a.acctNo === order.account : (a.phone || a.email) === order.phone); }
function ledger(a, units, type, id, at) {
  a.balance = (Math.round(a.balance * 100) + units) / 100;
  if (units) (a.transactions ||= []).push({type,amount:units/100,note:'طلب ' + id,orderId:id,at});
}
function catalogItem(cfg, pid, vi) {
  const p = (cfg.products || []).find(x => x.id === pid);
  const v = Number.isInteger(vi) && p?.variants?.[vi];
  return p && p.available !== false && v ? {p,v} : null;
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

function publicAccount(a, data) {
  const contact = a.phone || a.email || "";
  return {
    name: a.name,
    phone: a.phone || "",
    email: a.email || "",
    acctNo: a.acctNo || "",
    balance: a.balance,
    canTransfer: transferPolicy(data, a).allowed,
    topups: data.topups.filter(function (t) { return t.phone === contact; }).map(function (t) {
      return { id: t.id, amount: t.amount, currency: t.currency, usd: t.usd, status: t.status, at: t.at };
    }).reverse(),
    purchases: data.purchases.filter(function (p) { return p.account ? p.account === a.acctNo : p.phone === contact; }).map(function (p) {
      return { id: p.id, product: p.product, variant: p.variant, code: orderStatus(p) === "complete" ? (p.code || (p.codes || []).join("\n")) : "", price: p.price, at: p.at, ref: p.ref || "", status: orderStatus(p), qty: p.qty || 1, delivery: p.delivery || "auto", deliveredAt: p.deliveredAt || "" };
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

    if (action === "signup") {
      const phone = String(body.phone || "").replace(/[^0-9]/g, "");
      const pin = String(body.pin || "");
      const name = String(body.name || "").trim().slice(0, 60);
      const email = String(body.email || "").trim().toLowerCase().slice(0, 120);
      if (email) {
        // email-identity account: password 4-40 chars, phone optional
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || pin.length < 4 || pin.length > 40 || !name) {
          res.status(400).json({ ok: false, error: "fields" }); return;
        }
        if (phone && (phone.length < 9 || phone.length > 15)) {
          res.status(400).json({ ok: false, error: "fields" }); return;
        }
        const r = await transact("signup " + email, function (data) {
          if (data.accounts.some(function (x) { return x.email === email; })) return { abort: true, status: 409, payload: { ok: false, error: "exists" } };
          if (phone && findAccount(data, phone)) return { abort: true, status: 409, payload: { ok: false, error: "exists_phone" } };
          data.acctSeq = data.acctSeq || 100000;
          data.accounts.push({ phone: phone, email: email, pinHash: pinHash("e|" + email, pin), name: name, acctNo: String(++data.acctSeq), balance: 0, transactions: [], at: new Date().toISOString() });
        });
        if (r.abort) { res.status(r.status).json(r.payload); return; }
        res.status(200).json({ ok: true });
        return;
      }
      if (phone.length < 9 || phone.length > 15 || !/^[0-9]{4,8}$/.test(pin) || !name) {
        res.status(400).json({ ok: false, error: "fields" }); return;
      }
      const r = await transact("signup " + phone, function (data) {
        if (findAccount(data, phone)) return { abort: true, status: 409, payload: { ok: false, error: "exists" } };
        data.acctSeq = data.acctSeq || 100000;
        data.accounts.push({ phone, pinHash: pinHash(phone, pin), name, acctNo: String(++data.acctSeq), balance: 0, transactions: [], at: new Date().toISOString() });
      });
      if (r.abort) { res.status(r.status).json(r.payload); return; }
      res.status(200).json({ ok: true });
      return;
    }

    if (action === "stock") {
      const {data}=await readData();
      res.status(200).json({ok:true,counts:stockCounts(data)});return;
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
      const sessionPin = String(Math.floor(10000000 + Math.random() * 90000000));
      const r = await transact("google auth", function (data) {
        let a = data.accounts.find(function (x) { return x.email === email; });
        if (!a) {
          data.acctSeq = data.acctSeq || 100000;
          a = { phone: "", email: email, pinHash: "", name: name, acctNo: String(++data.acctSeq), balance: 0, transactions: [], at: new Date().toISOString() };
          data.accounts.push(a);
        }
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
      const usd = Math.round((amount / rate) * 100) / 100;
      if (!(usd > 0) || usd > 5000) { res.status(400).json({ ok: false, error: "amount" }); return; }

      // Optional receipt image (JPEG data URI, compressed client-side).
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
        data.topups.push({ id, phone: a.phone || a.email || "", amount, currency, usd, senderName, txnNo, method, receiptPath, status: "pending", at: new Date().toISOString() });
        return { id };
      });
      if (r.abort) { res.status(r.status).json(r.payload); return; }
      res.status(200).json({ ok: true, id: r.id });
      return;
    }

    if (action === "buy") {
      const item = catalogItem(await readConfig(), body.productId, Number(body.variant));
      if (!item) { res.status(404).json({ok:false,error:"product"}); return; }
      const {p,v}=item, qty=1;
      const units=Math.round(((typeof v.sale === 'number' && v.sale>0 && v.sale<v.price) ? v.sale:v.price)*100);
      const key=String(body.requestId || (p.delivery==='auto' ? randomUUID() : ''));
      const manual=p.delivery !== 'auto', ref=String(body.ref || '').trim().slice(0,500);
      if (!Number.isSafeInteger(units) || units<=0 || (manual && p.inputLabel && !ref) || !/^[0-9a-f-]{36}$/i.test(key)) { res.status(400).json({ok:false,error:"fields"}); return; }
      const r=await transact('order create',function(data){
        const account=authAccount(data,body);
        if (!account || !account.acctNo) return reject(401,'auth');
        const prev=data.purchases.find(o=>o.account===account.acctNo && o.requestId===key);
        if (prev) return {id:prev.id, status:orderStatus(prev), code:orderStatus(prev)==='complete' ? prev.code : '', balance:account.balance};
        if (body.requestId && body.expectedCents !== units) return reject(409,"price_changed");
        if (Math.round(account.balance*100)<units) return reject(402,'balance');
        const codes=manual ? [] : consumeCodes(data,p.id,v.name,qty);
        if (!codes) return reject(409,'nostock');
        const at=new Date().toISOString(), id='P'+(data.seq++);
        const order={ id, requestId:key, account:account.acctNo, phone:account.phone || account.email, product:p.name, productId:p.id, variant:v.name, vi:Number(body.variant), qty, price:units/100, ref, at, status:manual?'new':'complete', delivery:manual?'manual':'auto', codes, code:codes.join('\n'), rev:1, audit:[] };
        if (!manual) {order.deliveredAt=at;order.deliveredBy='النظام';}
        order.audit.push({at,actor:'customer',kind:'created',status:order.status,price:order.price});
        data.purchases.push(order);ledger(account,-units,'buy',id,at);
        return {id, status:order.status, code:order.code, balance:account.balance};
      });
      if (r.abort) {res.status(r.status).json(r.payload);return;}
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

    /* ---------- admin (owner + agents) ---------- */
    /* public directory for the وكلاءنا page: names + optional WhatsApp, no auth */
    if (action === "agents_public") {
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
        return { name: x.name, phone: x.phone || "", email: x.email || "", acctNo: x.acctNo || "", balance: x.balance, at: x.at || "", canTransfer: transferPolicy(data, x).allowed, transferManaged: transferPolicy(data, x).managed, transactions: (x.transactions || []).slice(-30).reverse() };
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
        salesUsd: Math.round(data.purchases.reduce(function (s, p) { return s + (p.price || 0); }, 0) * 100) / 100,
        topupsConfirmedCount: confirmed.length,
        topupsConfirmedUsd: Math.round(confirmed.reduce(function (s, t) { return s + (t.usd || 0); }, 0) * 100) / 100,
        pendingTopups: data.topups.filter(function (t) { return t.status === "pending"; }).length,
        stockCodes: stockCodes
      };
      res.status(200).json({
        ok: true,
        topups: data.topups.slice(-50).reverse().map(function (t) {
          return { id: t.id, phone: t.phone, amount: t.amount, currency: t.currency, usd: t.usd, status: t.status, at: t.at, senderName: t.senderName || "", txnNo: t.txnNo || "", method: t.method || "", hasReceipt: !!t.receiptPath };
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

    if (action === 'admin_orders' || action === 'admin_transfers') {
      if (!perms.accounts) {res.status(403).json({ok:false,error:'perm'});return;}
      const {data}=await readData();
      const rows=action==='admin_orders' ? data.purchases : (data.transfers || []);
      const offset=Math.min(1000000,Math.max(0,parseInt(body.offset,10)||0));
      const page=rows.slice(Math.max(0,rows.length-offset-25),Math.max(0,rows.length-offset)).reverse();
      res.status(200).json({ok:true,rows:action==='admin_orders'?page.map(({reservation,...o})=>({...o,reserved:reservation?.codes.length || 0})):page,total:rows.length,offset});return;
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
          ledger(account,old,'refund',order.id,at); order.refunded=old/100;
        } else if (!final) {
          if (Math.round(account.balance*100)+old-units<0) return reject(402,'balance');
          const ref=String(body.ref || '').trim().slice(0,500);
          if (mode==='manual' && item.p.inputLabel && !ref && next==='complete') return reject(400,'ref');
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
          ledger(account,old-units,'order_adjust',order.id,at);
          Object.assign(order,{product:item.p.name,productId:item.p.id,variant:item.v.name,vi:Number(body.vi),qty,price:units/100,ref,delivery:mode});
          if (next==='complete') {order.deliveredAt=at;order.deliveredBy='المالك';}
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
      if (!/^[0-9]{4,8}$/.test(pin)) { res.status(400).json({ ok: false, error: "pin" }); return; }
      const r = await transact("reset pin", function (data) {
        const a = findAccountAny(data, body.phone || body.acct);
        if (!a) return { abort: true, status: 404, payload: { ok: false, error: "account" } };
        a.pinHash = pinHash(a.email ? "e|" + a.email : a.phone, pin);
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
        const a = findAccountAny(data, t.phone);
        const at = new Date().toISOString();
        if (confirm) {
          t.status = "confirmed";
          if (a) {
            a.balance = Math.round((a.balance + t.usd) * 100) / 100;
            a.transactions = a.transactions || [];
            a.transactions.push({ type: "topup", amount: t.usd, note: "شحن رصيد " + t.amount + " " + t.currency, at });
          }
        } else {
          t.status = "rejected";
        }
      });
      if (r.abort) { res.status(r.status).json(r.payload); return; }
      res.status(200).json({ ok: true });
      return;
    }

    if (action === 'admin_stock_add' || action === 'admin_stock_withdraw' || action === 'admin_stock_info') {
      if (!perms.stock) {res.status(403).json({ok:false,error:'perm'});return;}
      const pid=String(body.productId || ''), vn=String(body.variant || '').trim();
      const item=(await readConfig()).products.find(p=>p.id===pid && p.delivery==='auto' && (p.variants || []).some(v=>v.name===vn));
      if (!item) {res.status(400).json({ok:false,error:'product'});return;}
      if (action==='admin_stock_info') {
        const {data}=await readData();
        const used=(data.purchases || []).filter(o=>(o.productId===pid || (!o.productId && o.product===item.name)) && o.variant===vn && orderStatus(o)==='complete').reduce((n,o)=>n+((o.codes?.length)||(o.code?1:0)),0);
        const audit=(data.stockAudit || []).filter(x=>x.pid===pid && x.variant===vn).slice(-50).reverse();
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
        if(changed) (data.stockAudit ||= []).push({pid,variant:vn,qty:changed,kind:add?'add':'withdraw',reason:reason||undefined,actor:caller.name||'المالك',at:new Date().toISOString()});
        return {count:stockCounts(data)[pid]?.[vn] || 0,changed,skipped:add?lines.length-changed:0};
      });
      if(r.abort){res.status(r.status).json(r.payload);return;}
      res.status(200).json({ok:true,...r});return;
    }

    res.status(400).json({ ok: false, error: "action" });
  } catch (e) {
    res.status(502).json({ ok: false, error: String(e && e.message || e) });
  }
}
