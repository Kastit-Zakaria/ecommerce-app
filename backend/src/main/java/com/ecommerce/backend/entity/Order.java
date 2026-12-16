package com.ecommerce.backend.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

// Commande : enregistrée avant le paiement (PENDING), passée à PAID après vérification auprès de Stripe
@Entity
@Table(name = "orders")
@Getter
@Setter
@NoArgsConstructor
public class Order {

    // Statuts possibles d'une commande
    public static final String STR_PENDING = "PENDING";
    public static final String STR_PAID = "PAID";
    public static final String STR_CANCELLED = "CANCELLED";
    public static final String STR_REFUND_REQUIRED = "REFUND_REQUIRED";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "status", nullable = false, length = 50)
    private String status = STR_PENDING;

    @Column(name = "total_amount", nullable = false, precision = 10, scale = 2)
    private BigDecimal totalAmount;

    @Column(name = "shipping_address", nullable = false, columnDefinition = "TEXT")
    private String shippingAddress;

    // Membre connecté au moment de la commande ; vide pour une commande sans compte
    @ManyToOne
    @JoinColumn(name = "user_id")
    private User user;

    @Column(name = "customer_email", nullable = false)
    private String customerEmail;

    @Column(name = "shipping_name", nullable = false, length = 200)
    private String shippingName;

    @Column(name = "stripe_session_id")
    private String stripeSessionId;

    // Jeton aléatoire : seul moyen d'ouvrir la commande d'un visiteur sans compte
    @Column(name = "access_token", nullable = false, unique = true, length = 64)
    private String accessToken;

    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<OrderItem> items = new ArrayList<>();
}
