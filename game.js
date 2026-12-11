/* Mini‑jeu « Garde ton énergie »
   - 14 situations tirées du guide « Le porteur avant le projet », 8 au hasard par partie
   - côtés des réponses mélangés à chaque partie
   - 10 s par situation : ne pas trancher coûte 10 %
   - combo : 3 bons choix d’affilée = +5 % ; 0 % = panne sèche
   - bilan : score, profil, statistiques, fuites d’énergie reliées au guide, record, défi à partager */
(function () {
  "use strict";
  var root = document.getElementById("game");
  if (!root) return;
  var $ = function (id) { return document.getElementById(id); };

  var Z = { toi: "Zone 1 · Toi", vie: "Zone 2 · Ta vie", autres: "Zone 3 · Les autres" };
  var POOL = [
    { z: "toi", t: "Un ami te demande encore de l’aider à déménager ce week‑end. Tu avais prévu de te reposer.",
      good: { l: "Pas cette fois", v: 15 }, bad: { l: "Oui, bien sûr", v: -20 },
      lesson: "Ta zone 1 passe d’abord : on ne sert pas à boire avec une carafe vide.", part: "Partie 2 · Les 3 zones" },
    { z: "vie", t: "Ton collègue te refile sa tâche « urgente ». Pour la troisième fois ce mois‑ci.",
      good: { l: "J’ai déjà ma charge", v: 15 }, bad: { l: "Je la prends, encore", v: -15 },
      lesson: "Sans limite, tes efforts deviennent un dû.", part: "Partie 3 · L’oubli de soi" },
    { z: "toi", t: "Tu as bloqué une heure pour ton sport. Quelqu’un veut t’appeler pile à ce moment‑là.",
      good: { l: "Je garde mon créneau", v: 15 }, bad: { l: "Je décale mon sport", v: -10 },
      lesson: "Un rituel qui n’est pas planifié n’existe pas.", part: "Partie 7 · Exercices" },
    { z: "autres", t: "Une personne qui t’a déjà trahi revient, tout sourire, comme si de rien n’était.",
      good: { l: "Une chance, pas deux", v: 15 }, bad: { l: "Je lui rouvre la porte", v: -20 },
      lesson: "Pardonne pour t’alléger, mais garde la leçon.", part: "Partie 4 · Limites invisibles" },
    { z: "vie", t: "Une idée de projet te fait vibrer depuis des semaines.",
      good: { l: "Je teste une petite action", v: 15 }, bad: { l: "J’attends d’être prêt", v: -10 },
      lesson: "Tu apprends en faisant. Tomber fait partie du chemin.", part: "Partie 5 · Ton profil" },
    { z: "autres", t: "Ce soir : une sortie avec des gens qui te tirent vers le bas, ou un moment calme pour toi.",
      good: { l: "Je recharge", v: 15 }, bad: { l: "J’y vais quand même", v: -15 },
      lesson: "Ton environnement nourrit ou vide ton énergie.", part: "Partie 6 · Environnement" },
    { z: "autres", t: "Un proche vide son sac depuis deux heures. Tu es épuisé.",
      good: { l: "On reprend demain", v: 10 }, bad: { l: "J’écoute jusqu’au bout", v: -15 },
      lesson: "Sauve‑toi en premier, sinon vous coulez à deux.", part: "Partie 3 · L’oubli de soi" },
    { z: "autres", t: "Ton frère te demande de relire son CV. Tu es reposé et ça te fait plaisir.",
      good: { l: "Avec plaisir", v: 10 }, bad: { l: "Je refuse, par principe", v: -5 },
      lesson: "Donner depuis un trop‑plein te nourrit. Égoïsme positif n’est pas égocentrisme.", part: "Partie 3 · Égoïsme positif", trap: true },
    { z: "toi", t: "Il est une heure du matin. Tu scrolles encore, et demain tu te lèves tôt.",
      good: { l: "Je pose le téléphone", v: 10 }, bad: { l: "Encore dix minutes", v: -10 },
      lesson: "Ta recharge commence la veille.", part: "Partie 7 · Rituels" },
    { z: "vie", t: "Ta situation professionnelle te vide depuis des mois. Tu te dis que « ça va passer ».",
      good: { l: "J’en parle à deux proches", v: 15 }, bad: { l: "Je serre les dents", v: -15 },
      lesson: "Pose‑toi la question : est‑ce encore tenable ? Puis tranche.", part: "Partie 7 · Exercice 3" },
    { z: "toi", t: "Une vieille voix te souffle : « Ne vise pas trop haut, ce n’est pas pour toi. »",
      good: { l: "Je vise quand même", v: 15 }, bad: { l: "Je l’écoute", v: -10 },
      lesson: "Tes blessures ont posé des filtres. Tu vois plus loin que tu ne t’autorises.", part: "Partie 4 · Filtres" },
    { z: "autres", t: "On t’invite dans un groupe de personnes qui avancent. Tu n’y connais personne.",
      good: { l: "J’y vais", v: 15 }, bad: { l: "Je reste dans ma zone", v: -10 },
      lesson: "Entoure‑toi de gens dans l’action : leur élan devient le tien.", part: "Partie 6 · Environnement" },
    { z: "vie", t: "Ton entourage se moque de ton nouveau projet.",
      good: { l: "Je continue", v: 15 }, bad: { l: "J’abandonne", v: -15 },
      lesson: "Au début, c’est toujours ridicule. Ensuite, ça devient évident.", part: "Partie 1 · La règle d’or" },
    { z: "autres", t: "Une collègue débordée te demande dix minutes d’aide. Ta journée est finie et tu es en forme.",
      good: { l: "Je l’aide", v: 10 }, bad: { l: "Non, jamais", v: -5 },
      lesson: "Poser des limites, ce n’est pas fermer ton cœur.", part: "Partie 3 · Égoïsme positif", trap: true }
  ];
  var ROUNDS = 8, START = 60, TIME = 10, TIMEOUT_COST = -10, STREAK_BONUS = 5;

  var deck = [], i = 0, energy = START, streak = 0, bestStreak = 0, locked = false, goods = 0, leaks = [], lastResult = "";
  var timerStart = 0, timerLeft = TIME * 1000, timerId = null;

  var fill = $("bat-fill"), val = $("bat-val"), steps = $("steps"), comboEl = $("streak"), comboVal = $("combo-val"), bestEl = $("best");
  var sStart = $("g-start"), sPlay = $("g-play-screen"), sRes = $("g-result");
  var card = $("g-card"), txt = $("g-text"), zone = $("g-zone"), A = $("g-a"), B = $("g-b");
  var tbar = $("t-bar"), stampA = $("stamp-a"), stampB = $("stamp-b"), toast = $("g-toast");
  $("g-total").textContent = ROUNDS;

  function getBest() { try { return parseInt(localStorage.getItem("lvh_game_best") || "0", 10) || 0; } catch (e) { return 0; } }
  function setBest(v) { try { localStorage.setItem("lvh_game_best", String(v)); } catch (e) {} }
  function showBest() { var b = getBest(); bestEl.innerHTML = b ? "<span>Record</span><b>" + b + " %</b>" : ""; }
  function shuffle(a) { for (var k = a.length - 1; k > 0; k--) { var j = Math.floor(Math.random() * (k + 1)); var t = a[k]; a[k] = a[j]; a[j] = t; } return a; }
  function buzz(p) { if (navigator.vibrate) try { navigator.vibrate(p); } catch (e) {} }
  function show(el) { [sStart, sPlay, sRes].forEach(function (s) { s.hidden = s !== el; }); }

  function setEnergy(v, delta) {
    energy = Math.max(0, Math.min(100, v));
    fill.style.width = energy + "%";
    root.dataset.level = energy < 30 ? "low" : energy < 70 ? "mid" : "high";
    val.textContent = energy;
    if (delta) {
      root.classList.remove("hit", "boost"); void root.offsetWidth;
      root.classList.add(delta > 0 ? "boost" : "hit");
    }
  }
  function renderCombo() {
    comboVal.textContent = "x" + streak;
    comboEl.classList.toggle("on", streak >= 2);
    comboEl.classList.remove("pop"); void comboEl.offsetWidth;
    if (streak >= 2) comboEl.classList.add("pop");
  }
  function renderSteps() {
    steps.innerHTML = deck.map(function (_, k) { return "<i class='" + (k < i ? "done" : k === i ? "now" : "") + "'></i>"; }).join("");
  }
  function showToast(delta, text, kind) {
    $("toast-delta").textContent = (delta > 0 ? "+" : "") + delta + " %";
    $("toast-text").textContent = text;
    toast.className = "gm-toast show " + kind;
  }
  function hideToast() { toast.className = "gm-toast"; }

  /* minuteur (en pause si l’onglet est caché) */
  function stopTimer() { if (timerId) clearInterval(timerId); timerId = null; }
  function startTimer() {
    stopTimer(); timerLeft = TIME * 1000; timerStart = Date.now();
    tbar.style.width = "100%"; card.classList.remove("urgent");
    timerId = setInterval(function () {
      var now = Date.now();
      if (document.hidden) { timerStart = now - (TIME * 1000 - timerLeft); return; }
      timerLeft = Math.max(0, TIME * 1000 - (now - timerStart));
      tbar.style.width = (timerLeft / (TIME * 1000) * 100) + "%";
      card.classList.toggle("urgent", timerLeft < 3500);
      if (timerLeft <= 0) { stopTimer(); timeout(); }
    }, 100);
  }

  function render() {
    var c = deck[i];
    zone.textContent = Z[c.z]; zone.className = "gm-zone z-" + c.z;
    $("g-count").textContent = i + 1;
    txt.textContent = c.t;
    A.querySelector("span").textContent = c.left.l; B.querySelector("span").textContent = c.right.l;
    stampA.textContent = c.left.l; stampB.textContent = c.right.l;
    card.style.transform = ""; card.className = "gm-card in";
    A.disabled = B.disabled = false; A.className = B.className = "gm-choice";
    hideToast(); renderSteps(); locked = false;
    startTimer();
  }
  function next() {
    i++;
    if (energy <= 0) return finish(true);
    if (i < deck.length) render(); else finish(false);
  }

  function choose(side) {
    if (locked) return; locked = true; stopTimer();
    A.disabled = B.disabled = true;
    var c = deck[i], pick = side === "a" ? c.left : c.right, good = pick === c.good;
    var delta = pick.v, bonus = false;
    if (good) {
      goods++; streak++; bestStreak = Math.max(bestStreak, streak);
      if (streak % 3 === 0) { delta += STREAK_BONUS; bonus = true; }
      buzz(15);
    } else { streak = 0; leaks.push(c); buzz([20, 40, 20]); }
    (side === "a" ? A : B).classList.add(good ? "right" : "wrong");
    setEnergy(energy + delta, delta); renderCombo();
    showToast(delta, (bonus ? "Combo x" + streak + ". " : "") + (c.trap && good ? "Bien vu. " : "") + c.lesson, good ? "good" : "bad");
    card.style.transform = "";
    card.className = "gm-card out-" + (side === "a" ? "left" : "right");
    setTimeout(next, 1900);
  }

  function timeout() {
    if (locked) return; locked = true;
    A.disabled = B.disabled = true;
    var c = deck[i];
    streak = 0; leaks.push(c); renderCombo(); buzz([40, 30, 40]);
    setEnergy(energy + TIMEOUT_COST, TIMEOUT_COST);
    showToast(TIMEOUT_COST, "Temps écoulé. Ne pas choisir, c’est déjà choisir.", "bad");
    card.className = "gm-card out-down";
    setTimeout(next, 1900);
  }

  function burst() {
    var box = $("confetti"); box.innerHTML = "";
    for (var k = 0; k < 26; k++) {
      var s = document.createElement("i");
      s.style.left = (10 + Math.random() * 80) + "%";
      s.style.setProperty("--dx", (Math.random() * 160 - 80) + "px");
      s.style.animationDelay = (Math.random() * 0.3) + "s";
      s.className = ["c1", "c2", "c3"][k % 3];
      box.appendChild(s);
    }
  }

  function finish(empty) {
    stopTimer(); hideToast(); renderSteps();
    var played = Math.min(i, deck.length);
    var r = empty
      ? { l: "Panne sèche", t: "Batterie vide après " + played + " situations.", x: "Tu as tout donné, il ne te reste rien. J’ai connu ça. Le guide commence par toi : ta zone 1, avant tout le reste." }
      : energy >= 70
      ? { l: "Porteur solide", t: "Tu sais te choisir.", x: "Tu protèges déjà ton énergie. Le guide t’aide à consolider tes fondations pour construire dessus sans t’épuiser." }
      : energy >= 30
      ? { l: "Porteur fragile", t: "Ça tient, de justesse.", x: "Tu alternes entre te choisir et t’oublier. Le guide te montre où ton énergie fuit, avec trois exercices pour la récupérer." }
      : { l: "Citron pressé", t: "Tu donnes tout aux autres.", x: "On t’a appris à passer après tout le monde. Le guide t’apprend à penser à toi en premier, sans devenir égoïste." };
    $("r-label").textContent = r.l; $("r-label").className = "gm-badge b-" + (empty ? "empty" : root.dataset.level);
    $("r-title").textContent = r.t; $("r-text").textContent = r.x;

    // anneau de score animé
    var ring = $("r-ring"), C = 2 * Math.PI * 52, scoreEl = $("r-score");
    ring.style.strokeDasharray = C; ring.style.strokeDashoffset = C;
    requestAnimationFrame(function () { ring.style.strokeDashoffset = C * (1 - energy / 100); });
    var n = 0, step = Math.max(1, Math.round(energy / 25));
    scoreEl.textContent = "0";
    var cnt = setInterval(function () { n = Math.min(energy, n + step); scoreEl.textContent = n; if (n >= energy) clearInterval(cnt); }, 30);

    var best = getBest(), record = !empty && energy > best;
    if (record) setBest(energy);
    $("r-stats").innerHTML =
      "<div><b>" + goods + "/" + played + "</b><span>Bons choix</span></div>" +
      "<div><b>x" + bestStreak + "</b><span>Meilleur combo</span></div>" +
      "<div><b>" + (record ? energy : (best || "–")) + (record || best ? " %" : "") + "</b><span>" + (record ? "Nouveau record" : "Record") + "</span></div>";

    var uniq = [], seen = {};
    leaks.forEach(function (c) { if (!seen[c.part]) { seen[c.part] = 1; uniq.push(c); } });
    $("r-leaks").hidden = !uniq.length;
    $("r-leaks-list").innerHTML = uniq.slice(0, 3).map(function (c) {
      return "<li><span>" + c.lesson + "</span><em>" + c.part + "</em></li>";
    }).join("");
    $("r-cta").textContent = uniq.length ? "Combler mes fuites avec le guide" : "Consolider mes fondations avec le guide";

    show(sRes); showBest(); comboEl.classList.remove("on");
    if (!empty && energy >= 70) burst(); else $("confetti").innerHTML = "";
    try { sessionStorage.setItem("lvh_game", JSON.stringify({ score: energy, profile: r.l })); } catch (e) {}
    lastResult = r.l + ", " + energy + " %";
    if (window.gtag) window.gtag("event", "game_complete", { score: energy, profile: r.l });
  }

  function start() {
    deck = shuffle(POOL.slice()).slice(0, ROUNDS).map(function (c) {
      var flip = Math.random() < 0.5;
      return { z: c.z, t: c.t, lesson: c.lesson, part: c.part, trap: c.trap, good: c.good, bad: c.bad, left: flip ? c.good : c.bad, right: flip ? c.bad : c.good };
    });
    i = 0; streak = 0; bestStreak = 0; goods = 0; leaks = [];
    setEnergy(START); renderCombo(); $("r-share-msg").textContent = "";
    root.classList.add("playing");
    show(sPlay); render(); card.focus({ preventScroll: true });
  }

  $("g-play").addEventListener("click", start);
  $("g-replay").addEventListener("click", start);
  A.addEventListener("click", function () { choose("a"); });
  B.addEventListener("click", function () { choose("b"); });
  root.addEventListener("keydown", function (e) {
    if (sPlay.hidden) return;
    if (e.key === "ArrowLeft") choose("a");
    if (e.key === "ArrowRight") choose("b");
  });

  $("g-share").addEventListener("click", function () {
    var url = location.origin + "/guide?utm_source=game_share#jeu";
    var text = "Mon score au jeu « Garde ton énergie » de Laviedhom : " + lastResult + ". Tu fais mieux ?";
    var msg = $("r-share-msg");
    if (navigator.share) { navigator.share({ title: "Garde ton énergie", text: text, url: url }).catch(function () {}); return; }
    var full = text + " " + url;
    (navigator.clipboard ? navigator.clipboard.writeText(full) : Promise.reject())
      .then(function () { msg.textContent = "Lien copié. Envoie‑le à un ami."; })
      .catch(function () { msg.textContent = full; });
  });

  /* glisser la carte au doigt */
  var x0 = null, dx = 0;
  card.addEventListener("pointerdown", function (e) { if (locked) return; x0 = e.clientX; dx = 0; card.setPointerCapture(e.pointerId); card.classList.add("drag"); });
  card.addEventListener("pointermove", function (e) {
    if (x0 === null) return;
    dx = e.clientX - x0;
    card.style.transform = "translateX(" + dx + "px) rotate(" + dx / 20 + "deg)";
    var k = Math.min(1, Math.abs(dx) / 90);
    stampA.style.opacity = dx < 0 ? k : 0; stampB.style.opacity = dx > 0 ? k : 0;
    A.classList.toggle("lean", dx < -30); B.classList.toggle("lean", dx > 30);
  });
  function end() {
    if (x0 === null) return;
    card.classList.remove("drag"); A.classList.remove("lean"); B.classList.remove("lean");
    stampA.style.opacity = stampB.style.opacity = 0;
    if (dx < -80) choose("a"); else if (dx > 80) choose("b"); else card.style.transform = "";
    x0 = null;
  }
  card.addEventListener("pointerup", end);
  card.addEventListener("pointercancel", end);

  setEnergy(START); renderCombo(); showBest();
})();
