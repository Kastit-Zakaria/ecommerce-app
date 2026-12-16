package com.ecommerce.backend.service;

import com.ecommerce.backend.entity.RelayPoint;
import com.ecommerce.backend.repository.OrderRepository;
import com.ecommerce.backend.repository.RelayPointRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

@Service
public class ShippingService {

    // Livraison offerte dès ce montant d'articles (règle annoncée dans le bandeau du site), pour les deux modes
    public static final BigDecimal BD_FREE_SHIPPING_THRESHOLD = new BigDecimal("50.00");

    // Code postal belge : 4 chiffres, de 1000 à 9999
    private static final Pattern OBJ_BELGIAN_POSTAL_CODE = Pattern.compile("^[1-9][0-9]{3}$");

    // Alphabet des numéros de suivi : sans caractères ambigus (0, O, 1, I)
    private static final String STR_TRACKING_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final int INT_TRACKING_LENGTH = 12;
    private static final SecureRandom OBJ_RANDOM = new SecureRandom();

    // ShippingOption : un mode de livraison tel que le front l'affiche
    public record ShippingOption(String code, String label, BigDecimal price, int minDays, int maxDays) {
    }

    // ShippingOptions : les modes proposés et le seuil de livraison offerte
    public record ShippingOptions(List<ShippingOption> methods, BigDecimal freeThreshold) {
    }

    private final RelayPointRepository objRelayPointRepository;
    private final OrderRepository objOrderRepository;

    // ShippingService : constructeur (nom imposé par Java), Spring injecte les repositories
    // Reçoit : objRelayPointRepository, objOrderRepository
    // Renvoie : rien
    // Pourquoi : lire les points relais et vérifier l'unicité des numéros de suivi
    public ShippingService(RelayPointRepository objRelayPointRepository, OrderRepository objOrderRepository) {
        this.objRelayPointRepository = objRelayPointRepository;
        this.objOrderRepository = objOrderRepository;
    }

    // fGetOptions : liste les modes de livraison
    // Reçoit : rien
    // Renvoie : les modes (code, libellé, prix, délais) et le seuil de gratuité
    // Pourquoi : le front affiche ces valeurs au lieu de les recopier ; le serveur reste seul juge du montant
    public ShippingOptions fGetOptions() {
        List<ShippingOption> tbMethods = new ArrayList<>();
        for (DeliveryMethod objMethod : DeliveryMethod.values()) {
            tbMethods.add(new ShippingOption(objMethod.name(), objMethod.fGetLabel(), objMethod.fGetPrice(),
                    objMethod.fGetMinDays(), objMethod.fGetMaxDays()));
        }
        return new ShippingOptions(tbMethods, BD_FREE_SHIPPING_THRESHOLD);
    }

    // fGetRelayPoints : liste les points relais
    // Reçoit : rien
    // Renvoie : tous les points relais, triés par ville puis par nom
    // Pourquoi : permettre à l'acheteur d'en choisir un
    public List<RelayPoint> fGetRelayPoints() {
        return objRelayPointRepository.findAllByOrderByCityAscNameAsc();
    }

    // fComputeCost : calcule les frais de livraison d'une commande
    // Reçoit : objMethod (mode choisi), bdSubtotal (total des articles, prix relus en base)
    // Renvoie : 0 si les articles atteignent 50,00 € (inclus), sinon le tarif du mode
    // Pourquoi : un seul endroit pour la règle ; jamais calculé à partir d'un montant envoyé par le navigateur
    public BigDecimal fComputeCost(DeliveryMethod objMethod, BigDecimal bdSubtotal) {
        if (bdSubtotal.compareTo(BD_FREE_SHIPPING_THRESHOLD) >= 0) {
            return BigDecimal.ZERO.setScale(2);
        }
        return objMethod.fGetPrice();
    }

    // fParseMethod : traduit le code reçu du navigateur en mode de livraison
    // Reçoit : strCode (HOME ou RELAY)
    // Renvoie : le mode ; erreur 400 sur le champ shippingMethod si le code est inconnu
    // Pourquoi : refuser tout mode non prévu
    public DeliveryMethod fParseMethod(String strCode) {
        for (DeliveryMethod objMethod : DeliveryMethod.values()) {
            if (objMethod.name().equals(strCode)) {
                return objMethod;
            }
        }
        throw new FieldErrorException(HttpStatus.BAD_REQUEST, "Choisissez un mode de livraison.", "shippingMethod");
    }

    // fCheckBelgianPostalCode : vérifie que le code postal est belge
    // Reçoit : strPostalCode (déjà débarrassé de ses espaces)
    // Renvoie : rien ; erreur 400 sur le champ postalCode sinon
    // Pourquoi : la livraison n'est assurée qu'en Belgique
    public void fCheckBelgianPostalCode(String strPostalCode) {
        if (!OBJ_BELGIAN_POSTAL_CODE.matcher(strPostalCode).matches()) {
            throw new FieldErrorException(HttpStatus.BAD_REQUEST,
                    "La livraison n'est assurée qu'en Belgique : saisissez un code postal belge à 4 chiffres.", "postalCode");
        }
    }

    // fFindRelayPoint : retrouve le point relais choisi
    // Reçoit : lngRelayPointId (identifiant envoyé par le navigateur)
    // Renvoie : le point relais ; erreur 400 sur le champ relayPointId s'il est absent ou inconnu
    // Pourquoi : une livraison en point relais exige un point existant
    public RelayPoint fFindRelayPoint(Long lngRelayPointId) {
        if (lngRelayPointId == null) {
            throw new FieldErrorException(HttpStatus.BAD_REQUEST, "Choisissez un point relais.", "relayPointId");
        }
        return objRelayPointRepository.findById(lngRelayPointId).orElseThrow(() ->
                new FieldErrorException(HttpStatus.BAD_REQUEST, "Ce point relais n'existe pas.", "relayPointId"));
    }

    // fAddBusinessDays : ajoute (ou retire) des jours ouvrables à une date
    // Reçoit : dtStart (date de départ), intDays (nombre de jours ouvrables, négatif pour reculer)
    // Renvoie : la date obtenue, en sautant les samedis et dimanches (les jours fériés ne sont pas exclus)
    // Pourquoi : estimer la livraison hors week-end
    public LocalDate fAddBusinessDays(LocalDate dtStart, int intDays) {
        int intStep = 1;
        if (intDays < 0) {
            intStep = -1;
        }
        LocalDate dtDate = dtStart;
        int intRemaining = Math.abs(intDays);
        while (intRemaining > 0) {
            dtDate = dtDate.plusDays(intStep);
            if (dtDate.getDayOfWeek() != DayOfWeek.SATURDAY && dtDate.getDayOfWeek() != DayOfWeek.SUNDAY) {
                intRemaining--;
            }
        }
        return dtDate;
    }

    // fLatestDeliveryDate : date de livraison la plus tardive
    // Reçoit : objMethod (mode choisi), dtPayment (date du paiement)
    // Renvoie : la date de paiement plus le délai maximum du mode, en jours ouvrables
    // Pourquoi : c'est la date enregistrée avec la commande
    public LocalDate fLatestDeliveryDate(DeliveryMethod objMethod, LocalDate dtPayment) {
        return fAddBusinessDays(dtPayment, objMethod.fGetMaxDays());
    }

    // fEarliestDeliveryDate : date de livraison la plus proche, retrouvée depuis la date la plus tardive
    // Reçoit : objMethod (mode choisi), dtLatest (date enregistrée avec la commande)
    // Renvoie : la date la plus tardive reculée de l'écart entre délai maximum et minimum, en jours ouvrables
    // Pourquoi : afficher « livraison prévue entre le … et le … » sans stocker deux dates
    public LocalDate fEarliestDeliveryDate(DeliveryMethod objMethod, LocalDate dtLatest) {
        return fAddBusinessDays(dtLatest, -(objMethod.fGetMaxDays() - objMethod.fGetMinDays()));
    }

    // fNewTrackingNumber : génère un numéro de suivi unique et non devinable
    // Reçoit : rien
    // Renvoie : « SERA- » suivi de 12 caractères tirés au hasard (SecureRandom), absent de la base
    // Pourquoi : permettre le suivi d'un colis sans qu'on puisse deviner le numéro d'une autre commande
    public String fNewTrackingNumber() {
        while (true) {
            StringBuilder objBuilder = new StringBuilder("SERA-");
            for (int intIndex = 0; intIndex < INT_TRACKING_LENGTH; intIndex++) {
                objBuilder.append(STR_TRACKING_ALPHABET.charAt(OBJ_RANDOM.nextInt(STR_TRACKING_ALPHABET.length())));
            }
            String strNumber = objBuilder.toString();
            if (!objOrderRepository.existsByTrackingNumber(strNumber)) {
                return strNumber;
            }
        }
    }

    // fCheckStatusChange : vérifie qu'un changement de statut de livraison est permis
    // Reçoit : strCurrent (statut actuel), strNew (statut demandé)
    // Renvoie : rien ; erreur 409 si le passage n'est pas PREPARATION vers SHIPPED ou SHIPPED vers DELIVERED
    // Pourquoi : le statut ne peut qu'avancer, une étape à la fois (utilisé par le gestionnaire, US13)
    public void fCheckStatusChange(String strCurrent, String strNew) {
        boolean blAllowed = false;
        if ("PREPARATION".equals(strCurrent) && "SHIPPED".equals(strNew)) {
            blAllowed = true;
        }
        if ("SHIPPED".equals(strCurrent) && "DELIVERED".equals(strNew)) {
            blAllowed = true;
        }
        if (!blAllowed) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ce changement de statut de livraison n'est pas permis.");
        }
    }
}
