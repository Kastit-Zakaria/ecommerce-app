package com.ecommerce.backend.controller;

import com.ecommerce.backend.service.FieldErrorException;
import com.ecommerce.backend.service.OrderService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/orders")
public class OrderController {

    // Nom de l'attribut de session qui contient l'identifiant du membre connecté
    private static final String STR_SESSION_USER_ID = "userId";

    private final OrderService objOrderService;

    @Value("${app.cors.allowed-origin}")
    private String strAllowedOrigin;

    // OrderController : constructeur (nom imposé par Java), Spring injecte le service
    // Reçoit : objOrderService
    // Renvoie : rien
    // Pourquoi : donner au contrôleur accès aux commandes
    public OrderController(OrderService objOrderService) {
        this.objOrderService = objOrderService;
    }

    // fCreate : enregistre une commande et lance son paiement (POST /api/orders)
    // Reçoit : objRequest (coordonnées, moyen de paiement, lignes du panier), objHttpRequest (session et origine)
    // Renvoie : 201 avec { orderId, accessToken, status, redirectUrl } ; 400, 409 ou 503 selon l'erreur
    // Pourquoi : la commande est possible sans compte ; si le visiteur est connecté, elle est rattachée à son compte
    @PostMapping
    public ResponseEntity<OrderService.CreatedOrder> fCreate(@RequestBody OrderService.CheckoutRequest objRequest,
                                                             HttpServletRequest objHttpRequest) {
        fCheckOrigin(objHttpRequest);
        Long lngUserId = null;
        HttpSession objSession = objHttpRequest.getSession(false);
        if (objSession != null && objSession.getAttribute(STR_SESSION_USER_ID) instanceof Long lngSessionUserId) {
            lngUserId = lngSessionUserId;
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(objOrderService.fCreateOrder(objRequest, lngUserId));
    }

    // fMine : liste les commandes du membre connecté (GET /api/orders/mine)
    // Reçoit : objHttpRequest (pour lire la session)
    // Renvoie : 200 avec la liste { id, createdAt, total, status, paymentState, deliveryStatus, trackingNumber } ; 401 sans session
    // Pourquoi : alimenter « Mes commandes » dans Mon compte
    @GetMapping("/mine")
    public ResponseEntity<List<OrderService.OrderSummary>> fMine(HttpServletRequest objHttpRequest) {
        HttpSession objSession = objHttpRequest.getSession(false);
        if (objSession == null || !(objSession.getAttribute(STR_SESSION_USER_ID) instanceof Long lngUserId)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Non connecté.");
        }
        return ResponseEntity.ok(objOrderService.fListOrdersOf(lngUserId));
    }

    // fGet : lit une commande (GET /api/orders/{id}?token=...)
    // Reçoit : lngId (numéro de commande), strToken (jeton reçu à la création)
    // Renvoie : 200 avec la commande et son état de paiement ; 404 si le numéro ou le jeton est faux
    // Pourquoi : afficher la confirmation ; une commande en attente est revérifiée auprès de Stripe à chaque appel
    @GetMapping("/{id}")
    public ResponseEntity<OrderService.OrderView> fGet(@PathVariable("id") Long lngId,
                                                       @RequestParam(name = "token", required = false) String strToken) {
        return ResponseEntity.ok(objOrderService.fGetOrder(lngId, strToken));
    }

    // fCheckOrigin : refuse une requête envoyée par une autre origine que le front
    // Reçoit : objHttpRequest (la requête en cours)
    // Renvoie : rien ; erreur 403 si l'en-tête Origin désigne une origine non autorisée
    // Pourquoi : protéger les écritures authentifiées par cookie contre les requêtes d'un autre site
    private void fCheckOrigin(HttpServletRequest objHttpRequest) {
        String strOrigin = objHttpRequest.getHeader("Origin");
        if (strOrigin != null && !strAllowedOrigin.equals(strOrigin)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Origine non autorisée.");
        }
    }

    // fHandleError : transforme une erreur en réponse JSON { "message": "...", "field": "..." }
    // Reçoit : objException, l'erreur levée
    // Renvoie : la réponse avec le même code HTTP et le message en français ; "field" si un champ est désigné
    // Pourquoi : permettre au front d'afficher un message clair et de placer le curseur sur le bon champ
    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, String>> fHandleError(ResponseStatusException objException) {
        Map<String, String> objBody = new LinkedHashMap<>();
        objBody.put("message", objException.getReason());
        if (objException instanceof FieldErrorException objFieldError) {
            objBody.put("field", objFieldError.fGetField());
        }
        return ResponseEntity.status(objException.getStatusCode()).body(objBody);
    }
}
