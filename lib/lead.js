// Logique partagée entre la fonction Vercel (api/subscribe.js) et le serveur local (local/server.js).
// Aucune dépendance : Node 18+ (fetch natif).

import { promises as dns } from "node:dns";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import nodemailer from "nodemailer";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GUIDE_FILENAME = "Le-porteur-avant-le-projet.pdf";
const GUIDE_PATH = path.resolve(__dirname, "..", "private", GUIDE_FILENAME);
let cachedPdfBuffer = null;

// Syntaxe stricte : partie locale + domaine avec au moins un point et une extension alphabétique.
const EMAIL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/i;
const clip = (v, n) => String(v ?? "").trim().slice(0, n);
const cleanHeader = (v, n) => clip(String(v ?? "").replace(/[\r\n]+/g, " "), n);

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
      firstName: cleanHeader(body.firstName, 60),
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

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** Charge le PDF stocké dans /private/Le-porteur-avant-le-projet.pdf et le met en cache en mémoire. */
export async function loadGuidePdf() {
  if (!cachedPdfBuffer) {
    cachedPdfBuffer = await fs.readFile(GUIDE_PATH);
  }
  return {
    filename: GUIDE_FILENAME,
    buffer: cachedPdfBuffer,
    content: cachedPdfBuffer.toString("base64")
  };
}

function buildGuideEmail(lead) {
  const safeName = cleanHeader(lead.firstName, 60);
  const greeting = safeName ? `Salut ${esc(safeName)},` : "Salut,";
  const greetingText = safeName ? `Salut ${safeName},` : "Salut,";

  const html = `<!doctype html>
<html lang="fr">
<body style="margin:0;padding:24px;background:#FAF7F2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:#1E2A36;line-height:1.6;">
  <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E1EAEF;border-radius:20px;padding:32px 28px;">
    <p style="margin:0 0 18px;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#446E88;">Dany · Laviedhom</p>
    <h1 style="margin:0 0 16px;font-size:22px;line-height:1.25;color:#0A1520;">Ton guide « Le porteur avant le projet » est prêt.</h1>
    <p style="margin:0 0 14px;">${greeting}</p>
    <p style="margin:0 0 14px;">Comme promis, tu trouveras ton guide en pièce jointe de cet email (11 pages et 3 exercices pratiques).</p>
    <p style="margin:0 0 20px;">Prends 20 minutes au calme avec un stylo et commence par la partie 2 sur les 3 zones : c’est souvent là que le déclic se fait.</p>
    <div style="background:#F1EADF;border-radius:14px;padding:18px 20px;margin:22px 0;">
      <p style="margin:0 0 10px;font-weight:700;color:#0A1520;">Envie d’aller plus vite sur ton projet ?</p>
      <p style="margin:0 0 14px;font-size:14px;color:#55626F;">On peut faire le point ensemble pendant un appel découverte de 30 minutes offert (coaching individuel à 100 € de l’heure si on décide de bosser ensemble).</p>
      <a href="https://calendly.com/danieltshefu/30min" style="display:inline-block;background:#5A8BA8;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:11px 20px;border-radius:999px;">Réserver mes 30 min offertes</a>
    </div>
    <p style="margin:0;">À très vite,<br><strong style="color:#0A1520;">Dany Laviedhom</strong></p>
    <p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #E1EAEF;font-size:12px;color:#55626F;">Tu reçois cet email parce que tu as demandé le guide gratuit sur Laviedhom. Pour ne plus recevoir mes emails, réponds simplement « STOP ».</p>
  </div>
</body>
</html>`;

  const text = `${greetingText}

Comme promis, tu trouveras ton guide « Le porteur avant le projet » en pièce jointe (11 pages et 3 exercices pratiques).

Prends 20 minutes au calme avec un stylo et commence par la partie 2 sur les 3 zones : c’est souvent là que le déclic se fait.

Envie d’aller plus vite sur ton projet ?
Réserve ton appel découverte de 30 minutes offert ici : https://calendly.com/danieltshefu/30min

À très vite,
Dany Laviedhom

(Réponds « STOP » si tu ne souhaites plus recevoir mes emails.)`;

  return {
    subject: "Ton guide gratuit : Le porteur avant le projet",
    html,
    text
  };
}

function createGmailTransport(env = process.env) {
  const user = clip(env.GMAIL_USER, 160);
  const pass = String(env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
  if (!user || !pass) return null;
  return {
    user,
    transport: nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user, pass },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000
    })
  };
}

/** Envoie le guide PDF en pièce jointe via Gmail SMTP (mot de passe d’application Google). */
export async function sendGuideByGmail(lead, env = process.env) {
  const gmail = createGmailTransport(env);
  if (!gmail) return { skipped: true };

  const pdf = await loadGuidePdf();
  const content = buildGuideEmail(lead);
  const replyTo = clip(env.NOTIFY_EMAIL, 160) || gmail.user;

  await gmail.transport.sendMail({
    from: `"Dany Laviedhom" <${gmail.user}>`,
    to: lead.email,
    replyTo,
    subject: content.subject,
    text: content.text,
    html: content.html,
    attachments: [
      {
        filename: pdf.filename,
        content: pdf.buffer,
        contentType: "application/pdf"
      }
    ]
  });

  return { ok: true, provider: "gmail" };
}

/** Envoie le guide PDF en pièce jointe au visiteur via l’API Resend (optionnel si domaine configuré). */
export async function sendGuideByResend(lead, env = process.env) {
  const key = env.RESEND_API_KEY;
  if (!key) return { skipped: true };

  const pdf = await loadGuidePdf();
  const content = buildGuideEmail(lead);
  const from = env.RESEND_FROM || "Dany Laviedhom <onboarding@resend.dev>";
  const replyTo = clip(env.NOTIFY_EMAIL, 160) || "danieltshefu@gmail.com";

  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(12000),
    body: JSON.stringify({
      from,
      to: [lead.email],
      reply_to: replyTo,
      subject: content.subject,
      html: content.html,
      text: content.text,
      attachments: [{ filename: pdf.filename, content: pdf.content }]
    })
  });

  if (!r.ok) {
    const errBody = await r.text().catch(() => "");
    throw new Error(`Resend guide HTTP ${r.status}: ${errBody.slice(0, 240)}`);
  }
  return { ok: true, provider: "resend" };
}

/** Envoie le guide via Gmail (prioritaire) ou Resend selon les variables configurées. */
export async function sendGuideEmail(lead, env = process.env) {
  if (env.GMAIL_USER && env.GMAIL_APP_PASSWORD) {
    return sendGuideByGmail(lead, env);
  }
  if (env.RESEND_API_KEY) {
    return sendGuideByResend(lead, env);
  }
  return { skipped: true };
}

/** Envoie la notification email à Dany (via Gmail SMTP ou Resend). */
export async function notifyByEmail(lead, env = process.env) {
  const name = cleanHeader(lead.firstName, 60) || "(sans prénom)";
  const utm = Object.entries(lead.utm || {}).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(" · ") || "aucun";
  const subject = `Nouveau lead Laviedhom : ${name} <${lead.email}>`;
  const html = `<div style="font-family:Arial,sans-serif;color:#0A1520">
    <h2 style="margin:0 0 12px">Nouveau lead · Le porteur avant le projet</h2>
    <p><b>Prénom :</b> ${esc(name)}<br><b>Email :</b> ${esc(lead.email)}<br><b>Date :</b> ${esc(lead.submittedAt)}<br>
    <b>Source :</b> ${esc(lead.source)}<br><b>UTM :</b> ${esc(utm)}<br><b>Référent :</b> ${esc(lead.referrer || "direct")}</p></div>`;

  const gmail = createGmailTransport(env);
  if (gmail) {
    const to = clip(env.NOTIFY_EMAIL, 160) || gmail.user;
    await gmail.transport.sendMail({
      from: `"Laviedhom Leads" <${gmail.user}>`,
      to,
      replyTo: lead.email,
      subject,
      html
    });
    return { ok: true, provider: "gmail" };
  }

  const key = env.RESEND_API_KEY;
  if (!key) return { skipped: true };
  const to = clip(env.NOTIFY_EMAIL, 160) || "danieltshefu@gmail.com";
  const from = env.RESEND_FROM || "Dany Laviedhom <onboarding@resend.dev>";
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(10000),
    body: JSON.stringify({ from, to: [to], subject, html, reply_to: lead.email })
  });
  if (!r.ok) throw new Error(`Resend notify HTTP ${r.status}: ${(await r.text().catch(() => "")).slice(0, 240)}`);
  return { ok: true, provider: "resend" };
}
