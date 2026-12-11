(function () {
  "use strict";

  var yearEl = document.getElementById("year");
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  /* Dynamic canonical URL & og:url for SEO */
  var currentUrl = window.location.origin + window.location.pathname;
  var canonical = document.querySelector('link[rel="canonical"]');
  if (canonical) {
    canonical.setAttribute("href", currentUrl);
  }
  var ogUrl = document.querySelector('meta[property="og:url"]');
  if (ogUrl) {
    ogUrl.setAttribute("content", currentUrl);
  }

  /* Reading progress bar */
  var progressBar = document.getElementById("progress-bar");
  function updateProgress() {
    if (!progressBar) return;
    var doc = document.documentElement;
    var max = doc.scrollHeight - doc.clientHeight;
    progressBar.style.width = (max > 0 ? (doc.scrollTop / max) * 100 : 0) + "%";
  }
  window.addEventListener("scroll", updateProgress, { passive: true });
  updateProgress();

  /* Mobile navigation drawer */
  var toggle = document.getElementById("menu-toggle");
  var drawer = document.getElementById("mobile-drawer");
  if (toggle && drawer) {
    toggle.addEventListener("click", function () {
      var isOpen = drawer.classList.toggle("open");
      toggle.setAttribute("aria-expanded", isOpen ? "true" : "false");
    });

    drawer.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () {
        drawer.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  /* Active section highlight in top navigation */
  var navLinks = Array.prototype.slice.call(
    document.querySelectorAll('.topnav a[href^="#"]')
  );
  if (navLinks.length && "IntersectionObserver" in window) {
    var sectionMap = {};
    navLinks.forEach(function (link) {
      var id = link.getAttribute("href").slice(1);
      var target = document.getElementById(id);
      if (target) sectionMap[id] = { link: link, target: target };
    });

    var navObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting && sectionMap[entry.target.id]) {
            navLinks.forEach(function (l) {
              l.classList.remove("active");
            });
            sectionMap[entry.target.id].link.classList.add("active");
          }
        });
      },
      { rootMargin: "-35% 0px -55% 0px", threshold: 0 }
    );

    Object.keys(sectionMap).forEach(function (id) {
      navObserver.observe(sectionMap[id].target);
    });
  }

  /* Hide Calendly loader once iframe mounts */
  var calendlyWidget = document.querySelector(".calendly-inline-widget");
  var calendlyLoader = document.getElementById("calendly-loader");
  if (calendlyWidget && calendlyLoader) {
    var hideLoader = function () {
      calendlyLoader.classList.add("is-hidden");
    };
    if (calendlyWidget.querySelector("iframe")) {
      hideLoader();
    } else if ("MutationObserver" in window) {
      var mo = new MutationObserver(function () {
        if (calendlyWidget.querySelector("iframe")) {
          hideLoader();
          mo.disconnect();
        }
      });
      mo.observe(calendlyWidget, { childList: true, subtree: true });
      setTimeout(hideLoader, 5000);
    } else {
      setTimeout(hideLoader, 2500);
    }
  }

  /* UTM helper for inline guide email capture */
  function getUtm() {
    var params = new URLSearchParams(window.location.search);
    var out = {};
    ["source", "medium", "campaign", "content", "term"].forEach(function (k) {
      var v = params.get("utm_" + k);
      if (v) out[k] = v.slice(0, 120);
    });
    return out;
  }

  /* Inline free guide email capture form -> POST /api/subscribe */
  var guideForm = document.getElementById("guide-form");
  if (guideForm) {
    var emailInput = document.getElementById("guide-email");
    var consentInput = document.getElementById("guide-consent");
    var submitBtn = document.getElementById("guide-btn");
    var msgEl = document.getElementById("guide-msg");
    var successBox = document.getElementById("guide-success");
    var websiteInput = document.getElementById("guide-website");
    var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    var defaultLabel = submitBtn.textContent;

    guideForm.addEventListener("submit", function (ev) {
      ev.preventDefault();
      msgEl.textContent = "";
      emailInput.classList.remove("invalid");

      var email = emailInput.value.trim().toLowerCase();
      if (!EMAIL_RE.test(email)) {
        emailInput.classList.add("invalid");
        emailInput.focus();
        msgEl.textContent = "Vérifie ton adresse email.";
        return;
      }
      if (!consentInput.checked) {
        msgEl.textContent = "Coche la case pour recevoir le guide par email.";
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = "Envoi…";

      fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email,
          firstName: "",
          consent: true,
          source: "landing-le-porteur-avant-le-projet",
          leadMagnet: "le-porteur-avant-le-projet",
          submittedAt: new Date().toISOString(),
          page: window.location.origin + window.location.pathname,
          referrer: document.referrer || "",
          utm: getUtm(),
          language: navigator.language || "",
          website: websiteInput ? websiteInput.value : "",
          elapsedMs: window.LVH ? window.LVH.elapsed(emailInput) : undefined
        })
      })
        .then(function (r) {
          return r
            .json()
            .catch(function () {
              return {};
            })
            .then(function (data) {
              if (!r.ok) {
                var err = new Error("HTTP " + r.status);
                err.userMessage = data && data.error;
                throw err;
              }
              return data;
            });
        })
        .then(function () {
          guideForm.hidden = true;
          if (successBox) successBox.hidden = false;
        })
        .catch(function (err) {
          submitBtn.disabled = false;
          submitBtn.textContent = defaultLabel;
          if (err && err.userMessage) {
            emailInput.classList.add("invalid");
          }
          msgEl.textContent =
            (err && err.userMessage) || "L’envoi a échoué. Réessaie dans un instant.";
        });
    });
  }

  /* Focus email field smoothly when clicking #guide-gratuit links */
  document.querySelectorAll('a[href="#guide-gratuit"]').forEach(function (link) {
    link.addEventListener("click", function () {
      var input = document.getElementById("guide-email");
      if (input && !guideForm.hidden) {
        setTimeout(function () {
          try {
            input.focus({ preventScroll: true });
          } catch (e) {
            input.focus();
          }
        }, 450);
      }
    });
  });

  /* Subtle below-the-fold scroll reveals */
  var prefersReduced =
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (!prefersReduced && "IntersectionObserver" in window) {
    var reveals = document.querySelectorAll(".reveal");
    var vh = window.innerHeight || 800;

    reveals.forEach(function (el) {
      var rect = el.getBoundingClientRect();
      if (rect.top < vh * 0.92) {
        el.classList.add("is-visible");
      }
    });

    document.documentElement.classList.add("js-anim");

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: "0px 0px -32px 0px" }
    );

    reveals.forEach(function (el) {
      if (!el.classList.contains("is-visible")) {
        observer.observe(el);
      }
    });
  }
})();
