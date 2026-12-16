package com.ecommerce.backend.payment;

import com.stripe.model.Customer;
import com.stripe.model.CustomerCollection;
import com.stripe.model.checkout.Session;
import com.stripe.net.RequestOptions;
import com.stripe.param.CustomerCreateParams;
import com.stripe.param.CustomerListParams;
import com.stripe.param.checkout.SessionCreateParams;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.MockedStatic;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockStatic;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.when;

// Tests de la passerelle Stripe : les appels statiques de la bibliothèque Stripe sont simulés, aucun appel réseau
class StripePaymentGatewayTest {

    private static final String STR_FAKE_KEY = "sk_test_cle_de_forme_uniquement";

    // fSessionMock : fabrique une session Stripe simulée
    // Reçoit : rien
    // Renvoie : la session simulée (identifiant et adresse de paiement)
    // Pourquoi : ne jamais appeler Stripe dans les tests
    private Session fSessionMock() {
        Session objSession = mock(Session.class);
        when(objSession.getId()).thenReturn("cs_test_simule");
        when(objSession.getUrl()).thenReturn("https://checkout.stripe.test/simule");
        return objSession;
    }

    // fCreateSession_creeUnClientStripePourUnInvite : aucun client n'existe pour cet e-mail
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US10 (un client Stripe est créé à partir de l'e-mail pour proposer le virement aux invités)
    @Test
    void fCreateSession_creeUnClientStripePourUnInvite() throws Exception {
        CustomerCollection objEmpty = mock(CustomerCollection.class);
        when(objEmpty.getData()).thenReturn(List.of());
        Customer objNew = mock(Customer.class);
        when(objNew.getId()).thenReturn("cus_test_nouveau");

        Session objSessionMock = fSessionMock();
        try (MockedStatic<Customer> objCustomers = mockStatic(Customer.class);
             MockedStatic<Session> objSessions = mockStatic(Session.class)) {
            objCustomers.when(() -> Customer.list(any(CustomerListParams.class), any(RequestOptions.class))).thenReturn(objEmpty);
            objCustomers.when(() -> Customer.create(any(CustomerCreateParams.class), any(RequestOptions.class))).thenReturn(objNew);
            objSessions.when(() -> Session.create(any(SessionCreateParams.class), any(RequestOptions.class))).thenReturn(objSessionMock);

            PaymentGateway.CheckoutSession objResult = new StripePaymentGateway(STR_FAKE_KEY).fCreateCheckoutSession(
                    12L, "invite@exemple.be", List.of(new PaymentGateway.CheckoutLine("Polo", 6490, 2)),
                    "http://localhost:5173/ok", "http://localhost:5173/panier?paiement=annule");

            assertEquals("https://checkout.stripe.test/simule", objResult.strUrl());

            ArgumentCaptor<CustomerCreateParams> objCreated = ArgumentCaptor.forClass(CustomerCreateParams.class);
            objCustomers.verify(() -> Customer.create(objCreated.capture(), any(RequestOptions.class)));
            assertEquals("invite@exemple.be", objCreated.getValue().getEmail());

            ArgumentCaptor<SessionCreateParams> objParams = ArgumentCaptor.forClass(SessionCreateParams.class);
            objSessions.verify(() -> Session.create(objParams.capture(), any(RequestOptions.class)));
            assertEquals("cus_test_nouveau", objParams.getValue().getCustomer());
            assertNull(objParams.getValue().getCustomerEmail());
            assertEquals("12", objParams.getValue().getClientReferenceId());
            // Seuls la carte, PayPal et le virement bancaire sont proposés : aucun autre moyen
            assertEquals(List.of(SessionCreateParams.AllowedPaymentMethodType.CARD, SessionCreateParams.AllowedPaymentMethodType.PAYPAL,
                    SessionCreateParams.AllowedPaymentMethodType.CUSTOMER_BALANCE), objParams.getValue().getAllowedPaymentMethodTypes());
            SessionCreateParams.PaymentMethodOptions.CustomerBalance objBalance =
                    objParams.getValue().getPaymentMethodOptions().getCustomerBalance();
            assertEquals(SessionCreateParams.PaymentMethodOptions.CustomerBalance.FundingType.BANK_TRANSFER, objBalance.getFundingType());
            assertEquals(SessionCreateParams.PaymentMethodOptions.CustomerBalance.BankTransfer.Type.EU_BANK_TRANSFER,
                    objBalance.getBankTransfer().getType());
            // Stripe refuse BE pour eu_bank_transfer : le pays utilisé est FR
            assertEquals("FR", objBalance.getBankTransfer().getEuBankTransfer().getCountry());
            assertEquals("FR", StripePaymentGateway.STR_EU_BANK_TRANSFER_COUNTRY);
            assertEquals(6490L, objParams.getValue().getLineItems().get(0).getPriceData().getUnitAmount());
        }
    }

    // fCreateSession_reutiliseLeClientStripeExistant : un client existe déjà pour cet e-mail
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : ne pas multiplier les clients Stripe pour un même e-mail
    @Test
    void fCreateSession_reutiliseLeClientStripeExistant() throws Exception {
        Customer objExisting = mock(Customer.class);
        when(objExisting.getId()).thenReturn("cus_test_existant");
        CustomerCollection objFound = mock(CustomerCollection.class);
        when(objFound.getData()).thenReturn(List.of(objExisting));

        Session objSessionMock = fSessionMock();
        try (MockedStatic<Customer> objCustomers = mockStatic(Customer.class);
             MockedStatic<Session> objSessions = mockStatic(Session.class)) {
            objCustomers.when(() -> Customer.list(any(CustomerListParams.class), any(RequestOptions.class))).thenReturn(objFound);
            objSessions.when(() -> Session.create(any(SessionCreateParams.class), any(RequestOptions.class))).thenReturn(objSessionMock);

            new StripePaymentGateway(STR_FAKE_KEY).fCreateCheckoutSession(
                    13L, "membre@exemple.be", List.of(new PaymentGateway.CheckoutLine("Jean", 7900, 1)),
                    "http://localhost:5173/ok", "http://localhost:5173/panier?paiement=annule");

            objCustomers.verify(() -> Customer.create(any(CustomerCreateParams.class), any(RequestOptions.class)), never());
            ArgumentCaptor<SessionCreateParams> objParams = ArgumentCaptor.forClass(SessionCreateParams.class);
            objSessions.verify(() -> Session.create(objParams.capture(), any(RequestOptions.class)));
            assertEquals("cus_test_existant", objParams.getValue().getCustomer());
        }
    }
}
