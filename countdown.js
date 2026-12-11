/* Compte à rebours de sortie de l'ebook « Trop gentil ».
   Une seule date à modifier ici : elle doit correspondre à ta vraie date de sortie.
   Format ISO avec fuseau : "AAAA-MM-JJTHH:MM:SS+01:00" (heure de Bruxelles/Paris en hiver). */
window.LAVIEDHOM_EBOOK_LAUNCH = "2026-12-01T09:00:00+01:00";

(function () {
  "use strict";
  var target = new Date(window.LAVIEDHOM_EBOOK_LAUNCH).getTime();
  var blocks = document.querySelectorAll("[data-countdown]");
  if (!blocks.length || isNaN(target)) return;
  var pad = function (n) { return (n < 10 ? "0" : "") + n; };

  function tick() {
    var diff = Math.max(0, target - Date.now());
    var d = Math.floor(diff / 864e5), h = Math.floor(diff / 36e5) % 24, m = Math.floor(diff / 6e4) % 60, s = Math.floor(diff / 1e3) % 60;
    var vals = { d: pad(d), h: pad(h), m: pad(m), s: pad(s) };
    blocks.forEach(function (b) {
      b.querySelectorAll("[data-cd]").forEach(function (el) {
        var v = vals[el.getAttribute("data-cd")];
        if (el.textContent !== v) {
          el.textContent = v;
          el.classList.remove("flip"); void el.offsetWidth; el.classList.add("flip");
        }
      });
      if (diff === 0) {
        b.hidden = true;
        var done = b.parentNode.querySelector("[data-countdown-done]");
        if (done) done.hidden = false;
      }
    });
    if (diff > 0) setTimeout(tick, 1000 - (Date.now() % 1000));
  }
  tick();
})();
