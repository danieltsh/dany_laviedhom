// Fonction serverless Vercel : POST /api/subscribe
// 1) anti-robots (pot de miel, délai minimum, limite par IP)
// 2) vérifie que l’email est réel (syntaxe, domaines jetables, serveur mail MX)
// 3) relaie le lead vers n8n, qui envoie le guide PAR EMAIL et l’ajoute à la Google Sheet
// Le guide n’est plus téléchargeable depuis le site : seule une vraie boîte mail le reçoit.
import { normalizeLead, checkEmailDeliverable, rateLimited, forwardToN8n, notifyByEmail } from "../lib/lead.js";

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
    await forwardToN8n(lead); // n8n envoie l’email au lecteur : s’il échoue, on le dit pour qu’il réessaie
  } catch (e) {
    console.error("n8n", e.message);
    return res.status(502).json({ ok: false, error: "L’envoi a échoué. Réessaie dans un instant." });
  }
  notifyByEmail(lead).catch((e) => console.error("email", e.message));
  return res.status(200).json({ ok: true, delivery: "email" });
}
