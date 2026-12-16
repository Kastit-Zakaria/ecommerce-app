// fGoToExternal : envoie le navigateur vers une page extérieure au site (la page de paiement Stripe)
// Reçoit : strUrl (adresse complète)
// Renvoie : rien
// Pourquoi : isoler la navigation hors du site pour pouvoir la simuler dans les tests
export const fGoToExternal = (strUrl) => {
    window.location.assign(strUrl);
};
