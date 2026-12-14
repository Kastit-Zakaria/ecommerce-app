import { useState } from 'react';
import { fCalculerFraisLivraison, fValiderAdresseLivraison, objTarifsLivraisonDemo, tbCommandesDemo } from './livraisonDemo';
import './livraison-demo.css';

const objFormatEuro = new Intl.NumberFormat('fr-BE', { style: 'currency', currency: 'EUR' });
const fFormatEuro = (intCentimes) => objFormatEuro.format(intCentimes / 100);
const objAdresseVide = { strRue: '', strNumero: '', strCodePostal: '', strVille: '' };
const tbChampsAdresse = [
    { strCle: 'strRue', strLibelle: 'Rue', intLongueur: 120 },
    { strCle: 'strNumero', strLibelle: 'Numéro et boîte (si applicable)', intLongueur: 20 },
    { strCle: 'strCodePostal', strLibelle: 'Code postal', strMode: 'numeric', intLongueur: 4 },
    { strCle: 'strVille', strLibelle: 'Commune', intLongueur: 100 },
];

// LivraisonDemo : aperçu isolé de la livraison, sans panier, paiement ni appel réseau de livraison.
const LivraisonDemo = () => {
    const [strCommande, fSetStrCommande] = useState(tbCommandesDemo[0].strId);
    const [objAdresse, fSetObjAdresse] = useState(objAdresseVide);
    const [blValidationDemandee, fSetBlValidationDemandee] = useState(false);
    const [blAdresseValidee, fSetBlAdresseValidee] = useState(false);
    const objCommande = tbCommandesDemo.find(({ strId }) => strId === strCommande) ?? tbCommandesDemo[0];
    const objErreurs = blValidationDemandee ? fValiderAdresseLivraison(objAdresse) : {};
    const intFrais = fCalculerFraisLivraison(objCommande.intSousTotal);

    const fVerifierAdresse = (objEvenement) => {
        objEvenement.preventDefault();
        fSetBlValidationDemandee(true);
        fSetBlAdresseValidee(!Object.values(fValiderAdresseLivraison(objAdresse)).some(Boolean));
    };

    return (
        <main className="livraison-demo">
            <p className="livraison-demo__tag">US11 · Démonstration</p>
            <h1>Livraison à domicile</h1>
            <p className="livraison-demo__notice">Utilisez des données fictives. Aucune adresse n'est enregistrée par ce formulaire. Aucun paiement ni envoi réel.</p>
            <label htmlFor="livraison-commande">Commande fictive</label>
            <select id="livraison-commande" value={strCommande} onChange={(objEvenement) => fSetStrCommande(objEvenement.target.value)}>
                {tbCommandesDemo.map(({ strId, intSousTotal }) => (
                    <option key={strId} value={strId}>{strId} · {fFormatEuro(intSousTotal)}</option>
                ))}
            </select>

            <div className="livraison-demo__grid">
                <section className="livraison-demo__card" aria-labelledby="livraison-adresse">
                    <h2 id="livraison-adresse">Adresse de livraison</h2>
                    <p>Livraison standard en Belgique uniquement.</p>
                    <form onSubmit={fVerifierAdresse} noValidate autoComplete="off">
                        {tbChampsAdresse.map(({ strCle, strLibelle, strMode, intLongueur }) => (
                            <div className="livraison-demo__field" key={strCle}>
                                <label htmlFor={strCle}>{strLibelle}</label>
                                <input
                                    id={strCle}
                                    value={objAdresse[strCle]}
                                    inputMode={strMode}
                                    maxLength={intLongueur}
                                    aria-invalid={Boolean(objErreurs[strCle])}
                                    aria-describedby={objErreurs[strCle] ? `${strCle}-erreur` : undefined}
                                    required
                                    onChange={(objEvenement) => {
                                        fSetObjAdresse({ ...objAdresse, [strCle]: objEvenement.target.value });
                                        fSetBlAdresseValidee(false);
                                    }}
                                />
                                {objErreurs[strCle] && <span id={`${strCle}-erreur`} className="livraison-demo__error">{objErreurs[strCle]}</span>}
                            </div>
                        ))}
                        <button type="submit">Vérifier le format de l'adresse</button>
                        <p role="status" className="livraison-demo__feedback">
                            {blAdresseValidee ? 'Format de l’adresse accepté. Aucune adresse transmise.' :
                                Object.values(objErreurs).some(Boolean) ? 'Vérifiez les champs signalés.' : ''}
                        </p>
                    </form>
                </section>

                <section className="livraison-demo__card" aria-labelledby="livraison-resume">
                    <h2 id="livraison-resume">Résumé de la commande</h2>
                    <dl className="livraison-demo__resume">
                        <div><dt>Sous-total</dt><dd>{fFormatEuro(objCommande.intSousTotal)}</dd></div>
                        <div><dt>Livraison standard</dt><dd>{intFrais ? fFormatEuro(intFrais) : 'Offerte'}</dd></div>
                        <div><dt>Total estimé</dt><dd>{fFormatEuro(objCommande.intSousTotal + intFrais)}</dd></div>
                    </dl>
                    <p className="livraison-demo__note">Livraison offerte dès {fFormatEuro(objTarifsLivraisonDemo.intSeuilGratuit)}. Sous ce seuil, {fFormatEuro(objTarifsLivraisonDemo.intFraisStandard)} est un tarif de test.</p>
                    <h3>Suivi de la livraison</h3>
                    <p>Statut (simulation) : <strong>{objCommande.strStatut}</strong></p>
                    <p>{objCommande.strSuivi ? <>Numéro fictif : <strong>{objCommande.strSuivi}</strong></> : 'Aucun numéro de suivi pour le moment.'}</p>
                </section>
            </div>
        </main>
    );
};

export default LivraisonDemo;
