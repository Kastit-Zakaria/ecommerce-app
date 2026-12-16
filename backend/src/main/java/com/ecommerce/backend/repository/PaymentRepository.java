package com.ecommerce.backend.repository;

import com.ecommerce.backend.entity.Payment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface PaymentRepository extends JpaRepository<Payment, Long> {

    // findByOrderId : requête déduite du nom par Spring Data (nom imposé, ne pas renommer)
    // Reçoit : lngOrderId, l'identifiant de la commande
    // Renvoie : le paiement de la commande, ou un Optional vide
    // Pourquoi : afficher le moyen de paiement sur la page de la commande
    Optional<Payment> findByOrderId(Long lngOrderId);
}
