package com.ecommerce.backend.payment;

import com.stripe.exception.StripeException;
import com.stripe.model.Charge;
import com.stripe.model.Customer;
import com.stripe.model.PaymentIntent;
import com.stripe.model.checkout.Session;
import com.stripe.net.RequestOptions;
import com.stripe.param.CustomerCreateParams;
import com.stripe.param.CustomerListParams;
import com.stripe.param.checkout.SessionCreateParams;
import com.stripe.param.checkout.SessionRetrieveParams;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

// Implémentation Stripe (mode test uniquement) : la clé secrète vient de la variable d'environnement STRIPE_SECRET_KEY
@Component
public class StripePaymentGateway implements PaymentGateway {

    private static final Logger OBJ_LOGGER = LoggerFactory.getLogger(StripePaymentGateway.class);

    // Message montré au client quand le paiement ne peut pas démarrer (le détail technique va dans le journal)
    public static final String STR_UNAVAILABLE =
            "Le paiement en ligne est momentanément indisponible. Veuillez réessayer plus tard.";

    // Pays des coordonnées bancaires affichées pour le virement européen (eu_bank_transfer).
    // Stripe n'accepte que DE, FR, IE ou NL (BE est refusé) : on utilise FR. Un client belge peut payer par virement SEPA
    // vers cet IBAN français. À revoir si Stripe étend la liste.
    public static final String STR_EU_BANK_TRANSFER_COUNTRY = "FR";

    private final String strSecretKey;

    // StripePaymentGateway : constructeur (nom imposé par Java)
    // Reçoit : strSecretKey, la valeur de la variable d'environnement STRIPE_SECRET_KEY (vide si absente)
    // Renvoie : rien
    // Pourquoi : la clé n'est jamais écrite dans le code ni dans application.properties
    public StripePaymentGateway(@Value("${STRIPE_SECRET_KEY:}") String strSecretKey) {
        this.strSecretKey = strSecretKey;
    }

    @Override
    public void fAssertReady() {
        if (strSecretKey == null || strSecretKey.isBlank()) {
            OBJ_LOGGER.error("Paiement impossible : la variable d'environnement STRIPE_SECRET_KEY est absente.");
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, STR_UNAVAILABLE);
        }
        // Mode test uniquement : une clé de production est refusée
        if (!strSecretKey.startsWith("sk_test_") && !strSecretKey.startsWith("rk_test_")) {
            OBJ_LOGGER.error("Paiement impossible : STRIPE_SECRET_KEY n'est pas une clé de test (sk_test_...).");
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, STR_UNAVAILABLE);
        }
    }

    @Override
    public CheckoutSession fCreateCheckoutSession(long lngOrderId, String strEmail, List<CheckoutLine> tbLines,
                                                  String strSuccessUrl, String strCancelUrl) {
        fAssertReady();
        RequestOptions objCustomerOptions = RequestOptions.builder().setApiKey(strSecretKey).build();
        String strCustomerId;
        try {
            strCustomerId = fFindOrCreateCustomer(strEmail, objCustomerOptions);
        } catch (StripeException objException) {
            OBJ_LOGGER.error("Création du client Stripe refusée : {}", objException.getMessage());
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, STR_UNAVAILABLE);
        }

        SessionCreateParams.Builder objBuilder = SessionCreateParams.builder()
                .setMode(SessionCreateParams.Mode.PAYMENT)
                // Moyens de l'US10 uniquement : carte (crédit et débit), PayPal et virement bancaire. Aucun autre moyen ne peut
                // apparaître. Stripe retire de cette liste les moyens non activés dans le tableau de bord : PayPal et le virement
                // doivent y être activés pour être proposés.
                .addAllowedPaymentMethodType(SessionCreateParams.AllowedPaymentMethodType.CARD)
                .addAllowedPaymentMethodType(SessionCreateParams.AllowedPaymentMethodType.PAYPAL)
                .addAllowedPaymentMethodType(SessionCreateParams.AllowedPaymentMethodType.CUSTOMER_BALANCE)
                .setPaymentMethodOptions(SessionCreateParams.PaymentMethodOptions.builder()
                        .setCustomerBalance(SessionCreateParams.PaymentMethodOptions.CustomerBalance.builder()
                                .setFundingType(SessionCreateParams.PaymentMethodOptions.CustomerBalance.FundingType.BANK_TRANSFER)
                                .setBankTransfer(SessionCreateParams.PaymentMethodOptions.CustomerBalance.BankTransfer.builder()
                                        .setType(SessionCreateParams.PaymentMethodOptions.CustomerBalance.BankTransfer.Type.EU_BANK_TRANSFER)
                                        .setEuBankTransfer(SessionCreateParams.PaymentMethodOptions.CustomerBalance.BankTransfer.EuBankTransfer.builder()
                                                .setCountry(STR_EU_BANK_TRANSFER_COUNTRY)
                                                .build())
                                        .build())
                                .build())
                        .build())
                .setLocale(SessionCreateParams.Locale.FR)
                // Un client Stripe est nécessaire pour proposer le virement bancaire, y compris aux invités
                .setCustomer(strCustomerId)
                .setClientReferenceId(String.valueOf(lngOrderId))
                .setSuccessUrl(strSuccessUrl)
                .setCancelUrl(strCancelUrl);

        for (CheckoutLine objLine : tbLines) {
            objBuilder.addLineItem(SessionCreateParams.LineItem.builder()
                    .setQuantity(objLine.lngQuantity())
                    .setPriceData(SessionCreateParams.LineItem.PriceData.builder()
                            .setCurrency("eur")
                            .setUnitAmount(objLine.lngUnitCents())
                            .setProductData(SessionCreateParams.LineItem.PriceData.ProductData.builder()
                                    .setName(objLine.strName())
                                    .build())
                            .build())
                    .build());
        }

        // La clé d'idempotence évite deux sessions si la même demande part deux fois
        RequestOptions objOptions = RequestOptions.builder()
                .setApiKey(strSecretKey)
                .setIdempotencyKey("sera-order-" + lngOrderId)
                .build();
        try {
            Session objSession = Session.create(objBuilder.build(), objOptions);
            return new CheckoutSession(objSession.getId(), objSession.getUrl());
        } catch (StripeException objException) {
            OBJ_LOGGER.error("Création de la session Stripe refusée : {}", objException.getMessage());
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, STR_UNAVAILABLE);
        }
    }

    // fFindOrCreateCustomer : retrouve ou crée le client Stripe correspondant à un e-mail
    // Reçoit : strEmail (e-mail saisi à la commande), objOptions (clé de test)
    // Renvoie : l'identifiant du client Stripe
    // Pourquoi : le virement bancaire de Stripe exige un client ; on réutilise celui de l'e-mail s'il existe déjà
    //            pour ne pas multiplier les clients. Aucune donnée bancaire n'est concernée, seulement l'e-mail.
    private String fFindOrCreateCustomer(String strEmail, RequestOptions objOptions) throws StripeException {
        CustomerListParams objListParams = CustomerListParams.builder().setEmail(strEmail).setLimit(1L).build();
        List<Customer> tbExisting = Customer.list(objListParams, objOptions).getData();
        if (tbExisting != null && !tbExisting.isEmpty()) {
            return tbExisting.get(0).getId();
        }
        CustomerCreateParams objCreateParams = CustomerCreateParams.builder().setEmail(strEmail).build();
        return Customer.create(objCreateParams, objOptions).getId();
    }

    @Override
    public SessionStatus fRetrieveSession(String strSessionId) {
        fAssertReady();
        RequestOptions objOptions = RequestOptions.builder().setApiKey(strSecretKey).build();
        SessionRetrieveParams objParams = SessionRetrieveParams.builder()
                .addExpand("payment_intent.latest_charge")
                .build();
        try {
            Session objSession = Session.retrieve(strSessionId, objParams, objOptions);
            boolean blPaid = "paid".equals(objSession.getPaymentStatus());
            boolean blComplete = "complete".equals(objSession.getStatus());
            boolean blExpired = "expired".equals(objSession.getStatus());

            long lngAmount = 0;
            if (objSession.getAmountTotal() != null) {
                lngAmount = objSession.getAmountTotal();
            }

            String strMethod = "";
            String strPaymentId = null;
            PaymentIntent objIntent = objSession.getPaymentIntentObject();
            if (objIntent != null) {
                strPaymentId = objIntent.getId();
                Charge objCharge = objIntent.getLatestChargeObject();
                if (objCharge != null && objCharge.getPaymentMethodDetails() != null) {
                    strMethod = fMapMethod(objCharge.getPaymentMethodDetails());
                }
            }

            return new SessionStatus(objSession.getId(), blPaid, blComplete, blExpired, lngAmount,
                    objSession.getCurrency(), objSession.getClientReferenceId(), strMethod, strPaymentId);
        } catch (StripeException objException) {
            OBJ_LOGGER.error("Lecture de la session Stripe impossible : {}", objException.getMessage());
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, STR_UNAVAILABLE);
        }
    }

    // fMapMethod : traduit le moyen de paiement Stripe en moyen enregistré chez SERA
    // Reçoit : objDetails, les détails du moyen de paiement lus chez Stripe
    // Renvoie : CARD_CREDIT, CARD_DEBIT, PAYPAL, SEPA_TRANSFER ou, pour un autre moyen, son nom en majuscules
    // Pourquoi : distinguer carte de crédit et carte de débit (champ funding) ; une carte prépayée compte comme débit
    private String fMapMethod(Charge.PaymentMethodDetails objDetails) {
        String strType = objDetails.getType();
        if (strType == null) {
            return "";
        }
        if ("card".equals(strType)) {
            if (objDetails.getCard() != null && "credit".equals(objDetails.getCard().getFunding())) {
                return "CARD_CREDIT";
            }
            return "CARD_DEBIT";
        }
        if ("paypal".equals(strType)) {
            return "PAYPAL";
        }
        if ("customer_balance".equals(strType) || "sepa_debit".equals(strType)) {
            return "SEPA_TRANSFER";
        }
        if (strType.length() > 30) {
            return strType.substring(0, 30).toUpperCase();
        }
        return strType.toUpperCase();
    }
}
