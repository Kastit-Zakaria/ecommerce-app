// fShippingCostCents : frais de livraison affichés pour un mode
// Reçoit : objOptions (modes et seuil lus dans l'API), strCode (HOME ou RELAY), intSubtotalCents (articles, en centimes)
// Renvoie : les frais en centimes (0 si les articles atteignent le seuil de livraison offerte)
// Pourquoi : afficher le total avant de commander ; seul le serveur fait foi, il recalcule les frais à la commande
export const fShippingCostCents = (objOptions, strCode, intSubtotalCents) => {
    if (objOptions === null) {
        return 0;
    }
    if (intSubtotalCents >= Math.round(objOptions.freeThreshold * 100)) {
        return 0;
    }
    const objMethod = objOptions.methods.find((objItem) => objItem.code === strCode);
    if (!objMethod) {
        return 0;
    }
    return Math.round(objMethod.price * 100);
};

// fFormatDate : met en forme une date reçue de l'API (AAAA-MM-JJ)
// Reçoit : strIsoDate (ex. « 2026-12-24 »)
// Renvoie : « jeudi 24 décembre » ; une chaîne vide si la date est absente
// Pourquoi : afficher la fourchette de livraison sans décalage de fuseau horaire
export const fFormatDate = (strIsoDate) => {
    if (!strIsoDate) {
        return '';
    }
    const tbParts = strIsoDate.split('-').map(Number);
    const dtDate = new Date(tbParts[0], tbParts[1] - 1, tbParts[2]);
    return new Intl.DateTimeFormat('fr-BE', { weekday: 'long', day: 'numeric', month: 'long' }).format(dtDate);
};

// fDeliveryStatusLabel : libellé d'un statut de livraison
// Reçoit : strStatus (PREPARATION, SHIPPED, DELIVERED ou vide)
// Renvoie : le libellé en français
// Pourquoi : afficher le statut sur la confirmation et dans « Mes commandes »
export const fDeliveryStatusLabel = (strStatus) => {
    if (strStatus === 'PREPARATION') {
        return 'En préparation';
    }
    if (strStatus === 'SHIPPED') {
        return 'Expédiée';
    }
    if (strStatus === 'DELIVERED') {
        return 'Livrée';
    }
    return 'Pas encore préparée';
};

// fPaymentStateLabel : libellé d'un état de paiement
// Reçoit : strState (PAID, AWAITING_TRANSFER, OPEN, FAILED ou REFUND_REQUIRED)
// Renvoie : le libellé en français
// Pourquoi : afficher le statut de paiement dans « Mes commandes »
export const fPaymentStateLabel = (strState) => {
    if (strState === 'PAID') {
        return 'Payée';
    }
    if (strState === 'AWAITING_TRANSFER') {
        return 'Virement en attente';
    }
    if (strState === 'REFUND_REQUIRED') {
        return 'À régulariser (remboursement)';
    }
    if (strState === 'FAILED') {
        return 'Paiement non abouti';
    }
    return 'Paiement en attente';
};
