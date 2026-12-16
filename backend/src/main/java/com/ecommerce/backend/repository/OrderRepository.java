package com.ecommerce.backend.repository;

import com.ecommerce.backend.entity.Order;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface OrderRepository extends JpaRepository<Order, Long> {

    // fFindByIdForUpdate : relit une commande en la verrouillant jusqu'à la fin de la transaction
    // Reçoit : lngId, l'identifiant de la commande
    // Renvoie : la commande, ou un Optional vide
    // Pourquoi : deux consultations simultanées ne doivent pas valider deux fois le même paiement
    // findByUserIdAndStatusNotOrderByCreatedAtDesc : requête déduite du nom par Spring Data (nom imposé, ne pas renommer)
    // Reçoit : lngUserId (le membre), strStatus (statut à exclure)
    // Renvoie : les commandes du membre, de la plus récente à la plus ancienne, sans celles du statut exclu
    // Pourquoi : alimenter « Mes commandes » sans les commandes annulées
    List<Order> findByUserIdAndStatusNotOrderByCreatedAtDesc(Long lngUserId, String strStatus);

    // existsByTrackingNumber : requête déduite du nom par Spring Data (nom imposé, ne pas renommer)
    // Reçoit : strTrackingNumber
    // Renvoie : vrai si ce numéro de suivi existe déjà
    // Pourquoi : garantir l'unicité d'un numéro généré au hasard
    boolean existsByTrackingNumber(String strTrackingNumber);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select o from Order o where o.id = :lngId")
    Optional<Order> fFindByIdForUpdate(@Param("lngId") Long lngId);
}
