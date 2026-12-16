package com.ecommerce.backend.payment;

import java.util.List;

// Passerelle de paiement : seul point de contact avec Stripe.
// Les tests la remplacent par une simulation : ils n'appellent jamais Stripe.
public interface PaymentGateway {

    // CheckoutLine : une ligne affichée sur la page de paiement hébergée (montants en centimes)
    record CheckoutLine(String strName, long lngUnitCents, long lngQuantity) {
    }

    // CheckoutSession : la page de paiement créée (identifiant de la session et adresse où envoyer le client)
    record CheckoutSession(String strId, String strUrl) {
    }

    // SessionStatus : ce que Stripe répond sur une session de paiement
    // blPaid : le paiement est encaissé ; blComplete : le client a terminé la saisie (un virement peut rester non encaissé) ;
    // blExpired : la session a expiré sans paiement ; strMethod : moyen de paiement détaillé (CARD_CREDIT, PAYPAL...)
    record SessionStatus(String strSessionId, boolean blPaid, boolean blComplete, boolean blExpired,
                         long lngAmountCents, String strCurrency, String strClientReference,
                         String strMethod, String strPaymentId) {
    }

    // fAssertReady : vérifie que le paiement Stripe peut démarrer
    // Reçoit : rien
    // Renvoie : rien ; erreur 503 si la clé secrète est absente ou n'est pas une clé de test
    // Pourquoi : refuser de commencer une commande que l'on ne pourrait pas payer
    void fAssertReady();

    // fCreateCheckoutSession : crée la page de paiement hébergée par Stripe
    // Reçoit : lngOrderId (numéro de commande), strEmail, tbLines (lignes en centimes), strSuccessUrl, strCancelUrl
    // Renvoie : la session créée
    // Pourquoi : envoyer le client payer chez Stripe, sans qu'aucune donnée bancaire ne passe par notre serveur
    CheckoutSession fCreateCheckoutSession(long lngOrderId, String strEmail, List<CheckoutLine> tbLines,
                                           String strSuccessUrl, String strCancelUrl);

    // fRetrieveSession : demande à Stripe l'état réel d'une session de paiement
    // Reçoit : strSessionId, l'identifiant de la session
    // Renvoie : l'état de la session
    // Pourquoi : ne jamais croire le navigateur : seul Stripe dit si le paiement a réussi
    SessionStatus fRetrieveSession(String strSessionId);
}
