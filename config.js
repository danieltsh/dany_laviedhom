/* Configuration du formulaire.
   webhookUrl : route serveur qui valide l’email et envoie le PDF par email via Gmail (ou Resend).
   Le PDF est stocké côté serveur dans /private/Le-porteur-avant-le-projet.pdf. */
window.LAVIEDHOM_CONFIG = {
  webhookUrl: "/api/subscribe",
  source: "landing-le-porteur-avant-le-projet",
  leadMagnet: "le-porteur-avant-le-projet"
};
