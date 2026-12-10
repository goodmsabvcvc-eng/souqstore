/* static info pages: store name + WhatsApp links from live config */
(function () {
  fetch("/api/config").then(function (r) { return r.json(); }).then(function (cfg) {
    var s = (cfg && cfg.store) || {};
    var name = s.name || "المتجر";
    document.querySelectorAll("[data-store]").forEach(function (el) { el.textContent = name; });
    document.title = document.title + " — " + name;
    var num = (s.support || s.whatsapp || "").replace(/[^0-9]/g, "");
    var msg = "السلام عليكم، عندي استفسار عن " + name;
    document.querySelectorAll("[data-wa]").forEach(function (el) {
      el.href = num ? "https://wa.me/" + num + "?text=" + encodeURIComponent(msg) : "#";
      el.hidden = !num;
    });
  }).catch(function () {});
})();
