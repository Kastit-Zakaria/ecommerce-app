package com.ecommerce.backend.service;

import com.ecommerce.backend.repository.OrderRepository;
import com.ecommerce.backend.repository.RelayPointRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

// Règles de livraison (US11) : frais, gratuité, code postal belge, jours ouvrables, numéro de suivi
@ExtendWith(MockitoExtension.class)
class ShippingServiceTest {

    @Mock private RelayPointRepository objRelayPointRepository;
    @Mock private OrderRepository objOrderRepository;

    private ShippingService objShippingService;

    // fSetUp : crée le service avec des repositories simulés
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : tester les règles sans base de données
    @BeforeEach
    void fSetUp() {
        objShippingService = new ShippingService(objRelayPointRepository, objOrderRepository);
    }

    // fComputeCost_appliqueLeTarifDuMode : articles sous 50 €
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US11 (4,95 € à domicile, 3,95 € en point relais)
    @Test
    void fComputeCost_appliqueLeTarifDuMode() {
        assertEquals(0, new BigDecimal("4.95").compareTo(objShippingService.fComputeCost(DeliveryMethod.HOME, new BigDecimal("20.00"))));
        assertEquals(0, new BigDecimal("3.95").compareTo(objShippingService.fComputeCost(DeliveryMethod.RELAY, new BigDecimal("20.00"))));
    }

    // fComputeCost_estGratuitDes50Euros : seuil de gratuité
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US11 (offerte dès 50 € pour les deux modes ; 49,99 € reste payant)
    @Test
    void fComputeCost_estGratuitDes50Euros() {
        for (DeliveryMethod objMethod : DeliveryMethod.values()) {
            assertEquals(0, BigDecimal.ZERO.compareTo(objShippingService.fComputeCost(objMethod, new BigDecimal("50.00"))));
            assertEquals(0, BigDecimal.ZERO.compareTo(objShippingService.fComputeCost(objMethod, new BigDecimal("180.00"))));
            assertEquals(0, objMethod.fGetPrice().compareTo(objShippingService.fComputeCost(objMethod, new BigDecimal("49.99"))));
        }
    }

    // fGetOptions_decritLesDeuxModes : modes renvoyés au front
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : le front affiche les prix et délais envoyés par le serveur
    @Test
    void fGetOptions_decritLesDeuxModes() {
        ShippingService.ShippingOptions objOptions = objShippingService.fGetOptions();
        assertEquals(2, objOptions.methods().size());
        assertEquals("HOME", objOptions.methods().get(0).code());
        assertEquals(2, objOptions.methods().get(0).minDays());
        assertEquals(4, objOptions.methods().get(0).maxDays());
        assertEquals("RELAY", objOptions.methods().get(1).code());
        assertEquals(3, objOptions.methods().get(1).minDays());
        assertEquals(5, objOptions.methods().get(1).maxDays());
        assertEquals(0, new BigDecimal("50.00").compareTo(objOptions.freeThreshold()));
    }

    // fCheckBelgianPostalCode_refuseUnCodeNonBelge : codes postaux
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US11 (Belgique uniquement : 4 chiffres, de 1000 à 9999)
    @Test
    void fCheckBelgianPostalCode_refuseUnCodeNonBelge() {
        objShippingService.fCheckBelgianPostalCode("1000");
        objShippingService.fCheckBelgianPostalCode("9999");
        for (String strCode : new String[]{"75008", "0999", "123", "B-1000", "10 00", "", "1000a"}) {
            FieldErrorException objError = assertThrows(FieldErrorException.class,
                    () -> objShippingService.fCheckBelgianPostalCode(strCode));
            assertEquals("postalCode", objError.fGetField());
            assertEquals(HttpStatus.BAD_REQUEST, objError.getStatusCode());
        }
    }

    // fParseMethod_refuseUnModeInconnu : mode de livraison
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : seuls HOME et RELAY existent
    @Test
    void fParseMethod_refuseUnModeInconnu() {
        assertEquals(DeliveryMethod.RELAY, objShippingService.fParseMethod("RELAY"));
        FieldErrorException objError = assertThrows(FieldErrorException.class, () -> objShippingService.fParseMethod("DRONE"));
        assertEquals("shippingMethod", objError.fGetField());
        assertThrows(FieldErrorException.class, () -> objShippingService.fParseMethod(null));
    }

    // fAddBusinessDays_sauteLesWeekEnds : jours ouvrables
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US11 (date estimée hors week-end)
    @Test
    void fAddBusinessDays_sauteLesWeekEnds() {
        // Vendredi 18 décembre 2026
        LocalDate dtFriday = LocalDate.of(2026, 12, 18);
        assertEquals(DayOfWeek.FRIDAY, dtFriday.getDayOfWeek());
        assertEquals(LocalDate.of(2026, 12, 21), objShippingService.fAddBusinessDays(dtFriday, 1));
        assertEquals(LocalDate.of(2026, 12, 24), objShippingService.fAddBusinessDays(dtFriday, 4));
        // Reculer de 2 jours ouvrables depuis le mardi 22 : lundi 21 puis vendredi 18
        assertEquals(LocalDate.of(2026, 12, 18), objShippingService.fAddBusinessDays(LocalDate.of(2026, 12, 22), -2));
    }

    // fAddBusinessDays_neTombeJamaisUnWeekEnd : toutes les dates de départ d'une quinzaine
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : la date estimée ne doit jamais être un samedi ou un dimanche
    @Test
    void fAddBusinessDays_neTombeJamaisUnWeekEnd() {
        LocalDate dtStart = LocalDate.of(2026, 12, 14);
        for (int intOffset = 0; intOffset < 14; intOffset++) {
            for (int intDays = 1; intDays <= 5; intDays++) {
                LocalDate dtResult = objShippingService.fAddBusinessDays(dtStart.plusDays(intOffset), intDays);
                assertNotEquals(DayOfWeek.SATURDAY, dtResult.getDayOfWeek());
                assertNotEquals(DayOfWeek.SUNDAY, dtResult.getDayOfWeek());
            }
        }
    }

    // fDeliveryDates_donnentLaFourchetteDuMode : paiement un vendredi
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US11 (date la plus tardive stockée, fourchette recalculée depuis le mode)
    @Test
    void fDeliveryDates_donnentLaFourchetteDuMode() {
        LocalDate dtPayment = LocalDate.of(2026, 12, 18);

        LocalDate dtHomeLatest = objShippingService.fLatestDeliveryDate(DeliveryMethod.HOME, dtPayment);
        assertEquals(LocalDate.of(2026, 12, 24), dtHomeLatest);
        assertEquals(LocalDate.of(2026, 12, 22), objShippingService.fEarliestDeliveryDate(DeliveryMethod.HOME, dtHomeLatest));

        LocalDate dtRelayLatest = objShippingService.fLatestDeliveryDate(DeliveryMethod.RELAY, dtPayment);
        assertEquals(LocalDate.of(2026, 12, 25), dtRelayLatest);
        assertEquals(LocalDate.of(2026, 12, 23), objShippingService.fEarliestDeliveryDate(DeliveryMethod.RELAY, dtRelayLatest));
    }

    // fNewTrackingNumber_estUniqueEtNonDevinable : numéros générés
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : valider US11 (numéro unique, format SERA- + 12 caractères aléatoires)
    @Test
    void fNewTrackingNumber_estUniqueEtNonDevinable() {
        when(objOrderRepository.existsByTrackingNumber(anyString())).thenReturn(false);
        Set<String> objNumbers = new HashSet<>();
        for (int intIndex = 0; intIndex < 2000; intIndex++) {
            String strNumber = objShippingService.fNewTrackingNumber();
            assertTrue(strNumber.matches("^SERA-[A-HJ-NP-Z2-9]{12}$"), strNumber);
            objNumbers.add(strNumber);
        }
        assertEquals(2000, objNumbers.size());
    }

    // fNewTrackingNumber_regenereEnCasDeCollision : numéro déjà pris
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : un numéro existant en base n'est jamais réutilisé
    @Test
    void fNewTrackingNumber_regenereEnCasDeCollision() {
        when(objOrderRepository.existsByTrackingNumber(anyString())).thenReturn(true, false);
        String strNumber = objShippingService.fNewTrackingNumber();
        verify(objOrderRepository, times(2)).existsByTrackingNumber(anyString());
        assertTrue(strNumber.startsWith("SERA-"));
    }

    // fCheckStatusChange_neLaisseAvancerQuUneEtapeALaFois : statuts de livraison
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : PREPARATION puis SHIPPED puis DELIVERED, sans retour ni saut
    @Test
    void fCheckStatusChange_neLaisseAvancerQuUneEtapeALaFois() {
        objShippingService.fCheckStatusChange("PREPARATION", "SHIPPED");
        objShippingService.fCheckStatusChange("SHIPPED", "DELIVERED");
        for (List<String> tbPair : List.of(List.of("PREPARATION", "DELIVERED"), List.of("SHIPPED", "PREPARATION"),
                List.of("DELIVERED", "SHIPPED"), List.of("DELIVERED", "DELIVERED"), List.of("PREPARATION", "PREPARATION"))) {
            ResponseStatusException objError = assertThrows(ResponseStatusException.class,
                    () -> objShippingService.fCheckStatusChange(tbPair.get(0), tbPair.get(1)));
            assertEquals(HttpStatus.CONFLICT, objError.getStatusCode());
        }
    }
}
