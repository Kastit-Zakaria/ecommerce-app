import { Link } from 'react-router-dom';
import LegalPage from '../components/LegalPage';
import objCompany, { fFormatAddress } from '../config/company';

// Confidentialite : page « Politique de confidentialité » (RGPD)
// Reçoit : rien
// Renvoie : le JSX de la page
// Pourquoi : informer les personnes de la collecte et de l'usage de leurs données personnelles
const Confidentialite = () => {
    return (
        <LegalPage strTitle="Politique de confidentialité" strUpdated="décembre 2026">
            <h2 className="legal-page__heading">1. Responsable du traitement</h2>
            <p>
                {objCompany.strLegalName}, {fFormatAddress()}, numéro d'entreprise {objCompany.strBce}.
                Contact : <a href={`mailto:${objCompany.strEmail}`}>{objCompany.strEmail}</a>, {objCompany.strPhone}.
            </p>

            <h2 className="legal-page__heading">2. Données collectées</h2>
            <p>
                Via le formulaire d'inscription à la newsletter, nous collectons uniquement votre <strong>adresse e-mail</strong>
                ainsi que la <strong>date de votre consentement</strong>.
            </p>
            <p>
                Pour votre compte client, créé via le formulaire d'inscription, nous traitons votre <strong>nom</strong>,
                votre <strong>prénom</strong>, votre <strong>adresse postale</strong> (rue et numéro, code postal, ville),
                votre <strong>adresse e-mail</strong> (qui sert d'identifiant de connexion) et votre <strong>mot de passe</strong>.
                Le mot de passe n'est jamais conservé en clair : seule une empreinte irréversible (BCrypt) est enregistrée.
                Lors de la connexion, un identifiant de session est également utilisé (voir la <Link to="/cookies">politique cookies</Link>).
            </p>
            <p>
                Lorsque vous passez commande, avec ou sans compte, nous traitons votre <strong>nom et prénom</strong>, votre{' '}
                <strong>adresse e-mail</strong>, votre <strong>adresse de livraison</strong>, le <strong>contenu et le montant de la commande</strong>,
                le <strong>moyen de paiement utilisé</strong> et l'<strong>identifiant du paiement</strong> chez notre prestataire Stripe.
                Vos données de carte bancaire ou de compte de paiement sont saisies sur la page de Stripe : nous n'y avons jamais accès
                et ne les conservons pas.
            </p>

            <h2 className="legal-page__heading">3. Finalité</h2>
            <p>Vous envoyer notre newsletter (nouveautés, offres) et conserver la preuve de votre consentement.</p>
            <p>
                Données du compte : créer votre compte, vous identifier lorsque vous vous connectez, vous accueillir
                par votre prénom, protéger l'accès à votre compte et disposer de votre adresse pour vos commandes.
            </p>
            <p>
                Données de commande : enregistrer, payer et livrer votre commande, gérer le droit de rétractation, les retours et la garantie,
                et respecter nos obligations comptables et fiscales.
            </p>

            <h2 className="legal-page__heading">4. Base légale</h2>
            <p>
                Votre consentement (article 6, 1., a) du RGPD), donné en cochant la case prévue à cet effet. La case
                n'est jamais pré-cochée et l'inscription est impossible sans elle.
            </p>
            <p>
                Pour le compte client : l'exécution du service que vous demandez en créant et en utilisant votre compte
                (article 6, 1., b) du RGPD), ainsi que notre intérêt légitime à sécuriser l'accès au site
                (article 6, 1., f) du RGPD).
            </p>
            <p>
                Pour la commande : l'exécution du contrat de vente conclu avec vous (article 6, 1., b) du RGPD) et le respect de nos
                obligations légales comptables et fiscales (article 6, 1., c) du RGPD).
            </p>

            <h2 className="legal-page__heading">5. Durée de conservation</h2>
            <p>
                Votre adresse est conservée jusqu'au retrait de votre consentement (désinscription) ou, à défaut,
                3 ans après notre dernier contact avec vous. Elle est ensuite supprimée.
            </p>
            <p>
                Les données du compte sont conservées tant que votre compte est actif, puis supprimées au plus tard
                3 ans après votre dernière connexion, ou plus tôt à votre demande. La session de connexion, elle, expire
                à la fermeture du navigateur ou après une période d'inactivité.
            </p>
            <p>
                Les données de commande et de paiement (coordonnées de livraison, e-mail, contenu et montant de la commande, moyen de paiement)
                sont conservées 10 ans, conformément aux obligations comptables et fiscales belges, puis supprimées. Une commande dont
                le paiement n'a pas abouti est supprimée dans un délai raisonnable.
            </p>

            <h2 className="legal-page__heading">6. Destinataires</h2>
            <p>
                Vos données ne sont ni vendues ni cédées. Elles peuvent être traitées par nos prestataires techniques
                (hébergement : {objCompany.strHostName} ; envoi d'e-mails), liés par un contrat de sous-traitance.
            </p>
            <p>
                <strong>Stripe</strong> (Stripe Payments Europe, Ltd) est notre sous-traitant de paiement : il reçoit les informations nécessaires
                au paiement (montant, e-mail, données de paiement que vous saisissez chez lui) et héberge la page de paiement.
                Pour certaines obligations qui lui sont propres (par exemple la lutte contre la fraude), Stripe peut traiter des données
                en tant que responsable de traitement distinct : voir sa propre politique de confidentialité, sur le site de Stripe.
            </p>

            <p>
                Pour livrer votre commande, nous transmettons à notre <strong>transporteur</strong> les données strictement nécessaires :
                votre nom, votre adresse de livraison (ou celle du point relais choisi), votre adresse e-mail et le numéro de suivi du colis.
                Si vous choisissez la livraison en point relais, le point relais reçoit votre nom et le numéro de suivi pour vous remettre le colis.
            </p>

            <h2 className="legal-page__heading">7. Vos droits</h2>
            <p>Vous disposez des droits suivants, que vous pouvez exercer à tout moment :</p>
            <ul>
                <li>droit d'accès à vos données ;</li>
                <li>droit de rectification ;</li>
                <li>droit à l'effacement (« droit à l'oubli ») ;</li>
                <li>droit de retirer votre consentement, sans effet sur les traitements antérieurs ;</li>
                <li>droit à la limitation du traitement, d'opposition et à la portabilité.</li>
            </ul>
            <p>
                Pour les exercer, écrivez-nous à <a href={`mailto:${objCompany.strEmail}`}>{objCompany.strEmail}</a>.
                Nous répondons dans un délai d'un mois.
            </p>

            <h2 className="legal-page__heading">8. Réclamation</h2>
            <p>
                Vous pouvez introduire une plainte auprès de l'Autorité de protection des données (APD), rue de la
                Presse 35, 1000 Bruxelles, <a href="https://www.autoriteprotectiondonnees.be">www.autoriteprotectiondonnees.be</a>.
            </p>

            <h2 className="legal-page__heading">9. Cookies</h2>
            <p>Voir la <Link to="/cookies">politique cookies</Link>.</p>
        </LegalPage>
    );
};

export default Confidentialite;
