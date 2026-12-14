# US11 : démonstration de la livraison

Lancer `npm ci` puis `npm run dev` depuis `frontend/`. Ouvrir `/demo/livraison` sur l'URL indiquée par Vite (par défaut `http://localhost:5173/demo/livraison`). Le scénario fonctionne sans démarrer le backend. Utiliser uniquement des données fictives.

| Commande fictive | Sous-total | Livraison | Total estimé | Statut |
| --- | ---: | ---: | ---: | --- |
| DEMO-001 | 34,90 € | 4,95 € (test) | 39,85 € | En préparation, aucun numéro |
| DEMO-002 | 50,00 € | Offerte | 50,00 € | Expédiée, numéro fictif |

La démo accepte uniquement le mode standard à domicile en Belgique. La validation vérifie les champs requis et le format du code postal ; elle ne confirme ni l'existence de l'adresse ni sa desserte par un transporteur. Les champs restent dans l'état de la page. Il n'y a ni enregistrement de l'adresse, ni appel à un transporteur, ni paiement, ni départ de colis. Les frais sont calculés en centimes. Le tarif sous 50 € est une valeur de test, pas un prix commercial.

## Quand le parcours de commande sera prêt

1. Relier le formulaire au récapitulatif avant confirmation, sans dupliquer le panier (US8/US9). Valider l'adresse et recalculer les frais côté serveur sur des prix fiables ; conserver l'adresse et les frais de la commande confirmée.
2. Définir avec l'équipe la couverture, le transporteur, les délais, les modes et les vrais tarifs. Ne déclencher un envoi qu'après confirmation du paiement (US10), sans l'exécuter deux fois en cas de nouvelle notification.
3. Remplacer les statuts fictifs par les données d'expédition et permettre à chaque client de consulter uniquement ses propres commandes. Définir le suivi, les erreurs de livraison et les événements du transporteur avant la mise en production.

## Tests

Depuis `frontend/` : `npm test`, `npm run lint` et `npm run build`.
