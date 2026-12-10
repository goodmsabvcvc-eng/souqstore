const TOKEN = process.env.GITHUB_TOKEN;
const REPO = process.env.CONFIG_REPO || "goodmsabvcvc-eng/souqstore";
const BRANCH = process.env.BRANCH || "main";

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  try {
    const r = await fetch("https://api.github.com/repos/" + REPO + "/contents/config.json?ref=" + BRANCH, {
      headers: {
        Authorization: "Bearer " + TOKEN,
        Accept: "application/vnd.github+json",
        "User-Agent": "config-svc",
      },
    });
    if (!r.ok) { res.status(502).json({ ok: false }); return; }
    const j = await r.json();
    const cfg = Buffer.from(j.content, "base64").toString("utf8");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.status(200).send(cfg);
  } catch (e) {
    res.status(500).json({ ok: false });
  }
};
