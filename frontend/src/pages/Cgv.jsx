import { Link } from 'react-router-dom';
import LegalPage from '../components/LegalPage';
import objCompany, { fFormatAddress } from '../config/company';

// Cgv : page « Conditions générales de vente »
// Reçoit : rien
// Renvoie : le JSX de la page
// Pourquoi : informer le consommateur des règles applicables à ses achats (droit belge)
const Cgv = () => {
    return (
        <LegalPage strTitle="Conditions générales de vente" strUpdated="décembre 2026">
            <h2 className="legal-page__heading">1. Vendeur et champ d'application</h2>
            <p>
                Les présentes conditions régissent les ventes de vêtements et d'accessoires conclues à distance entre
                {objCompany.strLegalName} ({fFormatAddress()}, numéro d'entreprise {objCompany.strBce}, e-mail{' '}
                <a href={`mailto:${objCompany.strEmail}`}>{objCompany.strEmail}</a>, voir aussi les{' '}
                <Link to="/mentions-legales">mentions légales</Link>) et toute personne agissant en tant
                que consommateur. Passer commande implique l'acceptation de ces conditions.
            </p>

            <h2 className="legal-page__heading">2. Prix</h2>
            <p>
                Les prix sont indiqués en euros (€), toutes taxes comprises (TTC), TVA belge incluse. Les frais de
                livraison sont indiqués séparément, avant la validation de la commande. Le prix applicable est celui affiché au
                moment de la commande.
            </p>

            <h2 className="legal-page__heading">3. Commande</h2>
            <p>
                Le client choisit ses articles, vérifie son récapitulatif puis valide sa commande en cliquant sur le
                bouton « Commander avec obligation de paiement ». La vente est conclue à la confirmation du paiement, affichée à l'écran avec
                le numéro de commande (pour un virement bancaire, à la réception des fonds). SERA peut refuser ou annuler une commande en cas de stock épuisé ou d'erreur
                manifeste de prix ; le client est alors remboursé intégralement.
            </p>

            <h2 className="legal-page__heading">4. Paiement</h2>
            <p>
                Le paiement s'effectue en ligne, au choix du client : par carte de crédit, par carte de débit, par PayPal ou
                par virement bancaire (SEPA), sur la page de paiement sécurisée de notre prestataire Stripe, ou par
                Paysafecard. Les moyens de paiement proposés sur la page de Stripe peuvent varier selon la situation du client.
                Le prix est exigible à la commande.
            </p>
            <p>
                Les données de carte et de paiement sont saisies directement chez Stripe : SERA n'en a jamais connaissance
                et ne les conserve pas. En cas de virement bancaire, la commande est confirmée et préparée à la réception
                des fonds.
            </p>
            <p>
                Si un article n'est plus disponible au moment du paiement, la commande n'est pas expédiée et le client
                est remboursé intégralement.
            </p>

            <h2 className="legal-page__heading">5. Livraison</h2>
            <p>
                <strong>Zone de livraison.</strong> La livraison est assurée en Belgique uniquement : le code postal de
                l'adresse de livraison doit être un code postal belge.
            </p>
            <p>
                <strong>Modes et frais.</strong> Deux modes sont proposés, au choix du client avant la validation de la commande :
            </p>
            <ul>
                <li>livraison à domicile : 4,95 €, en 2 à 4 jours ouvrables ;</li>
                <li>livraison en point relais : 3,95 €, en 3 à 5 jours ouvrables ; le client choisit son point relais dans la liste proposée.</li>
            </ul>
            <p>
                La livraison est <strong>offerte dès 50 € d'articles</strong> (hors frais de livraison), pour les deux modes.
                Les frais de livraison s'ajoutent au prix des articles et figurent séparément sur la page de paiement et sur la
                confirmation de commande.
            </p>
            <p>
                <strong>Délais.</strong> Les délais sont comptés en jours ouvrables (du lundi au vendredi) à partir de la
                confirmation du paiement. La confirmation de commande indique une fourchette de dates de livraison prévue et un
                numéro de suivi. En cas de retard de livraison, le client peut demander la résolution de la vente selon les
                règles légales.
            </p>
            <p>
                <strong>Transfert des risques.</strong> Les risques de perte ou d'endommagement des articles sont transférés au
                client à la livraison, c'est-à-dire lorsque le client, ou un tiers désigné par lui autre que le transporteur,
                en prend physiquement possession.
            </p>
            <p>
                <strong>Colis abîmé ou non reçu.</strong> Nous invitons le client à vérifier le colis à sa réception et à signaler
                tout colis abîmé dans les 7 jours suivant la livraison, sans préjudice de la garantie légale de conformité de deux
                ans. Si le client n'a rien reçu 7 jours après la date de livraison prévue, il est invité à nous contacter en indiquant
                son numéro de commande et son numéro de suivi, afin que nous puissions rechercher le colis auprès du transporteur.
            </p>

            <h2 className="legal-page__heading">6. Droit de rétractation (14 jours)</h2>
            <p>
                Le client dispose de 14 jours calendrier, à compter de la réception des articles, pour se rétracter
                sans donner de motif. Il informe SERA de sa décision par une déclaration claire (e-mail à l'adresse de
                contact ou formulaire type de rétractation) puis renvoie les articles au plus tard 14 jours après cette
                déclaration, non portés, dans leur état d'origine.
            </p>
            <p>
                SERA rembourse tous les paiements reçus, y compris les frais de livraison standard, au plus tard
                14 jours après avoir été informée de la rétractation, en utilisant le même moyen de paiement que celui de la commande. Les frais
                de renvoi sont à charge du client. SERA peut différer le remboursement jusqu'à réception
                des articles ou preuve de leur renvoi.
            </p>

            <h2 className="legal-page__heading">7. Retours et remboursements</h2>
            <p>
                Les articles doivent être retournés avec leurs étiquettes et leur emballage, à l'adresse indiquée dans
                la confirmation de commande ({fFormatAddress()}). Un article porté, lavé ou abîmé par le client peut donner lieu à une
                réduction du remboursement proportionnelle à la dépréciation.
            </p>

            <h2 className="legal-page__heading">8. Garantie légale de conformité (2 ans)</h2>
            <p>
                Le vendeur répond de tout défaut de conformité existant lors de la livraison et apparaissant dans un
                délai de deux ans à compter de celle-ci. Le client peut obtenir la réparation ou le remplacement du
                bien, puis, à défaut, une réduction du prix ou la résolution de la vente. Cette garantie légale
                s'applique sans frais pour le client et sans préjudice de ses autres droits.
            </p>

            <h2 className="legal-page__heading">9. Données personnelles</h2>
            <p>
                Les données collectées sont traitées conformément à la <Link to="/confidentialite">politique de confidentialité</Link>.
            </p>

            <h2 className="legal-page__heading">10. Litiges et droit applicable</h2>
            <p>
                Le droit belge est applicable. En cas de litige, le client peut d'abord contacter SERA à l'adresse
                indiquée dans les mentions légales. À défaut de solution amiable, il peut recourir gratuitement au
                service de médiation pour le consommateur (Belmed, <a href="https://www.belmed.fgov.be">www.belmed.fgov.be</a>)
                ou saisir les tribunaux belges compétents.
            </p>
        </LegalPage>
    );
};

export default Cgv;
