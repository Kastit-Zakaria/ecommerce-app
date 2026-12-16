package com.ecommerce.backend.service;

import com.ecommerce.backend.entity.Brand;
import com.ecommerce.backend.entity.Order;
import com.ecommerce.backend.entity.Product;
import com.ecommerce.backend.entity.RelayPoint;
import com.ecommerce.backend.entity.Size;
import com.ecommerce.backend.entity.User;
import com.ecommerce.backend.payment.PaymentGateway;
import com.ecommerce.backend.repository.BrandRepository;
import com.ecommerce.backend.repository.OrderRepository;
import com.ecommerce.backend.repository.ProductRepository;
import com.ecommerce.backend.repository.RelayPointRepository;
import com.ecommerce.backend.repository.SizeRepository;
import com.ecommerce.backend.repository.UserRepository;
import com.ecommerce.backend.service.OrderService.CheckoutRequest;
import com.ecommerce.backend.service.OrderService.CreatedOrder;
import com.ecommerce.backend.service.OrderService.OrderLineRequest;
import com.ecommerce.backend.service.OrderService.OrderSummary;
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
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

// Livraison dans la commande (US11) : base H2, Stripe simulé (aucun appel réseau)
@SpringBootTest
@Transactional
class OrderShippingTest {

    @Autowired private OrderService objOrderService;
    @Autowired private OrderRepository objOrderRepository;
    @Autowired private ProductRepository objProductRepository;
    @Autowired private BrandRepository objBrandRepository;
    @Autowired private SizeRepository objSizeRepository;
    @Autowired private UserRepository objUserRepository;
    @Autowired private RelayPointRepository objRelayPointRepository;

    @MockitoBean private PaymentGateway objGateway;

    private Size objSize;
    private Product objCheap;
    private Product objJustBelow;
    private Product objHalf;
    private RelayPoint objRelay;

    // fSetUp : insère un catalogue de test, un point relais et prépare Stripe simulé
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : disposer de produits à 20,00 €, 49,99 € et 25,00 € ; annulé après chaque test
    @BeforeEach
    void fSetUp() {
        Brand objBrand = new Brand();
        objBrand.setName("Marque Livraison");
        objBrand = objBrandRepository.save(objBrand);
        objSize = new Size();
        objSize.setLabel("TL1");
        objSize.setSortOrder(1);
        objSize = objSizeRepository.save(objSize);

        objCheap = fCreateProduct("Echarpe", "20.00", objBrand);
        objJustBelow = fCreateProduct("Manteau", "49.99", objBrand);
        objHalf = fCreateProduct("Bonnet", "25.00", objBrand);

        objRelay = new RelayPoint();
        objRelay.setName("Librairie Test");
        objRelay.setAddress("Rue Neuve 45");
        objRelay.setPostalCode("1000");
        objRelay.setCity("Bruxelles");
        objRelay = objRelayPointRepository.save(objRelay);

        when(objGateway.fCreateCheckoutSession(anyLong(), anyString(), anyList(), anyString(), anyString()))
                .thenReturn(new PaymentGateway.CheckoutSession("cs_test_livraison", "https://checkout.stripe.test/livraison"));
    }

    // fCreateProduct : crée un produit en stock
    // Reçoit : strName, strPrice, objBrand
    // Renvoie : le produit enregistré
    // Pourquoi : éviter de répéter la création
    private Product fCreateProduct(String strName, String strPrice, Brand objBrand) {
        Product objProduct = new Product();
        objProduct.setName(strName);
        objProduct.setPrice(new BigDecimal(strPrice));
        objProduct.setStock(50);
        objProduct.setBrand(objBrand);
        objProduct.setSizes(new ArrayList<>(List.of(objSize)));
        return objProductRepository.save(objProduct);
    }

    // fRequest : fabrique une demande de commande
    // Reçoit : strMethod (STRIPE ou PAYSAFECARD), strDelivery (HOME ou RELAY), lngRelayId, strPostalCode, objProduct, intQuantity
    // Renvoie : la demande
    // Pourquoi : n'écrire dans chaque test que ce qui change
    private CheckoutRequest fRequest(String strMethod, String strDelivery, Long lngRelayId, String strPostalCode,
                                     Product objProduct, int intQuantity) {
        return new CheckoutRequest("client@exemple.be", "Camille Martin", "Rue Neuve 20", strPostalCode, "Bruxelles",
                strMethod, strDelivery, lngRelayId,
                List.of(new OrderLineRequest(objProduct.getId(), objSize.getId(), intQuantity)));
    }

    // fCreate_ajouteLesFraisDeLivraisonAuTotal : livraison à domicile sous 50 €
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US11 (4,95 € ajoutés au total, enregistrés avec la commande)
    @Test
    void fCreate_ajouteLesFraisDeLivraisonAuTotal() {
        CreatedOrder objCreated = objOrderService.fCreateOrder(fRequest("STRIPE", "HOME", null, "1000", objCheap, 1), null);

        Order objOrder = objOrderRepository.findById(objCreated.orderId()).orElseThrow();
        assertEquals("HOME", objOrder.getShippingMethod());
        assertEquals(0, new BigDecimal("4.95").compareTo(objOrder.getShippingCost()));
        assertEquals(0, new BigDecimal("24.95").compareTo(objOrder.getTotalAmount()));
        assertNull(objOrder.getRelayPoint());
        assertNull(objOrder.getTrackingNumber());
        assertNull(objOrder.getDeliveryStatus());
        assertNull(objOrder.getEstimatedDeliveryDate());
    }

    // fCreate_envoieLesFraisAStripeCommeUneLigneLivraison : montant Stripe
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US11 (la somme des lignes Stripe est exactement le total, avec une ligne « Livraison »)
    @Test
    void fCreate_envoieLesFraisAStripeCommeUneLigneLivraison() {
        CreatedOrder objCreated = objOrderService.fCreateOrder(fRequest("STRIPE", "HOME", null, "1000", objCheap, 2), null);

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<PaymentGateway.CheckoutLine>> objLines = ArgumentCaptor.forClass(List.class);
        verify(objGateway).fCreateCheckoutSession(eq(objCreated.orderId()), anyString(), objLines.capture(), anyString(), anyString());
        List<PaymentGateway.CheckoutLine> tbLines = objLines.getValue();
        assertEquals(2, tbLines.size());
        assertEquals("Livraison", tbLines.get(1).strName());
        assertEquals(495L, tbLines.get(1).lngUnitCents());
        assertEquals(1L, tbLines.get(1).lngQuantity());
        long lngSum = 0;
        for (PaymentGateway.CheckoutLine objLine : tbLines) {
            lngSum += objLine.lngUnitCents() * objLine.lngQuantity();
        }
        // 2 × 20,00 + 4,95 = 44,95 €
        assertEquals(4495L, lngSum);
        Order objOrder = objOrderRepository.findById(objCreated.orderId()).orElseThrow();
        assertEquals(0, new BigDecimal("44.95").compareTo(objOrder.getTotalAmount()));
    }

    // fCreate_pointRelaisCoute395 : livraison en point relais
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US11 (3,95 € et point relais enregistré)
    @Test
    void fCreate_pointRelaisCoute395() {
        CreatedOrder objCreated = objOrderService.fCreateOrder(
                fRequest("STRIPE", "RELAY", objRelay.getId(), "1000", objCheap, 1), null);

        Order objOrder = objOrderRepository.findById(objCreated.orderId()).orElseThrow();
        assertEquals("RELAY", objOrder.getShippingMethod());
        assertEquals(0, new BigDecimal("3.95").compareTo(objOrder.getShippingCost()));
        assertEquals(objRelay.getId(), objOrder.getRelayPoint().getId());
        assertEquals(0, new BigDecimal("23.95").compareTo(objOrder.getTotalAmount()));
    }

    // fCreate_livraisonOfferteDes50Euros : exactement 50,00 € d'articles, pour les deux modes
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US11 (gratuité à partir de 50 €, aucune ligne « Livraison » envoyée à Stripe)
    @Test
    void fCreate_livraisonOfferteDes50Euros() {
        CreatedOrder objHome = objOrderService.fCreateOrder(fRequest("STRIPE", "HOME", null, "1000", objHalf, 2), null);
        CreatedOrder objRelayOrder = objOrderService.fCreateOrder(
                fRequest("STRIPE", "RELAY", objRelay.getId(), "1000", objHalf, 2), null);

        for (CreatedOrder objCreated : List.of(objHome, objRelayOrder)) {
            Order objOrder = objOrderRepository.findById(objCreated.orderId()).orElseThrow();
            assertEquals(0, BigDecimal.ZERO.compareTo(objOrder.getShippingCost()));
            assertEquals(0, new BigDecimal("50.00").compareTo(objOrder.getTotalAmount()));
        }
        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<PaymentGateway.CheckoutLine>> objLines = ArgumentCaptor.forClass(List.class);
        verify(objGateway).fCreateCheckoutSession(eq(objHome.orderId()), anyString(), objLines.capture(), anyString(), anyString());
        assertEquals(1, objLines.getValue().size());
    }

    // fCreate_livraisonPayanteJusteEnDessousDe50Euros : 49,99 € d'articles
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US11 (49,99 € paie encore la livraison)
    @Test
    void fCreate_livraisonPayanteJusteEnDessousDe50Euros() {
        CreatedOrder objCreated = objOrderService.fCreateOrder(fRequest("STRIPE", "HOME", null, "1000", objJustBelow, 1), null);
        Order objOrder = objOrderRepository.findById(objCreated.orderId()).orElseThrow();
        assertEquals(0, new BigDecimal("4.95").compareTo(objOrder.getShippingCost()));
        assertEquals(0, new BigDecimal("54.94").compareTo(objOrder.getTotalAmount()));
    }

    // fCreate_refuseUnCodePostalNonBelge : code postal étranger
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US11 (Belgique uniquement, vérifié côté serveur, aucune commande créée)
    @Test
    void fCreate_refuseUnCodePostalNonBelge() {
        long lngBefore = objOrderRepository.count();
        FieldErrorException objError = assertThrows(FieldErrorException.class, () ->
                objOrderService.fCreateOrder(fRequest("STRIPE", "HOME", null, "75008", objCheap, 1), null));
        assertEquals("postalCode", objError.fGetField());
        assertEquals(lngBefore, objOrderRepository.count());
    }

    // fCreate_refuseUnPointRelaisInconnuOuAbsent : point relais invalide
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US11 (le point relais doit exister)
    @Test
    void fCreate_refuseUnPointRelaisInconnuOuAbsent() {
        FieldErrorException objUnknown = assertThrows(FieldErrorException.class, () ->
                objOrderService.fCreateOrder(fRequest("STRIPE", "RELAY", 999999L, "1000", objCheap, 1), null));
        assertEquals("relayPointId", objUnknown.fGetField());
        FieldErrorException objMissing = assertThrows(FieldErrorException.class, () ->
                objOrderService.fCreateOrder(fRequest("STRIPE", "RELAY", null, "1000", objCheap, 1), null));
        assertEquals("relayPointId", objMissing.fGetField());
    }

    // fCreate_refuseUnModeDeLivraisonInconnu : mode absent ou inconnu
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : le mode de livraison est obligatoire
    @Test
    void fCreate_refuseUnModeDeLivraisonInconnu() {
        FieldErrorException objError = assertThrows(FieldErrorException.class, () ->
                objOrderService.fCreateOrder(fRequest("STRIPE", "DRONE", null, "1000", objCheap, 1), null));
        assertEquals("shippingMethod", objError.fGetField());
        assertThrows(FieldErrorException.class, () ->
                objOrderService.fCreateOrder(fRequest("STRIPE", null, null, "1000", objCheap, 1), null));
    }

    // fCreate_paysafecardUtiliseLeMemeTotal : Paysafecard avec livraison
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US11 (même total que Stripe) et la livraison posée au paiement :
    //            statut PREPARATION, numéro de suivi, date estimée hors week-end
    @Test
    void fCreate_paysafecardUtiliseLeMemeTotalEtPoseLaLivraison() {
        CreatedOrder objCreated = objOrderService.fCreateOrder(
                fRequest("PAYSAFECARD", "RELAY", objRelay.getId(), "1000", objCheap, 1), null);

        Order objOrder = objOrderRepository.findById(objCreated.orderId()).orElseThrow();
        assertEquals(Order.STR_PAID, objOrder.getStatus());
        assertEquals(0, new BigDecimal("23.95").compareTo(objOrder.getTotalAmount()));
        assertEquals(Order.STR_PREPARATION, objOrder.getDeliveryStatus());
        assertTrue(objOrder.getTrackingNumber().matches("^SERA-[A-HJ-NP-Z2-9]{12}$"));
        LocalDate dtLatest = objOrder.getEstimatedDeliveryDate();
        assertNotNull(dtLatest);
        assertNotEquals(DayOfWeek.SATURDAY, dtLatest.getDayOfWeek());
        assertNotEquals(DayOfWeek.SUNDAY, dtLatest.getDayOfWeek());
        assertTrue(dtLatest.isAfter(LocalDate.now()));

        OrderView objView = objOrderService.fGetOrder(objCreated.orderId(), objCreated.accessToken());
        assertEquals("Point relais", objView.shippingMethodLabel());
        assertEquals("Librairie Test", objView.relayPoint().name());
        assertEquals(dtLatest, objView.estimatedDeliveryTo());
        assertTrue(objView.estimatedDeliveryFrom().isBefore(objView.estimatedDeliveryTo()));
        assertEquals(0, new BigDecimal("3.95").compareTo(objView.shipping()));
        assertEquals(0, new BigDecimal("20.00").compareTo(objView.subtotal()));
        assertEquals(objOrder.getTrackingNumber(), objView.trackingNumber());
        assertEquals("PREPARATION", objView.deliveryStatus());
    }

    // fCreate_numerosDeSuiviUniques : plusieurs commandes payées
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US11 (numéros de suivi tous différents)
    @Test
    void fCreate_numerosDeSuiviUniques() {
        Set<String> objNumbers = new HashSet<>();
        for (int intIndex = 0; intIndex < 10; intIndex++) {
            CreatedOrder objCreated = objOrderService.fCreateOrder(
                    fRequest("PAYSAFECARD", "HOME", null, "1000", objCheap, 1), null);
            objNumbers.add(objOrderRepository.findById(objCreated.orderId()).orElseThrow().getTrackingNumber());
        }
        assertEquals(10, objNumbers.size());
    }

    // fGetOrder_commandeEnAttenteSansSuiviNiDate : paiement Stripe non encore confirmé
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US11 (numéro de suivi et date seulement pour une commande payée)
    @Test
    void fGetOrder_commandeEnAttenteSansSuiviNiDate() {
        CreatedOrder objCreated = objOrderService.fCreateOrder(fRequest("STRIPE", "HOME", null, "1000", objCheap, 1), null);
        when(objGateway.fRetrieveSession("cs_test_livraison")).thenReturn(new PaymentGateway.SessionStatus(
                "cs_test_livraison", false, false, false, 2495, "eur", String.valueOf(objCreated.orderId()), "", null));

        OrderView objView = objOrderService.fGetOrder(objCreated.orderId(), objCreated.accessToken());
        assertNull(objView.trackingNumber());
        assertNull(objView.deliveryStatus());
        assertNull(objView.estimatedDeliveryTo());
    }

    // fGetOrder_paiementStripeConfirme_poseLaLivraison : paiement Stripe vérifié avec les frais
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US11 (le montant Stripe attendu inclut la livraison, la livraison démarre au paiement)
    @Test
    void fGetOrder_paiementStripeConfirme_poseLaLivraison() {
        CreatedOrder objCreated = objOrderService.fCreateOrder(fRequest("STRIPE", "HOME", null, "1000", objCheap, 1), null);
        when(objGateway.fRetrieveSession("cs_test_livraison")).thenReturn(new PaymentGateway.SessionStatus(
                "cs_test_livraison", true, true, false, 2495, "eur", String.valueOf(objCreated.orderId()),
                "CARD_CREDIT", "pi_test_livraison"));

        OrderView objView = objOrderService.fGetOrder(objCreated.orderId(), objCreated.accessToken());
        assertEquals("PAID", objView.paymentState());
        assertEquals("PREPARATION", objView.deliveryStatus());
        assertNotNull(objView.trackingNumber());
    }

    // fUpdateDeliveryStatus_faitAvancerLeStatut : méthode du futur gestionnaire (US13)
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : PREPARATION puis SHIPPED puis DELIVERED ; pas de saut, pas de retour, pas sur une commande non payée
    @Test
    void fUpdateDeliveryStatus_faitAvancerLeStatut() {
        CreatedOrder objCreated = objOrderService.fCreateOrder(fRequest("PAYSAFECARD", "HOME", null, "1000", objCheap, 1), null);
        Long lngId = objCreated.orderId();

        assertThrows(ResponseStatusException.class, () -> objOrderService.fUpdateDeliveryStatus(lngId, "DELIVERED"));
        objOrderService.fUpdateDeliveryStatus(lngId, "SHIPPED");
        assertEquals("SHIPPED", objOrderRepository.findById(lngId).orElseThrow().getDeliveryStatus());
        assertThrows(ResponseStatusException.class, () -> objOrderService.fUpdateDeliveryStatus(lngId, "PREPARATION"));
        objOrderService.fUpdateDeliveryStatus(lngId, "DELIVERED");
        assertEquals("DELIVERED", objOrderRepository.findById(lngId).orElseThrow().getDeliveryStatus());

        CreatedOrder objPending = objOrderService.fCreateOrder(fRequest("STRIPE", "HOME", null, "1000", objCheap, 1), null);
        ResponseStatusException objError = assertThrows(ResponseStatusException.class,
                () -> objOrderService.fUpdateDeliveryStatus(objPending.orderId(), "SHIPPED"));
        assertEquals(HttpStatus.CONFLICT, objError.getStatusCode());
        assertThrows(ResponseStatusException.class, () -> objOrderService.fUpdateDeliveryStatus(999999L, "SHIPPED"));
    }

    // fListOrdersOf_neListeQueLesCommandesDuMembre : Mes commandes
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US11 (commandes du membre, plus récente d'abord, sans celles des autres ni les annulées)
    @Test
    void fListOrdersOf_neListeQueLesCommandesDuMembre() {
        User objMember = fCreateUser("membre-livraison@exemple.be");
        User objOther = fCreateUser("autre-livraison@exemple.be");

        CreatedOrder objFirst = objOrderService.fCreateOrder(fRequest("PAYSAFECARD", "HOME", null, "1000", objCheap, 1), objMember.getId());
        CreatedOrder objSecond = objOrderService.fCreateOrder(fRequest("STRIPE", "HOME", null, "1000", objCheap, 1), objMember.getId());
        objOrderService.fCreateOrder(fRequest("PAYSAFECARD", "HOME", null, "1000", objCheap, 1), objOther.getId());
        objOrderService.fCreateOrder(fRequest("PAYSAFECARD", "HOME", null, "1000", objCheap, 1), null);
        Order objCancelled = objOrderRepository.findById(objSecond.orderId()).orElseThrow();

        List<OrderSummary> tbOrders = objOrderService.fListOrdersOf(objMember.getId());
        assertEquals(2, tbOrders.size());
        assertEquals(objFirst.orderId(), tbOrders.stream().filter((objOrder) -> objOrder.deliveryStatus() != null).findFirst().orElseThrow().id());
        OrderSummary objPaid = tbOrders.stream().filter((objOrder) -> objOrder.id().equals(objFirst.orderId())).findFirst().orElseThrow();
        assertEquals("PAID", objPaid.paymentState());
        assertEquals("PREPARATION", objPaid.deliveryStatus());
        assertNotNull(objPaid.trackingNumber());

        objCancelled.setStatus(Order.STR_CANCELLED);
        objOrderRepository.saveAndFlush(objCancelled);
        assertEquals(1, objOrderService.fListOrdersOf(objMember.getId()).size());
    }

    // fCreateUser : crée un membre
    // Reçoit : strEmail
    // Renvoie : le membre enregistré
    // Pourquoi : tester « Mes commandes »
    private User fCreateUser(String strEmail) {
        User objUser = new User();
        objUser.setFirstName("Camille");
        objUser.setLastName("Martin");
        objUser.setEmail(strEmail);
        objUser.setAddress("Rue Neuve 20");
        objUser.setPostalCode("1000");
        objUser.setCity("Bruxelles");
        objUser.setPasswordHash("hash");
        return objUserRepository.save(objUser);
    }
}
