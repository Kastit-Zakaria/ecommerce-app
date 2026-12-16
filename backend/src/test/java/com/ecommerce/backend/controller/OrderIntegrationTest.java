package com.ecommerce.backend.controller;

import com.ecommerce.backend.entity.Brand;
import com.ecommerce.backend.entity.Product;
import com.ecommerce.backend.entity.Size;
import com.ecommerce.backend.entity.User;
import com.ecommerce.backend.payment.PaymentGateway;
import com.ecommerce.backend.repository.BrandRepository;
import com.ecommerce.backend.repository.OrderRepository;
import com.ecommerce.backend.repository.ProductRepository;
import com.ecommerce.backend.repository.SizeRepository;
import com.ecommerce.backend.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// Tests d'intégration de /api/orders (base H2, Stripe simulé : aucun appel réseau)
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class OrderIntegrationTest {

    @Autowired private MockMvc objMockMvc;
    @Autowired private ProductRepository objProductRepository;
    @Autowired private BrandRepository objBrandRepository;
    @Autowired private SizeRepository objSizeRepository;
    @Autowired private UserRepository objUserRepository;
    @Autowired private OrderRepository objOrderRepository;

    @Autowired private com.ecommerce.backend.repository.RelayPointRepository objRelayPointRepository;

    @MockitoBean private PaymentGateway objGateway;

    private Product objProduct;
    private Size objSize;

    // fSetUp : insère un produit de test et prépare Stripe simulé
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : disposer d'un produit en stock ; annulé après chaque test
    @BeforeEach
    void fSetUp() {
        Brand objBrand = new Brand();
        objBrand.setName("Marque API Commande");
        objBrand = objBrandRepository.save(objBrand);
        objSize = new Size();
        objSize.setLabel("TS");
        objSize.setSortOrder(3);
        objSize = objSizeRepository.save(objSize);
        objProduct = new Product();
        objProduct.setName("Chemise");
        objProduct.setPrice(new BigDecimal("50.00"));
        objProduct.setStock(4);
        objProduct.setBrand(objBrand);
        objProduct.setSizes(new ArrayList<>(List.of(objSize)));
        objProduct = objProductRepository.save(objProduct);

        when(objGateway.fCreateCheckoutSession(anyLong(), anyString(), anyList(), anyString(), anyString()))
                .thenReturn(new PaymentGateway.CheckoutSession("cs_test_api", "https://checkout.stripe.test/api"));
    }

    // fBody : fabrique le corps JSON d'une commande
    // Reçoit : strMethod, intQuantity
    // Renvoie : le JSON ; un prix « 0.01 » est glissé dans la ligne : le serveur doit l'ignorer
    // Pourquoi : vérifier que le prix du navigateur n'est jamais utilisé
    private String fBody(String strMethod, int intQuantity) {
        return "{\"email\":\"invite@exemple.be\",\"fullName\":\"Camille Martin\",\"address\":\"Rue Neuve 20\","
                + "\"postalCode\":\"1000\",\"city\":\"Bruxelles\",\"paymentMethod\":\"" + strMethod + "\",\"shippingMethod\":\"HOME\","
                + "\"items\":[{\"productId\":" + objProduct.getId() + ",\"sizeId\":" + objSize.getId()
                + ",\"quantity\":" + intQuantity + ",\"price\":0.01}]}";
    }

    // fPostOrder_sansCompte_renvoieLAdresseStripe : commande d'un visiteur
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US5/US10 (commande sans compte, prix relu en base)
    @Test
    void fPostOrder_sansCompte_renvoieLAdresseStripe() throws Exception {
        objMockMvc.perform(post("/api/orders")
                        .header("Origin", "http://localhost:5173")
                        .contentType(MediaType.APPLICATION_JSON).content(fBody("STRIPE", 2)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.redirectUrl").value("https://checkout.stripe.test/api"))
                .andExpect(jsonPath("$.status").value("PENDING"));
        assertEquals(0, new BigDecimal("100.00").compareTo(objOrderRepository.findAll().get(0).getTotalAmount()));
    }

    // fPostOrder_membreConnecte_rattacheLaCommande : commande d'un membre connecté
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : la session détermine le membre, jamais le corps de la requête
    @Test
    void fPostOrder_membreConnecte_rattacheLaCommande() throws Exception {
        User objUser = new User();
        objUser.setFirstName("Camille");
        objUser.setLastName("Martin");
        objUser.setEmail("membre-api-commande@exemple.be");
        objUser.setAddress("Rue Neuve 20");
        objUser.setPostalCode("1000");
        objUser.setCity("Bruxelles");
        objUser.setPasswordHash("hash");
        objUser = objUserRepository.save(objUser);
        MockHttpSession objSession = new MockHttpSession();
        objSession.setAttribute("userId", objUser.getId());

        objMockMvc.perform(post("/api/orders").session(objSession)
                        .contentType(MediaType.APPLICATION_JSON).content(fBody("STRIPE", 1)))
                .andExpect(status().isCreated());
        assertEquals(objUser.getId(), objOrderRepository.findAll().get(0).getUser().getId());
    }

    // fPostOrder_erreurs_renvoientUnMessageEtUnChamp : refus de saisie et de stock
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : le front affiche le message et place le focus sur le champ désigné
    @Test
    void fPostOrder_erreurs_renvoientUnMessageEtUnChamp() throws Exception {
        objMockMvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(fBody("STRIPE", 5)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("Stock insuffisant pour « Chemise »."));
        objMockMvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON)
                        .content(fBody("STRIPE", 1).replace("invite@exemple.be", "")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.field").value("email"));
        objMockMvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"a@b.be\",\"fullName\":\"A\",\"address\":\"B\",\"postalCode\":\"1000\","
                                + "\"city\":\"C\",\"paymentMethod\":\"STRIPE\",\"shippingMethod\":\"HOME\",\"items\":[]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Votre panier est vide."));
    }

    // fPostOrder_origineEtrangere_estRefusee : requête d'un autre site
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : protéger la création de commande liée à une session
    @Test
    void fPostOrder_origineEtrangere_estRefusee() throws Exception {
        objMockMvc.perform(post("/api/orders").header("Origin", "http://autre-site.test")
                        .contentType(MediaType.APPLICATION_JSON).content(fBody("STRIPE", 1)))
                .andExpect(status().isForbidden());
    }

    // fGetOrder_avecLeJeton_renvoieLaCommandePayee : Paysafecard puis lecture
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US10 (confirmation lisible avec le jeton, refusée sans)
    @Test
    void fGetOrder_avecLeJeton_renvoieLaCommandePayee() throws Exception {
        MvcResult objResult = objMockMvc.perform(post("/api/orders")
                        .contentType(MediaType.APPLICATION_JSON).content(fBody("PAYSAFECARD", 1)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PAID"))
                .andReturn();
        String strBody = objResult.getResponse().getContentAsString();
        String strId = strBody.replaceAll(".*\"orderId\":(\\d+).*", "$1");
        String strToken = strBody.replaceAll(".*\"accessToken\":\"([0-9a-f]+)\".*", "$1");

        objMockMvc.perform(get("/api/orders/" + strId).param("token", strToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentState").value("PAID"))
                .andExpect(jsonPath("$.paymentMethod").value("PAYSAFECARD"))
                .andExpect(jsonPath("$.items[0].sizeLabel").value("TS"))
                .andExpect(jsonPath("$.accessToken").doesNotExist());
        objMockMvc.perform(get("/api/orders/" + strId)).andExpect(status().isNotFound());
        objMockMvc.perform(get("/api/orders/" + strId).param("token", "faux")).andExpect(status().isNotFound());
    }

    // fGetShippingMethods_renvoieLesModesEtLeSeuil : modes de livraison publics
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : le front affiche les prix et délais envoyés par le serveur
    @Test
    void fGetShippingMethods_renvoieLesModesEtLeSeuil() throws Exception {
        objMockMvc.perform(get("/api/shipping-methods"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.methods[0].code").value("HOME"))
                .andExpect(jsonPath("$.methods[0].price").value(4.95))
                .andExpect(jsonPath("$.methods[1].code").value("RELAY"))
                .andExpect(jsonPath("$.methods[1].maxDays").value(5))
                .andExpect(jsonPath("$.freeThreshold").value(50.0));
    }

    // fGetRelayPoints_renvoieLaListe : points relais publics
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : permettre de choisir un point relais
    @Test
    void fGetRelayPoints_renvoieLaListe() throws Exception {
        com.ecommerce.backend.entity.RelayPoint objRelay = new com.ecommerce.backend.entity.RelayPoint();
        objRelay.setName("Relais API");
        objRelay.setAddress("Rue de l'API 1");
        objRelay.setPostalCode("5000");
        objRelay.setCity("Namur");
        objRelayPointRepository.save(objRelay);
        objMockMvc.perform(get("/api/relay-points"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("Relais API"))
                .andExpect(jsonPath("$[0].city").value("Namur"));
    }

    // fMine_demandeUneSessionEtListeLesCommandesDuMembre : Mes commandes
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : 401 sans session ; avec session, uniquement les commandes du membre, sans jeton d'accès
    @Test
    void fMine_demandeUneSessionEtListeLesCommandesDuMembre() throws Exception {
        objMockMvc.perform(get("/api/orders/mine")).andExpect(status().isUnauthorized());

        User objUser = new User();
        objUser.setFirstName("Camille");
        objUser.setLastName("Martin");
        objUser.setEmail("mine-api@exemple.be");
        objUser.setAddress("Rue Neuve 20");
        objUser.setPostalCode("1000");
        objUser.setCity("Bruxelles");
        objUser.setPasswordHash("hash");
        objUser = objUserRepository.save(objUser);
        MockHttpSession objSession = new MockHttpSession();
        objSession.setAttribute("userId", objUser.getId());

        objMockMvc.perform(post("/api/orders").session(objSession)
                        .contentType(MediaType.APPLICATION_JSON).content(fBody("PAYSAFECARD", 1)))
                .andExpect(status().isCreated());
        objMockMvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(fBody("PAYSAFECARD", 1)))
                .andExpect(status().isCreated());

        objMockMvc.perform(get("/api/orders/mine").session(objSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].paymentState").value("PAID"))
                .andExpect(jsonPath("$[0].deliveryStatus").value("PREPARATION"))
                .andExpect(jsonPath("$[0].trackingNumber").isNotEmpty())
                .andExpect(jsonPath("$[0].accessToken").doesNotExist());
    }
}
