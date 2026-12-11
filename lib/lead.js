// Logique partagée entre la fonction Vercel (api/subscribe.js) et le serveur local (local/server.js).
// Aucune dépendance : Node 18+ (fetch natif).

import { promises as dns } from "node:dns";

// Syntaxe stricte : partie locale + domaine avec au moins un point et une extension alphabétique.
const EMAIL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/i;
const clip = (v, n) => String(v ?? "").trim().slice(0, n);

// Domaines jetables / de test les plus courants (refusés).
const BLOCKED_DOMAINS = new Set([
  "example.com", "example.org", "example.net", "test.com", "test.fr", "email.com", "domain.com", "localhost",
  "mailinator.com", "mailinator.net", "yopmail.com", "yopmail.fr", "yopmail.net", "10minutemail.com", "10minutemail.net",
  "guerrillamail.com", "guerrillamail.net", "guerrillamail.org", "guerrillamailblock.com", "sharklasers.com", "grr.la",
  "temp-mail.org", "tempmail.com", "tempmail.net", "tempmailo.com", "tempr.email", "temp-mail.io", "tmpmail.org", "tmail.ws",
  "throwawaymail.com", "trashmail.com", "trashmail.de", "trashmail.net", "getnada.com", "nada.email", "dispostable.com",
  "maildrop.cc", "mailnesia.com", "mailcatch.com", "fakeinbox.com", "mohmal.com", "emailondeck.com", "mintemail.com",
  "moakt.com", "burnermail.io", "spamgourmet.com", "jetable.org", "mytemp.email", "mailpoof.com", "discard.email",
  "inboxkitten.com", "harakirimail.com", "spambox.us", "33mail.com", "anonaddy.me", "mail.tm", "emailfake.com",
  "crazymailing.com", "linshiyouxiang.net", "byom.de", "trbvm.com", "fexpost.com", "fextemp.com", "spam4.me",
  "wegwerfmail.de", "einrot.com", "cuvox.de", "dayrep.com", "armyspy.com", "rhyta.com", "teleworm.us", "gustr.com"
]);

/** Vérifie qu’une adresse peut réellement recevoir des emails. Renvoie null si OK, sinon un message d’erreur. */
export async function checkEmailDeliverable(email) {
  if (!EMAIL_RE.test(email) || email.includes("..")) return "Cette adresse email n’est pas valide.";
  const domain = email.split("@")[1];
  if (BLOCKED_DOMAINS.has(domain)) return "Les adresses jetables ou de test ne sont pas acceptées. Utilise ton vrai email.";
  // Le domaine doit avoir un serveur mail (enregistrement MX), sinon personne ne peut recevoir le guide.
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
  try {
    const mx = await withTimeout(dns.resolveMx(domain), 2500);
    if (Array.isArray(mx) && mx.some((r) => r.exchange && r.exchange !== ".")) return null;
    return "Ce domaine ne reçoit pas d’emails. Vérifie ton adresse.";
  } catch (e) {
    if (e && (e.code === "ENOTFOUND" || e.code === "ENODATA" || e.code === "ESERVFAIL")) {
      return "Ce domaine n’existe pas ou ne reçoit pas d’emails. Vérifie ton adresse.";
    }
    return null; // DNS lent ou indisponible : on laisse passer plutôt que de bloquer un vrai lecteur
  }
}

// Limite simple par IP (mémoire de l’instance) : 6 envois / 10 min.
const hits = new Map();
export function rateLimited(ip, max = 6, windowMs = 10 * 60 * 1000) {
  if (!ip) return false;
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < windowMs);
  list.push(now); hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > max;
}

/** Nettoie et valide le payload reçu du formulaire. Renvoie { lead } ou { error, status } ou { spam }. */
export function normalizeLead(body) {
  if (!body || typeof body !== "object") return { error: "Corps de requête invalide", status: 400 };
  if (body.website) return { spam: true }; // pot de miel rempli = robot
  // Un humain met plus de 2,5 s à remplir le formulaire ; un robot l’envoie instantanément.
  if (typeof body.elapsedMs === "number" && body.elapsedMs >= 0 && body.elapsedMs < 2500) return { spam: true };
  const email = clip(body.email, 160).toLowerCase();
  if (!EMAIL_RE.test(email)) return { error: "Cette adresse email n’est pas valide.", status: 422 };
  if (body.consent !== true) return { error: "Consentement requis", status: 422 };
  const utm = body.utm && typeof body.utm === "object" ? body.utm : {};
  return {
    lead: {
      email,
      firstName: clip(body.firstName, 60),
      consent: true,
      source: clip(body.source || "landing", 80),
      leadMagnet: clip(body.leadMagnet, 80),
      submittedAt: new Date().toISOString(),
      clientSubmittedAt: clip(body.submittedAt, 40),
      page: clip(body.page, 300),
      referrer: clip(body.referrer, 300),
      utm: {
        source: clip(utm.source, 120), medium: clip(utm.medium, 120), campaign: clip(utm.campaign, 120),
        content: clip(utm.content, 120), term: clip(utm.term, 120)
      },
      language: clip(body.language, 20)
    }
  };
}

/** Relaie le lead vers le webhook n8n (si N8N_WEBHOOK_URL est défini). */
export async function forwardToN8n(lead, env = process.env) {
  const url = env.N8N_WEBHOOK_URL;
  if (!url) return { skipped: true };
  const headers = { "Content-Type": "application/json" };
  if (env.N8N_WEBHOOK_SECRET) headers["X-Laviedhom-Secret"] = env.N8N_WEBHOOK_SECRET;
  const r = await fetch(url, { method: "POST", headers, body: JSON.stringify(lead) });
  if (!r.ok) throw new Error(`n8n a répondu ${r.status}`);
  return { ok: true };
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** Envoie la notification email à Dany via l'API Resend (si RESEND_API_KEY est défini). */
export async function notifyByEmail(lead, env = process.env) {
  const key = env.RESEND_API_KEY;
  if (!key) return { skipped: true };
  const to = env.NOTIFY_EMAIL || "danieltshefu@gmail.com";
  const from = env.RESEND_FROM || "Laviedhom <onboarding@resend.dev>";
  const name = lead.firstName || "(sans prénom)";
  const utm = Object.entries(lead.utm).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(" · ") || "aucun";
  const html = `<div style="font-family:Arial,sans-serif;color:#0A1520">
    <h2 style="margin:0 0 12px">Nouveau lead · Le porteur avant le projet</h2>
    <p><b>Prénom :</b> ${esc(name)}<br><b>Email :</b> ${esc(lead.email)}<br><b>Date :</b> ${esc(lead.submittedAt)}<br>
    <b>Source :</b> ${esc(lead.source)}<br><b>UTM :</b> ${esc(utm)}<br><b>Référent :</b> ${esc(lead.referrer || "direct")}</p></div>`;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject: `Nouveau lead Laviedhom : ${name} <${lead.email}>`, html, reply_to: lead.email })
  });
  if (!r.ok) throw new Error(`Resend a répondu ${r.status}: ${await r.text()}`);
  return { ok: true };
}
