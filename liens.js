(function () {
  "use strict";
  // Même endpoint que la landing : /api/subscribe relaie vers n8n -> Google Sheet + Gmail.
  // La colonne lead_magnet de la feuille permet de distinguer la liste d'attente.
  var CONFIG = {
    endpoint: "/api/subscribe",
    source: "linkinbio-waitlist",
    leadMagnet: "ebook-trop-gentil-waitlist"
  };
  var y = document.getElementById("y");
  if (y) y.textContent = new Date().getFullYear();

  var form = document.getElementById("wl-form");
  if (!form) return;
  var email = document.getElementById("wl-email");
  var consent = document.getElementById("wl-consent");
  var btn = document.getElementById("wl-btn");
  var msg = document.getElementById("wl-msg");
  var RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var label = btn.textContent;

  function utm() {
    var p = new URLSearchParams(location.search), o = {};
    ["source", "medium", "campaign", "content", "term"].forEach(function (k) {
      var v = p.get("utm_" + k); if (v) o[k] = v.slice(0, 120);
    });
    return o;
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    msg.textContent = ""; email.classList.remove("invalid");
    var value = email.value.trim().toLowerCase();
    if (!RE.test(value)) { email.classList.add("invalid"); email.focus(); msg.textContent = "Vérifie ton adresse email."; return; }
    if (!consent.checked) { msg.textContent = "Coche la case pour rejoindre la liste."; return; }

    btn.disabled = true; btn.textContent = "Inscription…";
    fetch(CONFIG.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: value, firstName: "", consent: true,
        source: CONFIG.source, leadMagnet: CONFIG.leadMagnet,
        submittedAt: new Date().toISOString(),
        page: location.origin + location.pathname, referrer: document.referrer || "",
        utm: utm(), language: navigator.language || "",
        website: document.getElementById("wl-website").value,
        elapsedMs: window.LVH ? window.LVH.elapsed(email) : undefined
      })
    })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          if (!r.ok) { var err = new Error(r.status); err.userMessage = d && d.error; throw err; }
        });
      })
      .then(function () { form.hidden = true; document.getElementById("wl-success").hidden = false; })
      .catch(function (err) {
        btn.disabled = false; btn.textContent = label;
        if (err && err.userMessage) email.classList.add("invalid");
        msg.textContent = (err && err.userMessage) || "Oups, réessaie dans un instant.";
      });
  });
})();
