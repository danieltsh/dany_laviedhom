(function () {
  "use strict";
  var cfg = window.LAVIEDHOM_CONFIG || {};
  var $ = function (id) { return document.getElementById(id); };
  if ($("year")) $("year").textContent = new Date().getFullYear();

  /* --- Révélation au scroll --- */
  var items = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    items.forEach(function (el) { io.observe(el); });
  } else { items.forEach(function (el) { el.classList.add("in"); }); }

  /* --- Barre de progression + CTA collant (visible après le hero, masqué près du formulaire) --- */
  var bar = $("progress-bar"), sticky = $("sticky-cta"), hero = document.querySelector(".hero"), signup = $("inscription");
  var signupVisible = false;
  if (signup && "IntersectionObserver" in window) {
    new IntersectionObserver(function (e) { signupVisible = e[0].isIntersecting; onScroll(); }, { threshold: 0.05 }).observe(signup);
  }
  function onScroll() {
    var h = document.documentElement, max = h.scrollHeight - h.clientHeight;
    if (bar) bar.style.width = (max > 0 ? (h.scrollTop / max) * 100 : 0) + "%";
    if (sticky && hero) {
      var show = h.scrollTop > hero.offsetHeight * 0.8 && !signupVisible;
      sticky.classList.toggle("show", show);
      sticky.setAttribute("aria-hidden", show ? "false" : "true");
      var a = sticky.querySelector("a"); if (a) a.tabIndex = show ? 0 : -1;
    }
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* --- Quiz d'auto‑identification --- */
  var chips = document.querySelectorAll(".chip"), qText = $("quiz-text"), qCta = $("quiz-cta");
  var LINES = [
    "Coche au moins une phrase.",
    "1 sur 5 : c’est un signal. Le guide t’aide à le comprendre.",
    "2 sur 5 : ton énergie fuit quelque part. Le guide te montre où.",
    "3 sur 5 : ce guide a été écrit pour quelqu’un comme toi.",
    "4 sur 5 : tu portes trop, et depuis longtemps. Commence par la partie 1.",
    "5 sur 5 : c’est exactement là que j’étais. Ce guide est pour toi."
  ];
  chips.forEach(function (c) {
    c.addEventListener("click", function () {
      c.setAttribute("aria-pressed", c.getAttribute("aria-pressed") === "true" ? "false" : "true");
      var n = document.querySelectorAll('.chip[aria-pressed="true"]').length;
      if (qText) { qText.textContent = LINES[n]; qText.classList.toggle("hot", n >= 3); }
      if (qCta) qCta.hidden = n === 0;
    });
  });

  /* --- UTM conservés pour la session --- */
  function getUtm() {
    var keys = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];
    var params = new URLSearchParams(location.search), utm = {}, stored = {};
    try { stored = JSON.parse(sessionStorage.getItem("lvh_utm") || "{}"); } catch (e) {}
    var save = {};
    keys.forEach(function (k) {
      var v = params.get(k) || stored[k];
      if (v) { utm[k.replace("utm_", "")] = v.slice(0, 120); save[k] = v.slice(0, 120); }
    });
    try { sessionStorage.setItem("lvh_utm", JSON.stringify(save)); } catch (e) {}
    return utm;
  }
  getUtm();

  function send(payload) {
    var ctrl = "AbortController" in window ? new AbortController() : null;
    var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, 15000);
    return fetch(cfg.webhookUrl || "/api/subscribe", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload), signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      clearTimeout(t);
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) { var err = new Error("HTTP " + r.status); err.userMessage = data && data.error; throw err; }
        return data;
      });
    }, function (e) { clearTimeout(t); throw e; });
  }
  function errText(e, fallback) { return (e && e.userMessage) || fallback; }
  function elapsed(input) { return window.LVH && input ? window.LVH.elapsed(input) : undefined; }
  function basePayload(email, firstName, source, leadMagnet) {
    return {
      email: email, firstName: firstName, consent: true, source: source, leadMagnet: leadMagnet,
      submittedAt: new Date().toISOString(), page: location.origin + location.pathname,
      referrer: document.referrer || "", utm: getUtm(), language: navigator.language || ""
    };
  }

  /* --- Liste d’attente ebook (bloc compte à rebours) --- */
  var lf = $("launch-form");
  if (lf) lf.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var lm = $("launch-msg"), le = $("launch-email"), lb = $("launch-btn");
    var em = le.value.trim().toLowerCase();
    lm.textContent = "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) { le.focus(); lm.textContent = "Vérifie ton adresse email."; return; }
    if (!$("launch-consent").checked) { lm.textContent = "Coche la case pour rejoindre la liste."; return; }
    var p = basePayload(em, "", "landing-countdown", "ebook-trop-gentil-waitlist");
    p.website = $("launch-website").value; p.elapsedMs = elapsed(le);
    lb.disabled = true; lb.textContent = "Inscription…";
    send(p).then(function () { lf.hidden = true; $("launch-ok").hidden = false; })
      .catch(function (e) { lb.disabled = false; lb.textContent = "Je le veux en premier"; lm.textContent = errText(e, "Oups, réessaie dans un instant."); });
  });

  /* --- Formulaire principal --- */
  var form = $("lead-form");
  if (!form) return;
  var msg = $("form-msg"), btn = $("submit-btn"), emailEl = $("email");
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var saved = { email: "", firstName: "" };
  function showError(t) { msg.textContent = t; msg.className = "form-msg error"; }

  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    msg.textContent = ""; msg.className = "form-msg"; emailEl.classList.remove("invalid");
    var email = emailEl.value.trim().toLowerCase();
    var firstName = $("firstName").value.trim();
    if (!EMAIL_RE.test(email)) { emailEl.classList.add("invalid"); emailEl.focus(); return showError("Vérifie ton adresse email."); }
    if (!$("consent").checked) return showError("Coche la case pour recevoir le guide.");

    var p = basePayload(email, firstName, cfg.source || "landing", cfg.leadMagnet || "");
    p.website = $("website").value; p.elapsedMs = elapsed(emailEl);
    var label = btn.textContent;
    btn.disabled = true; btn.textContent = "Envoi…";
    send(p).then(function (data) {
      saved = { email: email, firstName: firstName };
      $("success-name").textContent = firstName ? " " + firstName : "";
      $("success-email").textContent = email;
      startDelivery(email);
      btn.disabled = false; btn.textContent = label;
      form.hidden = true; $("success").hidden = false;
      $("success").scrollIntoView({ behavior: "smooth", block: "center" });
      if (window.gtag) window.gtag("event", "generate_lead", { method: "landing-porteur" });
    }).catch(function (e) {
      btn.disabled = false; btn.textContent = label;
      if (e && e.userMessage) emailEl.classList.add("invalid");
      showError(errText(e, "Oups, l’envoi a échoué. Réessaie dans un instant."));
    });
  });


  /* --- Écran « regarde ta boîte mail » : bouton vers la bonne messagerie, attente, renvoi --- */
  var PROVIDERS = [
    { re: /^(gmail|googlemail)\./, name: "Gmail", url: "https://mail.google.com/mail/u/0/#search/in%3Aanywhere+%22Ton+guide%22" },
    { re: /^(hotmail|outlook|live|msn)\./, name: "Outlook", url: "https://outlook.live.com/mail/0/" },
    { re: /^(yahoo|ymail)\./, name: "Yahoo Mail", url: "https://mail.yahoo.com/" },
    { re: /^(icloud|me|mac)\.com$/, name: "iCloud Mail", url: "https://www.icloud.com/mail" },
    { re: /^(proton|protonmail)\./, name: "Proton Mail", url: "https://mail.proton.me/" },
    { re: /^(orange|wanadoo)\.fr$/, name: "Orange Mail", url: "https://messagerie.orange.fr/" },
    { re: /^free\.fr$/, name: "Free Mail", url: "https://webmail.free.fr/" },
    { re: /^(skynet|proximus)\.be$/, name: "Proximus Mail", url: "https://webmail.proximus.be/" },
    { re: /^telenet\.be$/, name: "Telenet Mail", url: "https://mail.telenet.be/" },
    { re: /^gmx\./, name: "GMX", url: "https://www.gmx.fr/" },
    { re: /^laposte\.net$/, name: "La Poste Mail", url: "https://www.laposte.net/accueil" },
    { re: /^sfr\.fr$/, name: "SFR Mail", url: "https://webmail.sfr.fr/" }
  ];
  var etaTimer = null, resends = 0;
  function startDelivery(email) {
    var dom = (email.split("@")[1] || "").toLowerCase(), prov = null;
    PROVIDERS.forEach(function (p) { if (!prov && p.re.test(dom)) prov = p; });
    var om = $("open-mail");
    if (om) {
      om.hidden = !prov;
      if (prov) { om.href = prov.url; $("open-mail-label").textContent = "Ouvrir " + prov.name; }
    }
    runEta();
  }
  function runEta() {
    var total = 60, left = total, fillEl = $("eta-fill"), secEl = $("eta-sec"), txt = $("eta-text"), eta = $("eta");
    if (!eta) return;
    clearInterval(etaTimer);
    eta.classList.remove("done"); $("resend").hidden = true;
    txt.innerHTML = "Livraison en cours… <b id=\"eta-sec\">" + total + "</b> s"; secEl = $("eta-sec");
    fillEl.style.width = "0%";
    etaTimer = setInterval(function () {
      left--;
      fillEl.style.width = ((total - left) / total * 100) + "%";
      if (secEl) secEl.textContent = left;
      if (left <= 0) {
        clearInterval(etaTimer);
        eta.classList.add("done");
        txt.textContent = "Il devrait être arrivé. Pas dans ta boîte de réception ? Vérifie Spam et Promotions, juste en dessous.";
        if (resends < 2) $("resend").hidden = false;
      }
    }, 1000);
  }
  var rs = $("resend-btn");
  if (rs) rs.addEventListener("click", function () {
    if (!saved.email) return;
    rs.disabled = true; rs.textContent = "Renvoi…";
    send(basePayload(saved.email, saved.firstName, "landing-resend", cfg.leadMagnet || "le-porteur-avant-le-projet"))
      .then(function () { resends++; $("resend-msg").textContent = "C’est renvoyé. Pense à vérifier Spam et Promotions."; rs.disabled = false; rs.textContent = "Renvoyer le guide"; runEta(); })
      .catch(function (e) { rs.disabled = false; rs.textContent = "Renvoyer le guide"; $("resend-msg").textContent = errText(e, "Le renvoi a échoué. Réessaie dans un instant."); });
  });

  /* --- Tous les boutons « Recevoir le guide » : curseur direct dans le champ email.
         Le focus est donné pendant le clic (geste utilisateur) : le clavier s’ouvre sur mobile
         et le téléphone propose les adresses enregistrées (autocomplete="email"). --- */
  document.querySelectorAll('a[href="#inscription"]').forEach(function (a) {
    a.addEventListener("click", function (ev) {
      ev.preventDefault();
      var target = form.hidden ? $("success") : emailEl;
      if (!form.hidden) { try { emailEl.focus({ preventScroll: true }); } catch (e) { emailEl.focus(); } }
      var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
      if (history.replaceState) history.replaceState(null, "", "#inscription");
    });
  });
  if (location.hash === "#inscription" && !("ontouchstart" in window)) emailEl.focus();

  /* --- Mauvaise adresse : revenir au formulaire --- */
  var retry = $("retry-btn");
  if (retry) retry.addEventListener("click", function () {
    clearInterval(etaTimer); $("success").hidden = true; form.hidden = false; emailEl.focus(); emailEl.select();
  });

  /* --- Vente croisée : liste d’attente de l’ebook en un clic --- */
  var up = $("upsell-btn"), upMsg = $("upsell-msg");
  if (up) up.addEventListener("click", function () {
    if (!saved.email) return;
    up.disabled = true; up.textContent = "Ajout…";
    send(basePayload(saved.email, saved.firstName, "landing-upsell", "ebook-trop-gentil-waitlist"))
      .then(function () { up.hidden = true; upMsg.textContent = "C’est noté : un email de confirmation arrive (pense à vérifier tes spams)."; })
      .catch(function () { up.disabled = false; up.textContent = "Oui, ajoute‑moi à la liste"; upMsg.textContent = "Réessaie dans un instant."; });
  });
})();
