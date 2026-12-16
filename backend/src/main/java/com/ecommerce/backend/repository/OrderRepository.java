package com.ecommerce.backend.repository;

import com.ecommerce.backend.entity.Order;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface OrderRepository extends JpaRepository<Order, Long> {

    // fFindByIdForUpdate : relit une commande en la verrouillant jusqu'à la fin de la transaction
    // Reçoit : lngId, l'identifiant de la commande
    // Renvoie : la commande, ou un Optional vide
    // Pourquoi : deux consultations simultanées ne doivent pas valider deux fois le même paiement
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select o from Order o where o.id = :lngId")
    Optional<Order> fFindByIdForUpdate(@Param("lngId") Long lngId);
}
