import { createHash } from "crypto";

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
  return { role: "agent", name: a.name, perms: { topups: !!perms.topups, stock: !!perms.stock, transfer: !!perms.transfer, view: true, accounts: false } };
}

function publicAccount(a, data) {
  const contact = a.phone || a.email || "";
  return {
    name: a.name,
    phone: a.phone || "",
    email: a.email || "",
    acctNo: a.acctNo || "",
    balance: a.balance,
    canTransfer: !!a.canTransfer,
    topups: data.topups.filter(function (t) { return t.phone === contact; }).map(function (t) {
      return { id: t.id, amount: t.amount, currency: t.currency, usd: t.usd, status: t.status, at: t.at };
    }).reverse(),
    purchases: data.purchases.filter(function (p) { return p.phone === contact; }).map(function (p) {
      return { id: p.id, product: p.product, variant: p.variant, code: p.code, price: p.price, at: p.at, ref: p.ref || "" };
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
      const { data } = await readData();
      const counts = {};
      Object.keys(data.stock || {}).forEach(function (pid) {
        counts[pid] = {};
        const g = data.stock[pid] || {};
        Object.keys(g).forEach(function (vn) { counts[pid][vn] = (g[vn] || []).length; });
      });
      res.status(200).json({ ok: true, counts: counts });
      return;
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
      const cfg = await readConfig();
      const p = (cfg.products || []).find(function (x) { return x.id === body.productId; });
      if (!p || p.available === false || p.delivery !== "auto") { res.status(404).json({ ok: false, error: "product" }); return; }
      const vi = parseInt(body.variant, 10);
      const v = (p.variants || [])[vi];
      if (!v) { res.status(404).json({ ok: false, error: "variant" }); return; }
      const price = Math.round(((typeof v.sale === "number" && v.sale > 0 && v.sale < v.price) ? v.sale : v.price) * 100) / 100;
      const r = await transact("buy", function (data) {
        const a = authAccount(data, body);
        if (!a) return { abort: true, status: 401, payload: { ok: false, error: "auth" } };
        const stockArr = data.stock && data.stock[p.id] && data.stock[p.id][v.name];
        if (!Array.isArray(stockArr) || !stockArr.length) return { abort: true, status: 409, payload: { ok: false, error: "nostock" } };
        if (Math.round(a.balance * 100) < Math.round(price * 100)) return { abort: true, status: 402, payload: { ok: false, error: "balance", balance: a.balance } };
        const code = stockArr.shift();
        a.balance = Math.round((a.balance - price) * 100) / 100;
        const ref = String(body.ref || "").slice(0, 80);
        const id = "P" + (data.seq++);
        const at = new Date().toISOString();
        data.purchases.push({ id, phone: a.phone || a.email || "", product: p.name, variant: v.name, code, price, ref, at });
        a.transactions = a.transactions || [];
        a.transactions.push({ type: "buy", amount: -price, note: p.name + " — " + v.name, at });
        return { code, balance: a.balance, id };
      });
      if (r.abort) { res.status(r.status).json(r.payload); return; }
      res.status(200).json({ ok: true, code: r.code, balance: r.balance, id: r.id });
      return;
    }

    if (action === "transfer") {
      const amount = Math.round(Number(body.amount) * 100) / 100;
      const to = String(body.to || "").replace(/[^0-9]/g, "");
      if (!(amount > 0) || amount > 10000 || !to) { res.status(400).json({ ok: false, error: "fields" }); return; }
      const r = await transact("transfer", function (data) {
        const a = authAccount(data, body);
        if (!a) return { abort: true, status: 401, payload: { ok: false, error: "auth" } };
        if (!a.canTransfer) return { abort: true, status: 403, payload: { ok: false, error: "denied" } };
        const b = findAccount(data, to);
        if (!b || b.phone === a.phone) return { abort: true, status: 404, payload: { ok: false, error: "recipient" } };
        if (a.balance < amount) return { abort: true, status: 400, payload: { ok: false, error: "balance" } };
        const at = new Date().toISOString();
        a.balance = Math.round((a.balance - amount) * 100) / 100;
        b.balance = Math.round((b.balance + amount) * 100) / 100;
        a.transactions = a.transactions || [];
        b.transactions = b.transactions || [];
        a.transactions.push({ type: "transfer_out", amount: -amount, note: "تحويل رصيد إلى " + b.name + " (" + (b.phone || b.email || b.acctNo || "") + ")", at: at });
        b.transactions.push({ type: "transfer_in", amount: amount, note: "تحويل رصيد من " + a.name + " (" + (a.phone || a.email || a.acctNo || "") + ")", at: at });
        return { balance: a.balance, toName: b.name };
      });
      if (r.abort) { res.status(r.status).json(r.payload); return; }
      res.status(200).json({ ok: true, balance: r.balance, toName: r.toName });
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
      const to = String(body.to || "").replace(/[^0-9]/g, "");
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
      const usd = Math.round((amount / rate) * 100) / 100;
      if (!(usd > 0) || usd > 10000 || !to) { res.status(400).json({ ok: false, error: "fields" }); return; }
      const orig = code !== "USD" ? (Math.abs(amount).toLocaleString("en-US") + " " + label + " ≈ $" + usd) : "";
      const r = await transact("agent transfer", function (data) {
        const rec = (data.agents || []).find(function (x) { return x.name === authz.name; });
        if (!rec || !rec.phone) return { abort: true, status: 400, payload: { ok: false, error: "no_wallet" } };
        const src = findAccount(data, rec.phone);
        if (!src) return { abort: true, status: 400, payload: { ok: false, error: "no_wallet" } };
        const dst = findAccountAny(data, to);
        if (!dst || dst === src) return { abort: true, status: 404, payload: { ok: false, error: "account" } };
        if (src.balance < usd) return { abort: true, status: 400, payload: { ok: false, error: "balance" } };
        const at = new Date().toISOString();
        src.balance = Math.round((src.balance - usd) * 100) / 100;
        dst.balance = Math.round((dst.balance + usd) * 100) / 100;
        src.transactions = src.transactions || [];
        dst.transactions = dst.transactions || [];
        src.transactions.push({ type: "transfer_out", amount: -usd, note: "تحويل إلى محفظة " + dst.name + (orig ? " — " + orig : ""), at: at });
        dst.transactions.push({ type: "transfer_in", amount: usd, note: "تحويل من الوكيل " + rec.name + (orig ? " — " + orig : ""), at: at });
        return { balance: src.balance, toName: dst.name };
      });
      if (r.abort) { res.status(r.status).json(r.payload); return; }
      res.status(200).json({ ok: true, balance: r.balance, toName: r.toName });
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
          if (data.agents.length >= 10) return { abort: true, status: 400, payload: { ok: false, error: "limit" } };
          if (data.agents.some(function (x) { return x.name === name; })) return { abort: true, status: 409, payload: { ok: false, error: "exists" } };
          a = { id: "G" + Date.now().toString(36), name: name, at: new Date().toISOString() };
          data.agents.push(a);
        } else if (data.agents.some(function (x) { return x.name === name && x.id !== a.id; })) {
          return { abort: true, status: 409, payload: { ok: false, error: "exists" } };
        }
        a.name = name;
        if (pass) a.passHash = agentHash(name, pass);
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
        return { name: x.name, phone: x.phone || "", email: x.email || "", acctNo: x.acctNo || "", balance: x.balance, at: x.at || "", canTransfer: !!x.canTransfer, transactions: (x.transactions || []).slice(-30).reverse() };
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

    if (action === "admin_transfer_toggle") {
      if (!perms.accounts) { res.status(403).json({ ok: false, error: "perm" }); return; }
      const r = await transact("transfer toggle", function (data) {
        const a = findAccount(data, String(body.phone || "").replace(/[^0-9]/g, ""));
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

    if (action === "admin_stock_add") {
      if (!perms.stock) { res.status(403).json({ ok: false, error: "perm" }); return; }
      const pid = String(body.productId || "");
      const vn = String(body.variant || "").trim();
      const codes = String(body.codes || "").split("\n").map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 500);
      if (!pid || !vn || !codes.length) { res.status(400).json({ ok: false, error: "fields" }); return; }
      const r = await transact("stock add " + pid, function (data) {
        data.stock = data.stock || {};
        data.stock[pid] = data.stock[pid] || {};
        data.stock[pid][vn] = (data.stock[pid][vn] || []).concat(codes);
        return { count: data.stock[pid][vn].length };
      });
      if (r.abort) { res.status(r.status).json(r.payload); return; }
      res.status(200).json({ ok: true, count: r.count });
      return;
    }

    res.status(400).json({ ok: false, error: "action" });
  } catch (e) {
    res.status(502).json({ ok: false, error: String(e && e.message || e) });
  }
}
