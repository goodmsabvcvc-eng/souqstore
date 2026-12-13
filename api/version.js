export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.status(200).json({ ok: true, v: "20261213ag" });
}
