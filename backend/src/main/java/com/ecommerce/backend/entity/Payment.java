package com.ecommerce.backend.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDateTime;

// Paiement d'une commande (un seul par commande) : jamais de données bancaires, seulement l'identifiant Stripe
@Entity
@Table(name = "payments")
@Getter
@Setter
@NoArgsConstructor
public class Payment {

    // Moyens de paiement enregistrés
    public static final String STR_CARD_CREDIT = "CARD_CREDIT";
    public static final String STR_CARD_DEBIT = "CARD_DEBIT";
    public static final String STR_PAYPAL = "PAYPAL";
    public static final String STR_SEPA_TRANSFER = "SEPA_TRANSFER";
    public static final String STR_PAYSAFECARD = "PAYSAFECARD";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(optional = false)
    @JoinColumn(name = "order_id", nullable = false, unique = true)
    private Order order;

    @Column(name = "payment_method", nullable = false, length = 30)
    private String paymentMethod;

    // Identifiant du paiement chez Stripe ; vide pour Paysafecard (paiement simulé)
    @Column(name = "stripe_id")
    private String stripeId;

    @Column(name = "amount", nullable = false, precision = 10, scale = 2)
    private BigDecimal amount;

    @Column(name = "status", nullable = false, length = 50)
    private String status;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;
}
