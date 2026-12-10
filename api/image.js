const REPO = process.env.REPO || "goodmsabvcvc-eng/souqstore";
const BRANCH = process.env.BRANCH || "main";
const TOKEN = process.env.GITHUB_TOKEN;

export default async function handler(req, res) {
  const p = String((req.query && req.query.p) || "");
  if (!/^assets\/p-[a-zA-Z0-9-]+\.jpg$/.test(p)) { res.status(400).json({ ok: false }); return; }
  try {
    const r = await fetch("https://api.github.com/repos/" + REPO + "/contents/" + p + "?ref=" + BRANCH, {
      headers: {
        Authorization: "Bearer " + TOKEN,
        Accept: "application/vnd.github.raw+json",
        "User-Agent": "souqstore-store"
      }
    });
    if (!r.ok) { res.status(404).json({ ok: false }); return; }
    const buf = Buffer.from(await r.arrayBuffer());
    res.setHeader("Content-Type", "image/jpeg");
    res.setHeader("Cache-Control", "public, max-age=300");
    res.status(200).send(buf);
  } catch (e) {
    res.status(502).json({ ok: false });
  }
}
