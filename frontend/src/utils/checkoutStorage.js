// Clé de session : numéro de la commande en cours de paiement dans cet onglet
export const STR_PENDING_ORDER_KEY = 'sera-pending-order';

// Libellés des moyens de paiement enregistrés par le serveur
const OBJ_METHOD_LABELS = {
    CARD_CREDIT: 'Carte de crédit',
    CARD_DEBIT: 'Carte de débit',
    PAYPAL: 'PayPal',
    SEPA_TRANSFER: 'Virement bancaire',
    PAYSAFECARD: 'Paysafecard (paiement simulé)',
};

// fRememberPendingOrder : retient le numéro de la commande qui part au paiement
// Reçoit : intOrderId (numéro de la commande)
// Renvoie : rien
// Pourquoi : le panier n'est vidé qu'au retour de CE paiement, pas en rouvrant plus tard un ancien lien de confirmation
export const fRememberPendingOrder = (intOrderId) => {
    try {
        sessionStorage.setItem(STR_PENDING_ORDER_KEY, String(intOrderId));
    } catch {
        console.error('Impossible de mémoriser la commande en cours.');
    }
};

// fConsumePendingOrder : dit si cette commande est celle qui part d'être payée, puis l'oublie
// Reçoit : intOrderId (numéro de la commande affichée)
// Renvoie : true si le panier doit être vidé pour cette commande
// Pourquoi : vider le panier une seule fois, après un paiement réussi
export const fConsumePendingOrder = (intOrderId) => {
    try {
        const strStored = sessionStorage.getItem(STR_PENDING_ORDER_KEY);
        if (strStored === String(intOrderId)) {
            sessionStorage.removeItem(STR_PENDING_ORDER_KEY);
            return true;
        }
        return false;
    } catch {
        return false;
    }
};

// fMethodLabel : libellé d'un moyen de paiement
// Reçoit : strMethod (code enregistré par le serveur)
// Renvoie : le libellé en français, ou le code lui-même s'il est inconnu
// Pourquoi : afficher le moyen de paiement sur la confirmation
export const fMethodLabel = (strMethod) => {
    if (!strMethod) {
        return '';
    }
    if (OBJ_METHOD_LABELS[strMethod]) {
        return OBJ_METHOD_LABELS[strMethod];
    }
    return strMethod;
};
