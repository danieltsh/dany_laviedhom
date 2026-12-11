// Route POST /api/subscribe (Express & Vercel serverless)
// 1) anti-robots (pot de miel, délai minimum, limite par IP)
// 2) vérifie que l’email est réel (syntaxe, domaines jetables, serveur mail MX)
// 3) envoie directement le guide PDF (/private/Le-porteur-avant-le-projet.pdf) par email via Gmail SMTP (ou Resend)
// 4) notifie Dany par email à chaque nouveau lead
import { normalizeLead, checkEmailDeliverable, rateLimited, sendGuideEmail, notifyByEmail } from "../lib/lead.js";

export default async function handler(req, res) {
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Méthode non autorisée" });
  }

  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  if (rateLimited(ip)) return res.status(429).json({ ok: false, error: "Trop de tentatives. Réessaie dans quelques minutes." });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = null; } }

  const { lead, error, status, spam } = normalizeLead(body);
  if (spam) return res.status(200).json({ ok: true, delivery: "email" }); // on ne dit rien au robot
  if (error) return res.status(status).json({ ok: false, error });

  const bad = await checkEmailDeliverable(lead.email);
  if (bad) return res.status(422).json({ ok: false, error: bad });

  try {
    const result = await sendGuideEmail(lead);
    if (result && result.skipped) {
      console.error("mail: GMAIL_USER / GMAIL_APP_PASSWORD non configurés");
      return res.status(503).json({
        ok: false,
        error: "L’envoi du guide par email n’est pas encore activé (identifiants Gmail manquants sur le serveur)."
      });
    }
  } catch (e) {
    console.error("mail-guide", e.message);
    return res.status(502).json({ ok: false, error: "L’envoi a échoué. Réessaie dans un instant." });
  }

  notifyByEmail(lead).catch((e) => console.error("mail-notify", e.message));
  return res.status(200).json({ ok: true, delivery: "email" });
}
