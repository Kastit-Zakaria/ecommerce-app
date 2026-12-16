package com.ecommerce.backend.repository;

import com.ecommerce.backend.entity.Size;
import org.springframework.data.jpa.repository.JpaRepository;

// Repository utilisé uniquement par les tests pour insérer des tailles (absent du code de production)
public interface SizeRepository extends JpaRepository<Size, Long> {
}
