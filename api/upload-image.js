const REPO = process.env.REPO || "goodmsabvcvc-eng/souqstore";
const BRANCH = process.env.BRANCH || "main";
const TOKEN = process.env.GITHUB_TOKEN;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

export default async function handler(req, res) {
  if (req.method !== "POST") { res.status(405).json({ ok: false }); return; }
  if (!TOKEN || !ADMIN_PASSWORD) { res.status(500).json({ ok: false }); return; }
  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = null; } }
  if (!body || body.password !== ADMIN_PASSWORD) { res.status(401).json({ ok: false, error: "auth" }); return; }
  const pid = String(body.productId || "").replace(/[^a-zA-Z0-9-]/g, "").slice(0, 40);
  const m = /^data:image\/jpeg;base64,(.+)$/.exec(String(body.image || ""));
  if (!pid || !m || String(body.image).length > 460000) { res.status(400).json({ ok: false, error: "fields" }); return; }
  const path = "assets/p-" + pid + "-" + Date.now().toString(36) + ".jpg";
  const headers = {
    Authorization: "Bearer " + TOKEN,
    Accept: "application/vnd.github+json",
    "Content-Type": "application/json",
    "User-Agent": "souqstore-admin"
  };
  try {
    const put = await fetch("https://api.github.com/repos/" + REPO + "/contents/" + path, {
      method: "PUT", headers,
      body: JSON.stringify({ message: "product image " + pid, content: m[1], branch: BRANCH })
    });
    if (!put.ok) { res.status(502).json({ ok: false, error: "write" }); return; }
    res.status(200).json({ ok: true, path: path });
  } catch (e) {
    res.status(502).json({ ok: false, error: "net" });
  }
}
