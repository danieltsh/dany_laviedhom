/* Configuration du formulaire.
   webhookUrl : où le formulaire envoie ses données (POST JSON).
   - "/api/subscribe"  -> la fonction incluse (Vercel ou serveur local) : relaie vers n8n + notifie par email.
   - "https://TON-N8N/webhook/laviedhom-lead" -> directement vers ton webhook n8n (sans passer par /api).
   pdfUrl : le guide proposé au téléchargement après inscription. */
window.LAVIEDHOM_CONFIG = {
  webhookUrl: "/api/subscribe",
  pdfUrl: "/assets/Le-porteur-avant-le-projet.pdf",
  source: "landing-le-porteur-avant-le-projet",
  leadMagnet: "le-porteur-avant-le-projet"
};
