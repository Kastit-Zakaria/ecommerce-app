package com.ecommerce.backend.repository;

import com.ecommerce.backend.entity.RelayPoint;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface RelayPointRepository extends JpaRepository<RelayPoint, Long> {

    // findAllByOrderByCityAscNameAsc : requête déduite du nom par Spring Data (nom imposé, ne pas renommer)
    // Reçoit : rien
    // Renvoie : tous les points relais, triés par ville puis par nom
    // Pourquoi : afficher la liste dans un ordre stable
    List<RelayPoint> findAllByOrderByCityAscNameAsc();
}
