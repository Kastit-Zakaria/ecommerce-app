package com.ecommerce.backend.service;

import com.ecommerce.backend.entity.Brand;
import com.ecommerce.backend.entity.Order;
import com.ecommerce.backend.entity.Payment;
import com.ecommerce.backend.entity.Product;
import com.ecommerce.backend.entity.Size;
import com.ecommerce.backend.entity.User;
import com.ecommerce.backend.payment.PaymentGateway;
import com.ecommerce.backend.payment.StripePaymentGateway;
import com.ecommerce.backend.repository.BrandRepository;
import com.ecommerce.backend.repository.OrderRepository;
import com.ecommerce.backend.repository.PaymentRepository;
import com.ecommerce.backend.repository.ProductRepository;
import com.ecommerce.backend.repository.SizeRepository;
import com.ecommerce.backend.repository.UserRepository;
import com.ecommerce.backend.service.OrderService.CheckoutRequest;
import com.ecommerce.backend.service.OrderService.CreatedOrder;
import com.ecommerce.backend.service.OrderService.OrderLineRequest;
import com.ecommerce.backend.service.OrderService.OrderView;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

// Tests de la commande et du paiement (US10) : base H2, Stripe simulé (aucun appel réseau)
@SpringBootTest
@Transactional
class OrderServiceTest {

    @Autowired private OrderService objOrderService;
    @Autowired private OrderRepository objOrderRepository;
    @Autowired private PaymentRepository objPaymentRepository;
    @Autowired private ProductRepository objProductRepository;
    @Autowired private BrandRepository objBrandRepository;
    @Autowired private SizeRepository objSizeRepository;
    @Autowired private UserRepository objUserRepository;

    @MockitoBean private PaymentGateway objGateway;

    private Product objPolo;
    private Product objJean;
    private Size objSizeM;
    private Size objSizeL;

    // fSetUp : insère un catalogue de test et prépare Stripe simulé
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : disposer de deux produits (stock 5 et 1) avec leurs tailles ; annulé après chaque test
    @BeforeEach
    void fSetUp() {
        Brand objBrand = new Brand();
        objBrand.setName("Marque Commande");
        objBrand = objBrandRepository.save(objBrand);

        objSizeM = new Size();
        objSizeM.setLabel("TM");
        objSizeM.setSortOrder(1);
        objSizeM = objSizeRepository.save(objSizeM);
        objSizeL = new Size();
        objSizeL.setLabel("TL");
        objSizeL.setSortOrder(2);
        objSizeL = objSizeRepository.save(objSizeL);

        objPolo = fCreateProduct("Polo", "64.90", 5, objBrand);
        objJean = fCreateProduct("Jean", "79.00", 1, objBrand);

        when(objGateway.fCreateCheckoutSession(anyLong(), anyString(), anyList(), anyString(), anyString()))
                .thenReturn(new PaymentGateway.CheckoutSession("cs_test_simule", "https://checkout.stripe.test/simule"));
    }

    // fCreateProduct : crée un produit disponible en tailles M et L
    // Reçoit : strName, strPrice, intStock, objBrand
    // Renvoie : le produit enregistré
    // Pourquoi : éviter de répéter la création dans chaque test
    private Product fCreateProduct(String strName, String strPrice, int intStock, Brand objBrand) {
        Product objProduct = new Product();
        objProduct.setName(strName);
        objProduct.setPrice(new BigDecimal(strPrice));
        objProduct.setStock(intStock);
        objProduct.setBrand(objBrand);
        objProduct.setSizes(new ArrayList<>(List.of(objSizeM, objSizeL)));
        return objProductRepository.save(objProduct);
    }

    // fRequest : fabrique une demande de commande valide pour les lignes données
    // Reçoit : strMethod (STRIPE ou PAYSAFECARD), tbLines
    // Renvoie : la demande
    // Pourquoi : n'écrire dans chaque test que ce qui change
    private CheckoutRequest fRequest(String strMethod, List<OrderLineRequest> tbLines) {
        return new CheckoutRequest("Visiteur@Exemple.be", "Camille Martin", "Rue Neuve 20", "1000", "Bruxelles",
                strMethod, "HOME", null, tbLines);
    }

    // fLine : fabrique une ligne de panier
    // Reçoit : objProduct, objSize, intQuantity
    // Renvoie : la ligne (identifiants et quantité uniquement)
    // Pourquoi : raccourcir les tests
    private OrderLineRequest fLine(Product objProduct, Size objSize, int intQuantity) {
        return new OrderLineRequest(objProduct.getId(), objSize.getId(), intQuantity);
    }

    // fStatus : fabrique la réponse simulée de Stripe pour la commande donnée
    // Reçoit : lngOrderId, blPaid, blComplete, lngCents
    // Renvoie : l'état de session simulé (carte de crédit, euros)
    // Pourquoi : choisir ce que « répond Stripe » dans chaque test
    private PaymentGateway.SessionStatus fStatus(Long lngOrderId, boolean blPaid, boolean blComplete, long lngCents) {
        return new PaymentGateway.SessionStatus("cs_test_simule", blPaid, blComplete, false, lngCents, "eur",
                String.valueOf(lngOrderId), "CARD_CREDIT", "pi_test_simule");
    }

    // fCreate_recalculeLesPrixEnBase : le total vient de la base, jamais du navigateur
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US10 (prix recalculés, commande PENDING enregistrée avant Stripe)
    @Test
    void fCreate_recalculeLesPrixEnBase() {
        CreatedOrder objCreated = objOrderService.fCreateOrder(fRequest("STRIPE", List.of(
                fLine(objPolo, objSizeM, 2), fLine(objJean, objSizeL, 1))), null);

        Order objOrder = objOrderRepository.findById(objCreated.orderId()).orElseThrow();
        assertEquals(Order.STR_PENDING, objOrder.getStatus());
        assertEquals(0, new BigDecimal("208.80").compareTo(objOrder.getTotalAmount()));
        assertEquals(2, objOrder.getItems().size());
        assertEquals("TM", objOrder.getItems().get(0).getSize().getLabel());
        assertEquals(0, new BigDecimal("64.90").compareTo(objOrder.getItems().get(0).getUnitPrice()));
        assertEquals("https://checkout.stripe.test/simule", objCreated.redirectUrl());
        assertEquals(5, objProductRepository.findById(objPolo.getId()).orElseThrow().getStock());

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<PaymentGateway.CheckoutLine>> objLines = ArgumentCaptor.forClass(List.class);
        verify(objGateway).fCreateCheckoutSession(eq(objOrder.getId()), eq("visiteur@exemple.be"), objLines.capture(),
                anyString(), anyString());
        assertEquals(6490L, objLines.getValue().get(0).lngUnitCents());
        assertEquals(2L, objLines.getValue().get(0).lngQuantity());
    }

    // fCreate_refuseUnStockInsuffisant : plus de quantité que de stock
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US10 (stock vérifié en base)
    @Test
    void fCreate_refuseUnStockInsuffisant() {
        long lngBefore = objOrderRepository.count();
        ResponseStatusException objError = assertThrows(ResponseStatusException.class, () ->
                objOrderService.fCreateOrder(fRequest("STRIPE", List.of(
                        fLine(objJean, objSizeM, 1), fLine(objJean, objSizeL, 1))), null));
        assertEquals(HttpStatus.CONFLICT, objError.getStatusCode());
        assertEquals(lngBefore, objOrderRepository.count());
        verify(objGateway, never()).fCreateCheckoutSession(anyLong(), anyString(), anyList(), anyString(), anyString());
    }

    // fCreate_refuseUnPanierVide : aucune ligne
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US10 (panier vide refusé)
    @Test
    void fCreate_refuseUnPanierVide() {
        ResponseStatusException objError = assertThrows(ResponseStatusException.class, () ->
                objOrderService.fCreateOrder(fRequest("STRIPE", List.of()), null));
        assertEquals(HttpStatus.BAD_REQUEST, objError.getStatusCode());
        assertEquals(OrderService.STR_EMPTY_CART, objError.getReason());
        assertThrows(ResponseStatusException.class, () ->
                objOrderService.fCreateOrder(fRequest("STRIPE", null), null));
    }

    // fCreate_refuseUneTailleInconnue : taille inconnue pour le produit
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : le navigateur ne peut pas inventer une taille
    @Test
    void fCreate_refuseUneTailleInconnue() {
        ResponseStatusException objError = assertThrows(ResponseStatusException.class, () ->
                objOrderService.fCreateOrder(fRequest("STRIPE", List.of(
                        new OrderLineRequest(objPolo.getId(), 999999L, 1))), null));
        assertEquals(HttpStatus.BAD_REQUEST, objError.getStatusCode());
    }

    // fCreate_refuseLesChampsInvalides : e-mail invalide, adresse vide, moyen inconnu
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : les règles de saisie s'appliquent côté serveur
    @Test
    void fCreate_refuseLesChampsInvalides() {
        List<OrderLineRequest> tbLines = List.of(fLine(objPolo, objSizeM, 1));
        FieldErrorException objEmail = assertThrows(FieldErrorException.class, () ->
                objOrderService.fCreateOrder(new CheckoutRequest("pas-un-email", "Camille", "Rue", "1000", "Bruxelles",
                        "STRIPE", "HOME", null, tbLines), null));
        assertEquals("email", objEmail.fGetField());
        FieldErrorException objAddress = assertThrows(FieldErrorException.class, () ->
                objOrderService.fCreateOrder(new CheckoutRequest("a@b.be", "Camille", " ", "1000", "Bruxelles",
                        "STRIPE", "HOME", null, tbLines), null));
        assertEquals("address", objAddress.fGetField());
        FieldErrorException objMethod = assertThrows(FieldErrorException.class, () ->
                objOrderService.fCreateOrder(fRequest("BITCOIN", tbLines), null));
        assertEquals("paymentMethod", objMethod.fGetField());
    }

    // fCreate_accepteUneCommandeSansCompte : pas de membre
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US5/US10 (acheter sans créer de compte)
    @Test
    void fCreate_accepteUneCommandeSansCompte() {
        CreatedOrder objCreated = objOrderService.fCreateOrder(fRequest("STRIPE", List.of(
                fLine(objPolo, objSizeM, 1))), null);
        Order objOrder = objOrderRepository.findById(objCreated.orderId()).orElseThrow();
        assertNull(objOrder.getUser());
        assertEquals("visiteur@exemple.be", objOrder.getCustomerEmail());
        assertEquals("Rue Neuve 20\n1000 Bruxelles", objOrder.getShippingAddress());
        assertEquals(64, objCreated.accessToken().length());
    }

    // fCreate_rattacheLaCommandeAuMembreConnecte : commande d'un membre
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : un membre retrouve sa commande liée à son compte
    @Test
    void fCreate_rattacheLaCommandeAuMembreConnecte() {
        User objUser = new User();
        objUser.setFirstName("Camille");
        objUser.setLastName("Martin");
        objUser.setEmail("membre-commande@exemple.be");
        objUser.setAddress("Rue Neuve 20");
        objUser.setPostalCode("1000");
        objUser.setCity("Bruxelles");
        objUser.setPasswordHash("hash");
        objUser = objUserRepository.save(objUser);

        CreatedOrder objCreated = objOrderService.fCreateOrder(fRequest("STRIPE", List.of(
                fLine(objPolo, objSizeM, 1))), objUser.getId());
        Order objOrder = objOrderRepository.findById(objCreated.orderId()).orElseThrow();
        assertEquals(objUser.getId(), objOrder.getUser().getId());
    }

    // fGetOrder_restePendingTantQueStripeNeConfirmePas : paiement non confirmé
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US10 (la commande n'est PAID qu'après vérification auprès de Stripe)
    @Test
    void fGetOrder_restePendingTantQueStripeNeConfirmePas() {
        CreatedOrder objCreated = objOrderService.fCreateOrder(fRequest("STRIPE", List.of(
                fLine(objPolo, objSizeM, 2))), null);
        when(objGateway.fRetrieveSession("cs_test_simule"))
                .thenReturn(fStatus(objCreated.orderId(), false, false, 12980));

        OrderView objView = objOrderService.fGetOrder(objCreated.orderId(), objCreated.accessToken());

        assertEquals(OrderService.STR_STATE_OPEN, objView.paymentState());
        assertEquals(Order.STR_PENDING, objOrderRepository.findById(objCreated.orderId()).orElseThrow().getStatus());
        assertEquals(5, objProductRepository.findById(objPolo.getId()).orElseThrow().getStock());
        assertTrue(objPaymentRepository.findByOrderId(objCreated.orderId()).isEmpty());
    }

    // fGetOrder_passeAPaidApresVerificationStripe : paiement confirmé
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US10 (PAID, stock décrémenté, paiement enregistré, une seule fois)
    @Test
    void fGetOrder_passeAPaidApresVerificationStripe() {
        CreatedOrder objCreated = objOrderService.fCreateOrder(fRequest("STRIPE", List.of(
                fLine(objPolo, objSizeM, 2))), null);
        when(objGateway.fRetrieveSession("cs_test_simule"))
                .thenReturn(fStatus(objCreated.orderId(), true, true, 12980));

        OrderView objView = objOrderService.fGetOrder(objCreated.orderId(), objCreated.accessToken());
        assertEquals(OrderService.STR_STATE_PAID, objView.paymentState());
        assertEquals("CARD_CREDIT", objView.paymentMethod());
        assertEquals(Order.STR_PAID, objOrderRepository.findById(objCreated.orderId()).orElseThrow().getStatus());
        assertEquals(3, objProductRepository.findById(objPolo.getId()).orElseThrow().getStock());

        Payment objPayment = objPaymentRepository.findByOrderId(objCreated.orderId()).orElseThrow();
        assertEquals("pi_test_simule", objPayment.getStripeId());
        assertEquals(0, new BigDecimal("129.80").compareTo(objPayment.getAmount()));

        // Deuxième consultation : rien ne change (pas de second paiement, pas de second retrait de stock)
        objOrderService.fGetOrder(objCreated.orderId(), objCreated.accessToken());
        assertEquals(3, objProductRepository.findById(objPolo.getId()).orElseThrow().getStock());
        assertEquals(1, objPaymentRepository.count());
    }

    // fGetOrder_moyenDePaiementIllisible_resteEnAttente : Stripe confirme le paiement sans donner le moyen utilisé
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : payment_method est obligatoire et n'a pas de valeur par défaut : on n'invente aucune valeur
    @Test
    void fGetOrder_moyenDePaiementIllisible_resteEnAttente() {
        CreatedOrder objCreated = objOrderService.fCreateOrder(fRequest("STRIPE", List.of(
                fLine(objPolo, objSizeM, 1))), null);
        when(objGateway.fRetrieveSession("cs_test_simule"))
                .thenReturn(new PaymentGateway.SessionStatus("cs_test_simule", true, true, false, 6490, "eur",
                        String.valueOf(objCreated.orderId()), "", "pi_test_simule"));

        OrderView objView = objOrderService.fGetOrder(objCreated.orderId(), objCreated.accessToken());

        assertEquals(OrderService.STR_STATE_AWAITING, objView.paymentState());
        assertEquals(Order.STR_PENDING, objOrderRepository.findById(objCreated.orderId()).orElseThrow().getStatus());
        assertTrue(objPaymentRepository.findByOrderId(objCreated.orderId()).isEmpty());
        assertEquals(5, objProductRepository.findById(objPolo.getId()).orElseThrow().getStock());
    }

    // fGetOrder_refuseUnMontantDifferent : Stripe annonce un autre montant
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US10 (le montant payé doit être celui calculé par le serveur)
    @Test
    void fGetOrder_refuseUnMontantDifferent() {
        CreatedOrder objCreated = objOrderService.fCreateOrder(fRequest("STRIPE", List.of(
                fLine(objPolo, objSizeM, 2))), null);
        when(objGateway.fRetrieveSession("cs_test_simule"))
                .thenReturn(fStatus(objCreated.orderId(), true, true, 100));

        OrderView objView = objOrderService.fGetOrder(objCreated.orderId(), objCreated.accessToken());

        assertEquals(OrderService.STR_STATE_FAILED, objView.paymentState());
        assertEquals(Order.STR_PENDING, objOrderRepository.findById(objCreated.orderId()).orElseThrow().getStatus());
        assertEquals(5, objProductRepository.findById(objPolo.getId()).orElseThrow().getStock());
    }

    // fGetOrder_virementEnAttenteDevientPaid : virement SEPA encaissé plus tard
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US10 (une commande en attente passe à PAID à la consultation suivante)
    @Test
    void fGetOrder_virementEnAttenteDevientPaid() {
        CreatedOrder objCreated = objOrderService.fCreateOrder(fRequest("STRIPE", List.of(
                fLine(objPolo, objSizeM, 1))), null);
        when(objGateway.fRetrieveSession("cs_test_simule"))
                .thenReturn(fStatus(objCreated.orderId(), false, true, 6490));
        OrderView objWaiting = objOrderService.fGetOrder(objCreated.orderId(), objCreated.accessToken());
        assertEquals(OrderService.STR_STATE_AWAITING, objWaiting.paymentState());
        assertEquals(Order.STR_PENDING, objOrderRepository.findById(objCreated.orderId()).orElseThrow().getStatus());

        when(objGateway.fRetrieveSession("cs_test_simule"))
                .thenReturn(new PaymentGateway.SessionStatus("cs_test_simule", true, true, false, 6490, "eur",
                        String.valueOf(objCreated.orderId()), "SEPA_TRANSFER", "pi_virement"));
        OrderView objPaid = objOrderService.fGetOrder(objCreated.orderId(), objCreated.accessToken());
        assertEquals(OrderService.STR_STATE_PAID, objPaid.paymentState());
        assertEquals("SEPA_TRANSFER", objPaid.paymentMethod());
        assertEquals(4, objProductRepository.findById(objPolo.getId()).orElseThrow().getStock());
    }

    // fGetOrder_sessionExpireeAnnuleLaCommande : session Stripe expirée
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : un paiement abandonné ne laisse pas une commande en attente éternelle
    @Test
    void fGetOrder_sessionExpireeAnnuleLaCommande() {
        CreatedOrder objCreated = objOrderService.fCreateOrder(fRequest("STRIPE", List.of(
                fLine(objPolo, objSizeM, 1))), null);
        when(objGateway.fRetrieveSession("cs_test_simule"))
                .thenReturn(new PaymentGateway.SessionStatus("cs_test_simule", false, false, true, 6490, "eur",
                        String.valueOf(objCreated.orderId()), "", null));
        OrderView objView = objOrderService.fGetOrder(objCreated.orderId(), objCreated.accessToken());
        assertEquals(OrderService.STR_STATE_FAILED, objView.paymentState());
        assertEquals(Order.STR_CANCELLED, objOrderRepository.findById(objCreated.orderId()).orElseThrow().getStatus());
    }

    // fGetOrder_signaleUnRemboursementSiLeStockEstEpuise : le dernier article a été vendu entre-temps
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : limite connue : commande REFUND_REQUIRED, stock jamais négatif
    @Test
    void fGetOrder_signaleUnRemboursementSiLeStockEstEpuise() {
        CreatedOrder objCreated = objOrderService.fCreateOrder(fRequest("STRIPE", List.of(
                fLine(objJean, objSizeM, 1))), null);
        Product objStored = objProductRepository.findById(objJean.getId()).orElseThrow();
        objStored.setStock(0);
        objProductRepository.saveAndFlush(objStored);
        when(objGateway.fRetrieveSession("cs_test_simule"))
                .thenReturn(fStatus(objCreated.orderId(), true, true, 7900));

        OrderView objView = objOrderService.fGetOrder(objCreated.orderId(), objCreated.accessToken());

        assertEquals(OrderService.STR_STATE_REFUND, objView.paymentState());
        assertEquals(Order.STR_REFUND_REQUIRED, objOrderRepository.findById(objCreated.orderId()).orElseThrow().getStatus());
        assertEquals(0, objProductRepository.findById(objJean.getId()).orElseThrow().getStock());
    }

    // fGetOrder_refuseUnJetonFaux : jeton incorrect ou absent
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : la commande d'un visiteur n'est lisible qu'avec son jeton
    @Test
    void fGetOrder_refuseUnJetonFaux() {
        CreatedOrder objCreated = objOrderService.fCreateOrder(fRequest("STRIPE", List.of(
                fLine(objPolo, objSizeM, 1))), null);
        ResponseStatusException objWrong = assertThrows(ResponseStatusException.class, () ->
                objOrderService.fGetOrder(objCreated.orderId(), "x".repeat(64)));
        assertEquals(HttpStatus.NOT_FOUND, objWrong.getStatusCode());
        assertThrows(ResponseStatusException.class, () -> objOrderService.fGetOrder(objCreated.orderId(), null));
    }

    // fCreate_paysafecardEnregistreUnPaiementSimule : Paysafecard simulé
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US10 (commande payée sans appel à Stripe, stock décrémenté)
    @Test
    void fCreate_paysafecardEnregistreUnPaiementSimule() {
        CreatedOrder objCreated = objOrderService.fCreateOrder(fRequest("PAYSAFECARD", List.of(
                fLine(objPolo, objSizeM, 2))), null);

        assertEquals(Order.STR_PAID, objCreated.status());
        assertNull(objCreated.redirectUrl());
        Payment objPayment = objPaymentRepository.findByOrderId(objCreated.orderId()).orElseThrow();
        assertEquals("PAYSAFECARD", objPayment.getPaymentMethod());
        assertNull(objPayment.getStripeId());
        assertEquals(3, objProductRepository.findById(objPolo.getId()).orElseThrow().getStock());
        verifyNoInteractions(objGateway);
    }

    // fCreate_sansCleStripeNeCreeAucuneCommande : Stripe indisponible
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US10 (le paiement ne démarre pas sans clé ; aucune commande orpheline)
    @Test
    void fCreate_sansCleStripeNeCreeAucuneCommande() {
        doThrow(new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, StripePaymentGateway.STR_UNAVAILABLE))
                .when(objGateway).fAssertReady();
        long lngBefore = objOrderRepository.count();

        ResponseStatusException objError = assertThrows(ResponseStatusException.class, () ->
                objOrderService.fCreateOrder(fRequest("STRIPE", List.of(
                        fLine(objPolo, objSizeM, 1))), null));

        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, objError.getStatusCode());
        assertEquals(lngBefore, objOrderRepository.count());
    }

    // fStripeGateway_refuseUneCleAbsenteOuDeProduction : contrôle de la clé
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US10 (clé absente = refus ; clé de production refusée ; clé de test acceptée)
    @Test
    void fStripeGateway_refuseUneCleAbsenteOuDeProduction() {
        for (String strKey : new String[]{"", "   ", "sk_live_abcdef"}) {
            ResponseStatusException objError = assertThrows(ResponseStatusException.class,
                    () -> new StripePaymentGateway(strKey).fAssertReady());
            assertEquals(HttpStatus.SERVICE_UNAVAILABLE, objError.getStatusCode());
            assertFalse(objError.getReason().contains("sk_"));
        }
        assertThrows(ResponseStatusException.class, () -> new StripePaymentGateway(null).fAssertReady());
        // Clé de test : aucune erreur, sans aucun appel réseau
        new StripePaymentGateway("sk_test_cle_de_forme_uniquement").fAssertReady();
    }
}
