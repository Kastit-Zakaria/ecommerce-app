package com.ecommerce.backend.service;

import com.ecommerce.backend.entity.Order;
import com.ecommerce.backend.entity.OrderItem;
import com.ecommerce.backend.entity.Payment;
import com.ecommerce.backend.entity.Product;
import com.ecommerce.backend.entity.Size;
import com.ecommerce.backend.entity.User;
import com.ecommerce.backend.payment.PaymentGateway;
import com.ecommerce.backend.repository.OrderRepository;
import com.ecommerce.backend.repository.PaymentRepository;
import com.ecommerce.backend.repository.ProductRepository;
import com.ecommerce.backend.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

@Service
public class OrderService {

    private static final Logger OBJ_LOGGER = LoggerFactory.getLogger(OrderService.class);

    // Frais de livraison : 0 pour l'instant, à remplacer par le calcul de l'US11 (fComputeShipping)
    public static final BigDecimal BD_SHIPPING_AMOUNT = BigDecimal.ZERO;

    // Moyens de paiement proposés à l'étape de commande
    public static final String STR_METHOD_STRIPE = "STRIPE";
    public static final String STR_METHOD_PAYSAFECARD = "PAYSAFECARD";

    // États de paiement renvoyés au front
    public static final String STR_STATE_PAID = "PAID";
    public static final String STR_STATE_AWAITING = "AWAITING_TRANSFER";
    public static final String STR_STATE_OPEN = "OPEN";
    public static final String STR_STATE_FAILED = "FAILED";
    public static final String STR_STATE_REFUND = "REFUND_REQUIRED";

    public static final String STR_REQUIRED_FIELDS = "Ce champ est obligatoire.";
    public static final String STR_EMPTY_CART = "Votre panier est vide.";
    private static final int INT_MAX_QUANTITY = 99;
    private static final int INT_MAX_LINES = 50;

    private static final Pattern OBJ_EMAIL_PATTERN = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");
    private static final SecureRandom OBJ_RANDOM = new SecureRandom();

    // OrderLineRequest : une ligne du panier envoyée par le navigateur (identifiants et quantité, jamais de prix)
    public record OrderLineRequest(Long productId, Long sizeId, Integer quantity) {
    }

    // CheckoutRequest : corps JSON de la commande
    public record CheckoutRequest(String email, String fullName, String address, String postalCode, String city,
                                  String paymentMethod, List<OrderLineRequest> items) {
    }

    // CreatedOrder : réponse à la création ; strRedirectUrl est la page Stripe (vide pour Paysafecard)
    public record CreatedOrder(Long orderId, String accessToken, String status, String redirectUrl) {
    }

    // OrderLineView : une ligne de commande affichable
    public record OrderLineView(String productName, String sizeLabel, int quantity, BigDecimal unitPrice,
                                BigDecimal lineTotal) {
    }

    // OrderView : une commande affichable (prix relus en base, jamais ceux du navigateur)
    public record OrderView(Long id, String status, String paymentState, String paymentMethod, BigDecimal subtotal,
                            BigDecimal shipping, BigDecimal total, String email, String shippingName,
                            String shippingAddress, LocalDateTime createdAt, List<OrderLineView> items) {
    }

    private final OrderRepository objOrderRepository;
    private final PaymentRepository objPaymentRepository;
    private final ProductRepository objProductRepository;
    private final UserRepository objUserRepository;
    private final PaymentGateway objPaymentGateway;
    // Transactions courtes et explicites : l'appel à Stripe ne se fait jamais dans une transaction ouverte
    private final TransactionTemplate objTransaction;

    // Adresse du front : sert à construire les adresses de retour de Stripe
    @Value("${app.cors.allowed-origin}")
    private String strFrontUrl;

    // OrderService : constructeur (nom imposé par Java), Spring injecte les dépendances
    // Reçoit : les repositories et la passerelle de paiement
    // Renvoie : rien
    // Pourquoi : donner au service accès aux commandes, au stock et à Stripe (simulé dans les tests)
    public OrderService(OrderRepository objOrderRepository, PaymentRepository objPaymentRepository,
                        ProductRepository objProductRepository, UserRepository objUserRepository,
                        PaymentGateway objPaymentGateway, PlatformTransactionManager objTransactionManager) {
        this.objOrderRepository = objOrderRepository;
        this.objPaymentRepository = objPaymentRepository;
        this.objProductRepository = objProductRepository;
        this.objUserRepository = objUserRepository;
        this.objPaymentGateway = objPaymentGateway;
        this.objTransaction = new TransactionTemplate(objTransactionManager);
    }

    // fComputeShipping : calcule les frais de livraison
    // Reçoit : bdSubtotal, le sous-total des articles
    // Renvoie : le montant des frais de livraison (0 pour l'instant)
    // Pourquoi : un seul endroit à remplacer quand l'US11 définira les frais
    BigDecimal fComputeShipping(BigDecimal bdSubtotal) {
        return BD_SHIPPING_AMOUNT;
    }

    // PendingOrder : ce qu'il faut garder d'une commande enregistrée pour poursuivre hors de la transaction
    private record PendingOrder(Long id, String token, String email, List<PaymentGateway.CheckoutLine> lines) {
    }

    // fCreateOrder : enregistre une commande en attente puis lance le paiement
    // Reçoit : objRequest (coordonnées, moyen de paiement, lignes du panier), lngUserId (membre connecté, ou null)
    // Renvoie : la commande créée ; pour Stripe l'adresse de la page de paiement, pour Paysafecard la commande déjà payée.
    //           Erreurs : 400 saisie invalide, 409 produit disparu ou stock insuffisant, 503 paiement indisponible
    // Pourquoi : le serveur recalcule les prix et vérifie le stock en base, sans jamais croire le navigateur.
    //            Étape 1 : la commande et ses lignes sont validées en base (PENDING) avant tout appel à Stripe.
    //            Étape 2 : l'appel à Stripe se fait hors transaction. S'il échoue, la commande est passée à CANCELLED
    //            (statut choisi plutôt qu'une suppression : on garde la trace de la tentative et le numéro n'est pas réutilisé ;
    //            le stock n'a pas bougé, il n'est retiré qu'au paiement). Aucune commande PENDING orpheline ne reste.
    public CreatedOrder fCreateOrder(CheckoutRequest objRequest, Long lngUserId) {
        String strEmail = fCleanRequired(objRequest.email(), "email", 255);
        if (!OBJ_EMAIL_PATTERN.matcher(strEmail).matches()) {
            throw new FieldErrorException(HttpStatus.BAD_REQUEST, "L'adresse e-mail n'est pas valide.", "email");
        }
        String strFullName = fCleanRequired(objRequest.fullName(), "fullName", 200);
        String strAddress = fCleanRequired(objRequest.address(), "address", 255);
        String strPostalCode = fCleanRequired(objRequest.postalCode(), "postalCode", 10);
        String strCity = fCleanRequired(objRequest.city(), "city", 100);

        String strMethod = objRequest.paymentMethod();
        if (!STR_METHOD_STRIPE.equals(strMethod) && !STR_METHOD_PAYSAFECARD.equals(strMethod)) {
            throw new FieldErrorException(HttpStatus.BAD_REQUEST, "Choisissez un moyen de paiement.", "paymentMethod");
        }

        Map<String, OrderLineRequest> objLines = fMergeLines(objRequest.items());
        boolean blStripe = STR_METHOD_STRIPE.equals(strMethod);

        // Sans clé Stripe valable, on refuse avant d'enregistrer quoi que ce soit
        if (blStripe) {
            objPaymentGateway.fAssertReady();
        }

        // Étape 1 : enregistrement de la commande (transaction validée avant l'appel à Stripe)
        PendingOrder objPending = objTransaction.execute(objStatus -> {
            Order objOrder = fBuildOrder(objLines);
            objOrder.setCustomerEmail(strEmail.toLowerCase());
            objOrder.setShippingName(strFullName);
            objOrder.setShippingAddress(strAddress + "\n" + strPostalCode + " " + strCity);
            objOrder.setCreatedAt(LocalDateTime.now());
            objOrder.setAccessToken(fNewToken());
            if (lngUserId != null) {
                objOrder.setUser(objUserRepository.findById(lngUserId).orElse(null));
            }
            objOrder = objOrderRepository.saveAndFlush(objOrder);
            List<PaymentGateway.CheckoutLine> tbCheckoutLines = new ArrayList<>();
            if (blStripe) {
                tbCheckoutLines = fBuildCheckoutLines(objOrder);
            }
            return new PendingOrder(objOrder.getId(), objOrder.getAccessToken(), objOrder.getCustomerEmail(), tbCheckoutLines);
        });

        // Étape 2 : paiement ; tout échec annule la commande avant de remonter l'erreur
        try {
            if (!blStripe) {
                // Paiement simulé : aucune donnée bancaire, aucun appel à Stripe
                objTransaction.executeWithoutResult(objStatus -> {
                    Order objOrder = objOrderRepository.findById(objPending.id()).orElseThrow();
                    fMarkPaid(objOrder, Payment.STR_PAYSAFECARD, null, false);
                });
                return new CreatedOrder(objPending.id(), objPending.token(), Order.STR_PAID, null);
            }

            String strBase = strFrontUrl + "/commande/confirmation?commande=" + objPending.id() + "&jeton=" + objPending.token();
            PaymentGateway.CheckoutSession objSession = objPaymentGateway.fCreateCheckoutSession(
                    objPending.id(), objPending.email(), objPending.lines(),
                    strBase, strFrontUrl + "/panier?paiement=annule");
            objTransaction.executeWithoutResult(objStatus -> {
                Order objOrder = objOrderRepository.findById(objPending.id()).orElseThrow();
                objOrder.setStripeSessionId(objSession.strId());
                objOrderRepository.save(objOrder);
            });
            return new CreatedOrder(objPending.id(), objPending.token(), Order.STR_PENDING, objSession.strUrl());
        } catch (RuntimeException objException) {
            fCancelPendingOrder(objPending.id());
            throw objException;
        }
    }

    // fCancelPendingOrder : annule une commande dont le paiement n'a pas pu démarrer
    // Reçoit : lngOrderId, le numéro de la commande
    // Renvoie : rien ; une commande déjà payée n'est jamais touchée
    // Pourquoi : ne laisser aucune commande PENDING orpheline quand Stripe refuse la création de la session
    private void fCancelPendingOrder(Long lngOrderId) {
        try {
            objTransaction.executeWithoutResult(objStatus -> {
                Order objOrder = objOrderRepository.findById(lngOrderId).orElse(null);
                if (objOrder != null && Order.STR_PENDING.equals(objOrder.getStatus())) {
                    objOrder.setStatus(Order.STR_CANCELLED);
                    objOrderRepository.save(objOrder);
                }
            });
        } catch (RuntimeException objCancelException) {
            OBJ_LOGGER.error("Commande {} : annulation impossible après l'échec du paiement : {}", lngOrderId,
                    objCancelException.getMessage());
        }
    }

    // fGetOrder : lit une commande ; si elle attend son paiement, redemande l'état à Stripe
    // Reçoit : lngOrderId, strToken (jeton de la commande)
    // Renvoie : la commande avec son état de paiement ; erreur 404 si le numéro ou le jeton est faux
    // Pourquoi : un virement est encaissé plus tard ; à chaque consultation une commande en attente passe à PAID
    //            dès que Stripe confirme le paiement (sans webhook pour l'instant)
    @Transactional
    public OrderView fGetOrder(Long lngOrderId, String strToken) {
        Order objOrder = objOrderRepository.fFindByIdForUpdate(lngOrderId).orElse(null);
        if (objOrder == null || !fTokenMatches(objOrder.getAccessToken(), strToken)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Commande introuvable.");
        }

        String strState = fStateOf(objOrder);
        if (Order.STR_PENDING.equals(objOrder.getStatus()) && objOrder.getStripeSessionId() != null) {
            strState = fSyncWithStripe(objOrder);
        }
        return fToView(objOrder, strState);
    }

    // fSyncWithStripe : vérifie auprès de Stripe si une commande en attente est payée
    // Reçoit : objOrder, la commande en attente (verrouillée)
    // Renvoie : l'état de paiement ; la commande passe à PAID, CANCELLED ou REFUND_REQUIRED si Stripe le confirme
    // Pourquoi : seul Stripe fait foi ; on contrôle le numéro de commande, la devise et le montant avant d'accepter
    private String fSyncWithStripe(Order objOrder) {
        PaymentGateway.SessionStatus objStatus = objPaymentGateway.fRetrieveSession(objOrder.getStripeSessionId());

        boolean blSameOrder = String.valueOf(objOrder.getId()).equals(objStatus.strClientReference());
        boolean blSameAmount = objStatus.lngAmountCents() == fToCents(objOrder.getTotalAmount())
                && "eur".equalsIgnoreCase(objStatus.strCurrency());

        if (objStatus.blPaid()) {
            if (!blSameOrder || !blSameAmount) {
                OBJ_LOGGER.error("Paiement Stripe incohérent pour la commande {} : montant ou référence différents.",
                        objOrder.getId());
                return STR_STATE_FAILED;
            }
            String strMethod = objStatus.strMethod();
            // Le moyen de paiement est toujours enregistré : s'il n'est pas encore lisible chez Stripe, on ne passe pas la
            // commande à PAID et on réessaiera à la prochaine consultation (aucune valeur inventée)
            if (strMethod == null || strMethod.isBlank()) {
                OBJ_LOGGER.error("Commande {} : moyen de paiement illisible chez Stripe, validation reportée.", objOrder.getId());
                return STR_STATE_AWAITING;
            }
            fMarkPaid(objOrder, strMethod, objStatus.strPaymentId(), true);
            return fStateOf(objOrder);
        }
        if (objStatus.blExpired()) {
            objOrder.setStatus(Order.STR_CANCELLED);
            objOrderRepository.save(objOrder);
            return STR_STATE_FAILED;
        }
        if (objStatus.blComplete()) {
            return STR_STATE_AWAITING;
        }
        return STR_STATE_OPEN;
    }

    // fMarkPaid : passe la commande à PAID, décrémente le stock et enregistre le paiement
    // Reçoit : objOrder (verrouillée), strMethod (moyen de paiement), strStripeId (identifiant Stripe ou null),
    //          blRealPayment (vrai si de l'argent a réellement été encaissé)
    // Renvoie : rien ; si le stock ne suffit plus : paiement réel => commande REFUND_REQUIRED (remboursement manuel),
    //           paiement simulé => erreur 409 et tout est annulé
    // Pourquoi : un seul endroit où une commande devient payée ; le stock est relu avec verrou pour ne jamais être négatif
    private void fMarkPaid(Order objOrder, String strMethod, String strStripeId, boolean blRealPayment) {
        Map<Long, Integer> objQuantities = new LinkedHashMap<>();
        for (OrderItem objItem : objOrder.getItems()) {
            objQuantities.merge(objItem.getProduct().getId(), objItem.getQuantity(), Integer::sum);
        }
        List<Product> tbProducts = objProductRepository.fFindAllByIdForUpdate(new ArrayList<>(objQuantities.keySet()));

        boolean blStockOk = tbProducts.size() == objQuantities.size();
        for (Product objProduct : tbProducts) {
            if (objProduct.getStock() < objQuantities.get(objProduct.getId())) {
                blStockOk = false;
            }
        }

        if (blStockOk) {
            for (Product objProduct : tbProducts) {
                objProduct.setStock(objProduct.getStock() - objQuantities.get(objProduct.getId()));
            }
            objOrder.setStatus(Order.STR_PAID);
        } else if (blRealPayment) {
            // Cas limite connu : le dernier article a été vendu entre-temps ; le paiement doit être remboursé
            OBJ_LOGGER.error("Commande {} payée mais stock insuffisant : remboursement à effectuer.", objOrder.getId());
            objOrder.setStatus(Order.STR_REFUND_REQUIRED);
        } else {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Un article de votre panier n'est plus disponible en quantité suffisante.");
        }
        objOrderRepository.save(objOrder);

        Payment objPayment = new Payment();
        objPayment.setOrder(objOrder);
        objPayment.setPaymentMethod(strMethod);
        objPayment.setStripeId(strStripeId);
        objPayment.setAmount(objOrder.getTotalAmount());
        objPayment.setStatus("SUCCEEDED");
        objPayment.setCreatedAt(LocalDateTime.now());
        objPaymentRepository.save(objPayment);
    }

    // fMergeLines : fusionne et contrôle les lignes envoyées par le navigateur
    // Reçoit : tbItems, les lignes du panier
    // Renvoie : les lignes sans doublon (même produit et même taille additionnés)
    // Pourquoi : refuser un panier vide ou des quantités absurdes avant tout accès à la base
    private Map<String, OrderLineRequest> fMergeLines(List<OrderLineRequest> tbItems) {
        if (tbItems == null || tbItems.isEmpty()) {
            throw new FieldErrorException(HttpStatus.BAD_REQUEST, STR_EMPTY_CART, "items");
        }
        if (tbItems.size() > INT_MAX_LINES) {
            throw new FieldErrorException(HttpStatus.BAD_REQUEST, "Le panier contient trop de lignes.", "items");
        }
        Map<String, OrderLineRequest> objLines = new LinkedHashMap<>();
        for (OrderLineRequest objLine : tbItems) {
            if (objLine == null || objLine.productId() == null || objLine.sizeId() == null
                    || objLine.quantity() == null || objLine.quantity() < 1 || objLine.quantity() > INT_MAX_QUANTITY) {
                throw new FieldErrorException(HttpStatus.BAD_REQUEST, "Une ligne du panier n'est pas valide.", "items");
            }
            String strKey = objLine.productId() + "-" + objLine.sizeId();
            OrderLineRequest objExisting = objLines.get(strKey);
            if (objExisting == null) {
                objLines.put(strKey, objLine);
            } else {
                int intTotal = Math.min(objExisting.quantity() + objLine.quantity(), INT_MAX_QUANTITY);
                objLines.put(strKey, new OrderLineRequest(objLine.productId(), objLine.sizeId(), intTotal));
            }
        }
        return objLines;
    }

    // fBuildOrder : construit la commande avec les prix et le stock relus en base
    // Reçoit : objLines, les lignes contrôlées
    // Renvoie : une commande non enregistrée (lignes et total calculés) ; 409 si un produit a disparu ou si le stock manque,
    //           400 si la taille n'existe pas pour ce produit
    // Pourquoi : ne jamais faire confiance au navigateur pour les prix, les produits ni le stock
    private Order fBuildOrder(Map<String, OrderLineRequest> objLines) {
        List<Long> tbProductIds = new ArrayList<>();
        for (OrderLineRequest objLine : objLines.values()) {
            if (!tbProductIds.contains(objLine.productId())) {
                tbProductIds.add(objLine.productId());
            }
        }
        Map<Long, Product> objProducts = new HashMap<>();
        for (Product objProduct : objProductRepository.findAllById(tbProductIds)) {
            objProducts.put(objProduct.getId(), objProduct);
        }

        Order objOrder = new Order();
        Map<Long, Integer> objRequested = new HashMap<>();
        BigDecimal bdSubtotal = BigDecimal.ZERO;

        for (OrderLineRequest objLine : objLines.values()) {
            Product objProduct = objProducts.get(objLine.productId());
            if (objProduct == null) {
                throw new FieldErrorException(HttpStatus.CONFLICT, "Un produit de votre panier n'existe plus.", "items");
            }
            Size objSize = null;
            for (Size objCandidate : objProduct.getSizes()) {
                if (objCandidate.getId().equals(objLine.sizeId())) {
                    objSize = objCandidate;
                }
            }
            if (objSize == null) {
                throw new FieldErrorException(HttpStatus.BAD_REQUEST,
                        "La taille choisie n'existe pas pour « " + objProduct.getName() + " ».", "items");
            }
            objRequested.merge(objProduct.getId(), objLine.quantity(), Integer::sum);
            if (objRequested.get(objProduct.getId()) > objProduct.getStock()) {
                throw new FieldErrorException(HttpStatus.CONFLICT,
                        "Stock insuffisant pour « " + objProduct.getName() + " ».", "items");
            }

            OrderItem objItem = new OrderItem();
            objItem.setOrder(objOrder);
            objItem.setProduct(objProduct);
            objItem.setSize(objSize);
            objItem.setQuantity(objLine.quantity());
            objItem.setUnitPrice(objProduct.getPrice());
            objOrder.getItems().add(objItem);
            bdSubtotal = bdSubtotal.add(objProduct.getPrice().multiply(BigDecimal.valueOf(objLine.quantity())));
        }

        objOrder.setTotalAmount(bdSubtotal.add(fComputeShipping(bdSubtotal)).setScale(2, RoundingMode.HALF_UP));
        return objOrder;
    }

    // fBuildCheckoutLines : prépare les lignes de la page de paiement Stripe
    // Reçoit : objOrder, la commande enregistrée
    // Renvoie : les lignes en centimes, plus une ligne de livraison si les frais ne sont pas nuls
    // Pourquoi : le montant payé chez Stripe doit être exactement le total calculé par le serveur
    private List<PaymentGateway.CheckoutLine> fBuildCheckoutLines(Order objOrder) {
        List<PaymentGateway.CheckoutLine> tbLines = new ArrayList<>();
        BigDecimal bdSubtotal = BigDecimal.ZERO;
        for (OrderItem objItem : objOrder.getItems()) {
            String strName = objItem.getProduct().getName() + " (taille " + objItem.getSize().getLabel() + ")";
            tbLines.add(new PaymentGateway.CheckoutLine(strName, fToCents(objItem.getUnitPrice()), objItem.getQuantity()));
            bdSubtotal = bdSubtotal.add(objItem.getUnitPrice().multiply(BigDecimal.valueOf(objItem.getQuantity())));
        }
        BigDecimal bdShipping = objOrder.getTotalAmount().subtract(bdSubtotal);
        if (bdShipping.signum() > 0) {
            tbLines.add(new PaymentGateway.CheckoutLine("Frais de livraison", fToCents(bdShipping), 1));
        }
        return tbLines;
    }

    // fToView : convertit une commande en réponse affichable
    // Reçoit : objOrder, strState (état de paiement)
    // Renvoie : la commande avec ses lignes, sous-total, livraison et total
    // Pourquoi : n'exposer ni le jeton ni les identifiants Stripe
    private OrderView fToView(Order objOrder, String strState) {
        List<OrderLineView> tbLines = new ArrayList<>();
        BigDecimal bdSubtotal = BigDecimal.ZERO;
        for (OrderItem objItem : objOrder.getItems()) {
            BigDecimal bdLine = objItem.getUnitPrice().multiply(BigDecimal.valueOf(objItem.getQuantity()));
            bdSubtotal = bdSubtotal.add(bdLine);
            tbLines.add(new OrderLineView(objItem.getProduct().getName(), objItem.getSize().getLabel(),
                    objItem.getQuantity(), objItem.getUnitPrice(), bdLine));
        }
        String strMethod = null;
        Payment objPayment = objPaymentRepository.findByOrderId(objOrder.getId()).orElse(null);
        if (objPayment != null) {
            strMethod = objPayment.getPaymentMethod();
        }
        return new OrderView(objOrder.getId(), objOrder.getStatus(), strState, strMethod, bdSubtotal,
                objOrder.getTotalAmount().subtract(bdSubtotal), objOrder.getTotalAmount(), objOrder.getCustomerEmail(),
                objOrder.getShippingName(), objOrder.getShippingAddress(), objOrder.getCreatedAt(), tbLines);
    }

    // fStateOf : état de paiement d'une commande selon son statut
    // Reçoit : objOrder
    // Renvoie : PAID, FAILED, REFUND_REQUIRED ou OPEN (en attente)
    // Pourquoi : le front ne connaît que ces états
    private String fStateOf(Order objOrder) {
        if (Order.STR_PAID.equals(objOrder.getStatus())) {
            return STR_STATE_PAID;
        }
        if (Order.STR_REFUND_REQUIRED.equals(objOrder.getStatus())) {
            return STR_STATE_REFUND;
        }
        if (Order.STR_CANCELLED.equals(objOrder.getStatus())) {
            return STR_STATE_FAILED;
        }
        return STR_STATE_OPEN;
    }

    // fCleanRequired : nettoie un champ obligatoire
    // Reçoit : strValue (saisie), strField (nom du champ JSON), intMax (longueur maximale)
    // Renvoie : la valeur sans espaces autour ; erreur 400 si vide ou trop longue
    // Pourquoi : appliquer les règles même si le front est contourné
    private String fCleanRequired(String strValue, String strField, int intMax) {
        if (strValue == null || strValue.isBlank()) {
            throw new FieldErrorException(HttpStatus.BAD_REQUEST, STR_REQUIRED_FIELDS, strField);
        }
        String strClean = strValue.trim();
        if (strClean.length() > intMax) {
            throw new FieldErrorException(HttpStatus.BAD_REQUEST,
                    "Ce champ ne peut pas dépasser " + intMax + " caractères.", strField);
        }
        return strClean;
    }

    // fToCents : convertit un montant en centimes entiers
    // Reçoit : bdAmount, un montant en euros
    // Renvoie : le nombre de centimes
    // Pourquoi : Stripe compte en centimes ; évite les erreurs d'arrondi
    private long fToCents(BigDecimal bdAmount) {
        return bdAmount.movePointRight(2).setScale(0, RoundingMode.HALF_UP).longValueExact();
    }

    // fNewToken : fabrique un jeton aléatoire de 64 caractères
    // Reçoit : rien
    // Renvoie : le jeton (impossible à deviner)
    // Pourquoi : protéger l'accès à la commande d'un visiteur sans compte
    private String fNewToken() {
        byte[] tbBytes = new byte[32];
        OBJ_RANDOM.nextBytes(tbBytes);
        return HexFormat.of().formatHex(tbBytes);
    }

    // fTokenMatches : compare deux jetons en temps constant
    // Reçoit : strExpected (jeton de la commande), strGiven (jeton reçu)
    // Renvoie : vrai si identiques
    // Pourquoi : empêcher de deviner le jeton par mesure du temps de réponse
    private boolean fTokenMatches(String strExpected, String strGiven) {
        if (strGiven == null) {
            return false;
        }
        return MessageDigest.isEqual(strExpected.getBytes(StandardCharsets.UTF_8),
                strGiven.getBytes(StandardCharsets.UTF_8));
    }
}
