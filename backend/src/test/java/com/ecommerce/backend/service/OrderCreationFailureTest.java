package com.ecommerce.backend.service;

import com.ecommerce.backend.entity.Brand;
import com.ecommerce.backend.entity.Order;
import com.ecommerce.backend.entity.Product;
import com.ecommerce.backend.entity.Size;
import com.ecommerce.backend.payment.PaymentGateway;
import com.ecommerce.backend.repository.BrandRepository;
import com.ecommerce.backend.repository.OrderRepository;
import com.ecommerce.backend.repository.PaymentRepository;
import com.ecommerce.backend.repository.ProductRepository;
import com.ecommerce.backend.repository.SizeRepository;
import com.ecommerce.backend.service.OrderService.CheckoutRequest;
import com.ecommerce.backend.service.OrderService.OrderLineRequest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

// Échec de la création de la session Stripe : volontairement SANS transaction englobante dans le test,
// pour vérifier ce qui est réellement validé en base (les données sont nettoyées après chaque test)
@SpringBootTest
class OrderCreationFailureTest {

    @Autowired private OrderService objOrderService;
    @Autowired private OrderRepository objOrderRepository;
    @Autowired private PaymentRepository objPaymentRepository;
    @Autowired private ProductRepository objProductRepository;
    @Autowired private BrandRepository objBrandRepository;
    @Autowired private SizeRepository objSizeRepository;

    @MockitoBean private PaymentGateway objGateway;

    private Product objProduct;
    private Size objSize;

    // fSetUp : insère un produit de test (validé en base)
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : disposer d'un produit en stock pour commander
    @BeforeEach
    void fSetUp() {
        fCleanUp();
        Brand objBrand = new Brand();
        objBrand.setName("Marque Échec Stripe");
        objBrand = objBrandRepository.save(objBrand);
        objSize = new Size();
        objSize.setLabel("TX");
        objSize.setSortOrder(9);
        objSize = objSizeRepository.save(objSize);
        objProduct = new Product();
        objProduct.setName("Veste");
        objProduct.setPrice(new BigDecimal("120.00"));
        objProduct.setStock(3);
        objProduct.setBrand(objBrand);
        objProduct.setSizes(new ArrayList<>(List.of(objSize)));
        objProduct = objProductRepository.save(objProduct);
    }

    // fCleanUp : supprime les données validées par ce test
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : ne pas perturber les autres tests qui partagent la base H2
    @AfterEach
    void fCleanUp() {
        objPaymentRepository.deleteAll();
        objOrderRepository.deleteAll();
        objProductRepository.deleteAll();
        objSizeRepository.deleteAll();
        objBrandRepository.deleteAll();
    }

    // fCreate_echecDeStripe_annuleLaCommande : la création de la session Stripe échoue
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : aucune commande PENDING orpheline ne doit rester ; la commande est CANCELLED, le stock est intact
    @Test
    void fCreate_echecDeStripe_annuleLaCommande() {
        when(objGateway.fCreateCheckoutSession(anyLong(), anyString(), anyList(), anyString(), anyString()))
                .thenThrow(new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Le paiement en ligne est momentanément indisponible."));

        ResponseStatusException objError = assertThrows(ResponseStatusException.class, () ->
                objOrderService.fCreateOrder(new CheckoutRequest("client@exemple.be", "Camille Martin", "Rue Neuve 20",
                        "1000", "Bruxelles", "STRIPE", "HOME", null,
                        List.of(new OrderLineRequest(objProduct.getId(), objSize.getId(), 2))), null));

        assertEquals(HttpStatus.BAD_GATEWAY, objError.getStatusCode());
        List<Order> tbOrders = objOrderRepository.findAll();
        assertEquals(1, tbOrders.size());
        assertEquals(Order.STR_CANCELLED, tbOrders.get(0).getStatus());
        assertEquals(3, objProductRepository.findById(objProduct.getId()).orElseThrow().getStock());
        assertEquals(0, objPaymentRepository.count());
    }
}
