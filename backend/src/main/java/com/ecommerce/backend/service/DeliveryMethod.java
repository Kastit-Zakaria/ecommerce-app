package com.ecommerce.backend.service;

import java.math.BigDecimal;

// Modes de livraison proposés (noms génériques, aucune marque de transporteur)
public enum DeliveryMethod {

    // Livraison à domicile : 4,95 €, 2 à 4 jours ouvrables
    HOME("Livraison à domicile", new BigDecimal("4.95"), 2, 4),
    // Point relais : 3,95 €, 3 à 5 jours ouvrables
    RELAY("Point relais", new BigDecimal("3.95"), 3, 5);

    private final String strLabel;
    private final BigDecimal bdPrice;
    private final int intMinDays;
    private final int intMaxDays;

    // DeliveryMethod : constructeur (nom imposé par Java)
    // Reçoit : strLabel (libellé affiché), bdPrice (frais), intMinDays et intMaxDays (délai en jours ouvrables)
    // Renvoie : rien
    // Pourquoi : garder le tarif et les délais d'un mode au même endroit
    DeliveryMethod(String strLabel, BigDecimal bdPrice, int intMinDays, int intMaxDays) {
        this.strLabel = strLabel;
        this.bdPrice = bdPrice;
        this.intMinDays = intMinDays;
        this.intMaxDays = intMaxDays;
    }

    public String fGetLabel() {
        return strLabel;
    }

    public BigDecimal fGetPrice() {
        return bdPrice;
    }

    public int fGetMinDays() {
        return intMinDays;
    }

    public int fGetMaxDays() {
        return intMaxDays;
    }
}
