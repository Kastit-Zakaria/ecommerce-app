package com.ecommerce.backend.controller;

import com.ecommerce.backend.entity.RelayPoint;
import com.ecommerce.backend.service.ShippingService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api")
public class ShippingController {

    private final ShippingService objShippingService;

    // ShippingController : constructeur (nom imposé par Java), Spring injecte le service
    // Reçoit : objShippingService
    // Renvoie : rien
    // Pourquoi : donner au contrôleur accès aux modes de livraison et aux points relais
    public ShippingController(ShippingService objShippingService) {
        this.objShippingService = objShippingService;
    }

    // fGetShippingMethods : liste les modes de livraison (GET /api/shipping-methods)
    // Reçoit : rien
    // Renvoie : 200 avec { methods: [{ code, label, price, minDays, maxDays }], freeThreshold }
    // Pourquoi : afficher les modes à l'étape de commande ; le serveur recalcule les frais au moment de commander
    @GetMapping("/shipping-methods")
    public ResponseEntity<ShippingService.ShippingOptions> fGetShippingMethods() {
        return ResponseEntity.ok(objShippingService.fGetOptions());
    }

    // fGetRelayPoints : liste les points relais (GET /api/relay-points)
    // Reçoit : rien
    // Renvoie : 200 avec la liste { id, name, address, postalCode, city }
    // Pourquoi : permettre de choisir un point relais
    @GetMapping("/relay-points")
    public ResponseEntity<List<RelayPoint>> fGetRelayPoints() {
        return ResponseEntity.ok(objShippingService.fGetRelayPoints());
    }
}
