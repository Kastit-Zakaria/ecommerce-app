# Mise en ligne du site SERA

## Prérequis

- Java 17 ou supérieur (JDK) pour construire et lancer le backend
- Node.js (version LTS) et npm pour construire le frontend
- MySQL 8 ou MariaDB (équivalent à la base XAMPP utilisée en développement)
- Un serveur web (Nginx, Apache, hébergement statique…) pour servir le frontend
- Un nom de domaine et un certificat HTTPS pour le site et pour l'API. **Le HTTPS est obligatoire en production** : c'est lui qui protège le mot de passe pendant son transport entre le navigateur et l'API.

## Variables d'environnement

### Frontend (lues au moment du build)

| Variable | Rôle | Valeur par défaut |
|----------|------|-------------------|
| `VITE_API_URL` | URL de base de l'API, sans « / » final (ex. `https://api.sera.be/api`) | `http://localhost:8080/api` |

Un modèle est fourni dans `frontend/.env.example` : le copier en `frontend/.env` (fichier non versionné) et adapter la valeur.
La valeur est intégrée au site lors de `npm run build` : il faut donc reconstruire le frontend à chaque changement d'adresse de l'API.

### Backend (lues au démarrage)

| Variable | Rôle | Valeur par défaut |
|----------|------|-------------------|
| `DB_URL` | URL JDBC de la base | `jdbc:mysql://localhost:3306/ecommercedb?useSSL=false&serverTimezone=UTC&allowPublicKeyRetrieval=true` |
| `DB_USERNAME` | Utilisateur MySQL | `root` |
| `DB_PASSWORD` | Mot de passe MySQL | (vide) |
| `DB_DIALECT` | Dialecte SQL d'Hibernate : `org.hibernate.dialect.MariaDBDialect` pour MariaDB (XAMPP), `org.hibernate.dialect.MySQLDialect` pour un serveur MySQL | `org.hibernate.dialect.MariaDBDialect` |
| `STRIPE_SECRET_KEY` | Clé secrète Stripe, pour le paiement par carte, PayPal et virement bancaire. Obligatoire pour ces moyens de paiement : sans elle, le paiement Stripe est refusé (Paysafecard, simulé, reste utilisable). Format attendu : clé de test `sk_test_…` ou clé restreinte de test `rk_test_…` | (aucune) |
| `CORS_ALLOWED_ORIGIN` | Origine du site autorisée à appeler l'API (ex. `https://www.sera.be`) | `http://localhost:5173` |
| `SESSION_COOKIE_SECURE` | `true` en production : le cookie de session n'est envoyé qu'en HTTPS | `false` |

**Connexion et session.** Le site et l'API doivent être servis en HTTPS et appartenir au même domaine (ex. `www.sera.be` et `api.sera.be`) : le cookie de session est alors envoyé avec les requêtes du site. En production, `SESSION_COOKIE_SECURE=true` est obligatoire (cookie `Secure`) ; le cookie est de toute façon `HttpOnly` et `SameSite=Lax`. Si le proxy inverse termine le HTTPS, il doit transmettre `X-Forwarded-Proto` pour que l'API sache que la connexion est sécurisée.

**Clé Stripe.** La clé se trouve dans le tableau de bord Stripe, en mode test, rubrique Développeurs, « Clés API » (clé secrète ou clé restreinte). Elle est lue uniquement dans la variable d'environnement `STRIPE_SECRET_KEY` : elle ne doit jamais être écrite dans le code, dans `application.properties`, dans les tests ni dans la documentation, et ne doit jamais être commitée dans le dépôt. Le site refuse toute clé qui ne commence pas par `sk_test_` ou `rk_test_` : une clé de production (`sk_live_…`) est rejetée et le paiement Stripe reste indisponible. Si la clé est absente ou refusée, la raison est écrite dans les journaux du serveur et le client voit « Le paiement en ligne est momentanément indisponible ».

**Moyens de paiement Stripe.** Le site propose uniquement la carte (crédit et débit), PayPal et le virement bancaire. PayPal et les virements bancaires doivent être activés dans le tableau de bord Stripe (rubrique des moyens de paiement des paramètres) : un moyen non activé n'est simplement pas proposé sur la page de paiement. La carte est disponible sans activation particulière.

**Dialecte de la base.** MariaDB et MySQL n'acceptent pas exactement la même syntaxe SQL (par exemple le verrou `for update of` utilisé pour valider un paiement n'existe pas sous MariaDB). Le dialecte par défaut est celui de MariaDB, comme la base XAMPP de développement ; avec un serveur MySQL, définir `DB_DIALECT=org.hibernate.dialect.MySQLDialect`.

En production, créer un utilisateur MySQL dédié avec un mot de passe robuste : ne pas utiliser `root` sans mot de passe.

## Import de la base de données

1. Créer la base `ecommercedb` (encodage `utf8mb4`).
2. Importer le fichier `database/ecommercedb.sql` (phpMyAdmin, onglet Importer, ou `mysql -u <utilisateur> -p ecommercedb < database/ecommercedb.sql`).

Ce fichier contient toutes les tables, y compris `newsletter_subscribers` : aucun autre fichier n'est à importer.
Le schéma doit exister avant le démarrage du backend, qui le vérifie (`ddl-auto=validate`).

## Construction

### Frontend

```bash
cd frontend
npm install
npm run build
```

Les fichiers produits se trouvent dans `frontend/dist/` (page HTML, JavaScript, CSS, images, vidéo).

### Backend

```bash
cd backend
./mvnw package
```

Le JAR exécutable est produit dans `backend/target/backend-0.0.1-SNAPSHOT.jar`.
Pour construire sans relancer les tests : `./mvnw package -DskipTests`.

## Lancement

### Backend

```bash
export DB_URL="jdbc:mysql://<hote>:3306/ecommercedb?useSSL=true&serverTimezone=UTC"
export DB_USERNAME="<utilisateur>"
export DB_PASSWORD="<mot_de_passe>"
export CORS_ALLOWED_ORIGIN="https://www.sera.be"
export SESSION_COOKIE_SECURE="true"
java -jar backend/target/backend-0.0.1-SNAPSHOT.jar
```

L'API écoute par défaut sur le port 8080. Prévoir un proxy inverse HTTPS devant, ou un service système qui relance le JAR.

### Frontend

Copier le contenu de `frontend/dist/` dans le dossier servi par le serveur web (ex. `/var/www/sera`).
Le site est une application à page unique : si des routes côté navigateur sont ajoutées, configurer le serveur pour renvoyer `index.html` sur les URL inconnues.

## Vérification après mise en ligne

1. Ouvrir le site : la vidéo d'accueil et les catégories s'affichent.
2. Cliquer sur une catégorie : les produits s'affichent (sinon, vérifier `VITE_API_URL` et `CORS_ALLOWED_ORIGIN`).
3. Tester l'inscription à la newsletter.
