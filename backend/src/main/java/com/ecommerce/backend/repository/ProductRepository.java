package com.ecommerce.backend.repository;

import com.ecommerce.backend.entity.Product;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface ProductRepository extends JpaRepository<Product, Long> {

    // findByCategoryId : requête déduite du nom par Spring Data (nom imposé, ne pas renommer)
    // Reçoit : intCategoryId, l'identifiant de la catégorie
    // Renvoie : les produits de cette catégorie
    // Pourquoi : lister les produits d'une catégorie
    List<Product> findByCategoryId(Long intCategoryId);

    // findTop8ByOrderByIdDesc : requête déduite du nom par Spring Data (nom imposé, ne pas renommer)
    // Reçoit : rien
    // Renvoie : les 8 produits les plus récents (id décroissant)
    // Pourquoi : alimenter les derniers arrivages
    List<Product> findTop8ByOrderByIdDesc();

    // fFindAllByIdForUpdate : relit des produits en les verrouillant jusqu'à la fin de la transaction
    // Reçoit : tbIds, les identifiants des produits
    // Renvoie : les produits trouvés
    // Pourquoi : décrémenter le stock sans que deux paiements simultanés le rendent négatif
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Product p where p.id in :tbIds order by p.id")
    List<Product> fFindAllByIdForUpdate(@Param("tbIds") List<Long> tbIds);
}