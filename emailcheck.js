/* Aide à la saisie des emails, partagée par toutes les pages.
   - propose une correction des fautes de frappe courantes (gmial.com vers gmail.com)
   - mesure le temps de remplissage (un robot envoie en < 2,5 s) : LVH.elapsed(input) */
(function () {
  "use strict";
  var DOMAINS = ["gmail.com", "hotmail.com", "hotmail.fr", "outlook.com", "outlook.fr", "live.fr", "live.be", "yahoo.com", "yahoo.fr",
    "icloud.com", "msn.com", "orange.fr", "free.fr", "sfr.fr", "laposte.net", "skynet.be", "telenet.be", "proton.me", "protonmail.com", "gmx.fr", "wanadoo.fr"];
  var TYPOS = { "gmial.com": "gmail.com", "gmal.com": "gmail.com", "gmaill.com": "gmail.com", "gmail.co": "gmail.com", "gmail.fr": "gmail.com",
    "gamil.com": "gmail.com", "gnail.com": "gmail.com", "gmail.cm": "gmail.com", "hotmial.com": "hotmail.com", "hotmal.com": "hotmail.com",
    "hotmail.co": "hotmail.com", "hotmai.fr": "hotmail.fr", "outlok.com": "outlook.com", "outllok.com": "outlook.com", "yahou.fr": "yahoo.fr",
    "yaho.fr": "yahoo.fr", "yahoo.co": "yahoo.com", "iclod.com": "icloud.com", "icoud.com": "icloud.com" };

  function dist(a, b) { // distance de Levenshtein
    var m = [], i, j;
    for (i = 0; i <= b.length; i++) m[i] = [i];
    for (j = 0; j <= a.length; j++) m[0][j] = j;
    for (i = 1; i <= b.length; i++) for (j = 1; j <= a.length; j++)
      m[i][j] = b[i - 1] === a[j - 1] ? m[i - 1][j - 1] : Math.min(m[i - 1][j - 1] + 1, m[i][j - 1] + 1, m[i - 1][j] + 1);
    return m[b.length][a.length];
  }
  function suggest(email) {
    var p = String(email || "").trim().toLowerCase().split("@");
    if (p.length !== 2 || !p[1]) return null;
    var d = p[1];
    if (DOMAINS.indexOf(d) >= 0) return null;
    if (TYPOS[d]) return p[0] + "@" + TYPOS[d];
    var best = null, bd = 3;
    DOMAINS.forEach(function (x) { var k = dist(d, x); if (k < bd) { bd = k; best = x; } });
    return best && bd <= 2 ? p[0] + "@" + best : null;
  }

  var starts = new WeakMap();
  function elapsed(input) { var s = starts.get(input); return s ? Date.now() - s : 0; }

  document.querySelectorAll('input[type="email"]').forEach(function (input) {
    var tip = document.createElement("button");
    tip.type = "button"; tip.className = "mail-tip"; tip.hidden = true;
    var host = input.closest(".field, .wl-row, .launch-row, .lead-row") || input;
    host.insertAdjacentElement("afterend", tip);
    var mark = function () { if (!starts.has(input)) starts.set(input, Date.now()); };
    input.addEventListener("focus", mark); input.addEventListener("input", mark);
    input.addEventListener("blur", function () {
      var s = suggest(input.value);
      tip.hidden = !s;
      if (s) tip.innerHTML = "Tu voulais dire <strong>" + s.replace(/</g, "&lt;") + "</strong> ?";
      tip.dataset.value = s || "";
    });
    tip.addEventListener("click", function () { input.value = tip.dataset.value; tip.hidden = true; input.focus(); });
  });

  window.LVH = { suggest: suggest, elapsed: elapsed };
})();
