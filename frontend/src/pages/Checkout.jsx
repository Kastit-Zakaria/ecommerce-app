import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import objApi from '../services/api';
import useAuth from '../context/useAuth';
import useCart from '../context/useCart';
import useFocusAfterSubmit from '../hooks/useFocusAfterSubmit';
import fFormatPrice from '../utils/formatPrice';
import { fGoToExternal } from '../utils/redirect';
import { fRememberPendingOrder } from '../utils/checkoutStorage';

// Champs du formulaire de livraison, dans l'ordre d'affichage
const TB_FIELDS = [
    { strKey: 'fullName', strLabel: 'Nom et prénom', intMax: 200, strAuto: 'name', strType: 'text' },
    { strKey: 'email', strLabel: 'Adresse e-mail', intMax: 255, strAuto: 'email', strType: 'email' },
    { strKey: 'address', strLabel: 'Adresse de livraison', intMax: 255, strAuto: 'street-address', strType: 'text' },
    { strKey: 'postalCode', strLabel: 'Code postal', intMax: 10, strAuto: 'postal-code', strType: 'text' },
    { strKey: 'city', strLabel: 'Ville', intMax: 100, strAuto: 'address-level2', strType: 'text' },
];

// fProfileValues : valeurs proposées par le compte du membre connecté
// Reçoit : objUser (le membre connecté, ou null pour un visiteur)
// Renvoie : les cinq champs de livraison, vides pour un visiteur
// Pourquoi : préremplir le formulaire sans effet de bord ; ce que le client tape reste prioritaire
const fProfileValues = (objUser) => {
    if (objUser === null) {
        return { fullName: '', email: '', address: '', postalCode: '', city: '' };
    }
    return {
        fullName: objUser.firstName + ' ' + objUser.lastName,
        email: objUser.email,
        address: objUser.address,
        postalCode: objUser.postalCode,
        city: objUser.city,
    };
};

// Checkout : étape de commande (accessible sans compte)
// Reçoit : rien
// Renvoie : le JSX de la page
// Pourquoi : recueillir l'adresse, l'e-mail et le moyen de paiement ; le serveur recalcule les prix et vérifie le stock
const Checkout = () => {
    const { tbItems } = useCart();
    const { objUser } = useAuth();
    const fNavigate = useNavigate();
    const { fSetTargetRef, fRequestFocus } = useFocusAfterSubmit();

    // Saisies du client : elles l'emportent sur les valeurs du compte
    const [objEdits, fSetObjEdits] = useState({});
    const [strMethod, fSetStrMethod] = useState('STRIPE');
    const [objProducts, fSetObjProducts] = useState({});
    const [blRecapError, fSetBlRecapError] = useState(false);
    const [blSending, fSetBlSending] = useState(false);
    const [strError, fSetStrError] = useState('');
    const objSendingRef = useRef(false);
    const objHeadingRef = useRef(null);

    // Focus sur le titre à l'arrivée sur la page (annonce du changement de page)
    useEffect(() => {
        if (objHeadingRef.current) {
            objHeadingRef.current.focus();
        }
    }, []);

    // Lecture des produits du panier dans l'API (récapitulatif : le serveur recalculera tout au moment de payer)
    const strIds = Array.from(new Set(tbItems.map((objItem) => objItem.intProductId))).join(',');
    useEffect(() => {
        if (strIds === '') {
            return undefined;
        }
        let blActive = true;
        Promise.all(strIds.split(',').map((strId) => {
            return objApi.get('/products/' + strId).then((objResponse) => objResponse.data);
        })).then((tbProducts) => {
            if (!blActive) {
                return;
            }
            const objLoaded = {};
            tbProducts.forEach((objProduct) => {
                objLoaded[objProduct.id] = objProduct;
            });
            fSetObjProducts(objLoaded);
            fSetBlRecapError(false);
        }).catch(() => {
            if (blActive) {
                fSetBlRecapError(true);
            }
        });
        return () => {
            blActive = false;
        };
    }, [strIds]);

    // Valeurs affichées : compte du membre, puis saisies du client par-dessus
    const objForm = { ...fProfileValues(objUser), ...objEdits };

    // fHandleChange : mémorise la saisie d'un champ
    // Reçoit : strKey (nom du champ), strValue (nouvelle valeur)
    // Renvoie : rien
    // Pourquoi : garder les champs en mémoire, y compris après une erreur
    const fHandleChange = (strKey, strValue) => {
        fSetObjEdits((objPrevious) => ({ ...objPrevious, [strKey]: strValue }));
    };

    // fHandleSubmit : envoie la commande au serveur
    // Reçoit : objEvent (la soumission du formulaire)
    // Renvoie : une promesse
    // Pourquoi : le serveur enregistre la commande puis renvoie vers Stripe (ou confirme Paysafecard) ;
    //            on n'envoie que des identifiants et des quantités, jamais de prix
    const fHandleSubmit = async (objEvent) => {
        objEvent.preventDefault();
        if (objSendingRef.current) {
            return;
        }
        objSendingRef.current = true;
        fSetBlSending(true);
        fSetStrError('');

        const objBody = {
            ...objForm,
            paymentMethod: strMethod,
            items: tbItems.map((objItem) => {
                return { productId: objItem.intProductId, sizeId: objItem.intSizeId, quantity: objItem.intQuantity };
            }),
        };

        try {
            const objResponse = await objApi.post('/orders', objBody);
            const objOrder = objResponse.data;
            fRememberPendingOrder(objOrder.orderId);
            if (objOrder.redirectUrl) {
                // Le paiement se fait sur la page hébergée par Stripe : le panier reste intact jusqu'au retour
                fGoToExternal(objOrder.redirectUrl);
                return;
            }
            fNavigate('/commande/confirmation?commande=' + objOrder.orderId + '&jeton=' + objOrder.accessToken);
        } catch (objError) {
            let strMessage = "Impossible d'enregistrer votre commande pour le moment. Veuillez réessayer.";
            let strField = '';
            if (objError.response && objError.response.data) {
                if (objError.response.data.message) {
                    strMessage = objError.response.data.message;
                }
                if (objError.response.data.field) {
                    strField = objError.response.data.field;
                }
            }
            fSetStrError(strMessage);
            if (TB_FIELDS.some((objField) => objField.strKey === strField)) {
                fRequestFocus(strField);
            } else {
                fRequestFocus('error');
            }
        } finally {
            objSendingRef.current = false;
            fSetBlSending(false);
        }
    };

    if (tbItems.length === 0) {
        return (
            <main className="checkout-page">
                <h1 className="checkout-page__title" ref={objHeadingRef} tabIndex={-1}>Ma commande</h1>
                <p>Votre panier est vide.</p>
                <Link to="/" className="checkout-page__link">Continuer mes achats</Link>
            </main>
        );
    }

    // Récapitulatif : lignes lues dans l'API, total indicatif
    let intTotalCents = 0;
    const tbLines = [];
    tbItems.forEach((objItem) => {
        const objProduct = objProducts[objItem.intProductId];
        if (!objProduct) {
            return;
        }
        const objSize = objProduct.sizes.find((objS) => objS.id === objItem.intSizeId);
        let strSize = '';
        if (objSize) {
            strSize = objSize.label;
        }
        const intLineCents = Math.round(objProduct.price * 100) * objItem.intQuantity;
        intTotalCents += intLineCents;
        tbLines.push({
            strKey: objItem.intProductId + '-' + objItem.intSizeId,
            strName: objProduct.name,
            strSize,
            intQuantity: objItem.intQuantity,
            intLineCents,
        });
    });

    let strSendLabel = 'Commander avec obligation de paiement';
    if (strMethod === 'PAYSAFECARD') {
        strSendLabel = 'Payer avec Paysafecard (simulé)';
    }
    if (blSending) {
        strSendLabel = 'Enregistrement…';
    }

    let objLoginHint = null;
    if (objUser === null) {
        objLoginHint = (
            <p className="checkout-page__hint">
                Pas besoin de compte pour commander. Vous avez déjà un compte ?{' '}
                <Link to="/commande" state={{ blOpenLogin: true }}>Se connecter</Link> : vos coordonnées seront préremplies et votre panier conservé.
            </p>
        );
    }

    let objRecapError = null;
    if (blRecapError) {
        objRecapError = (
            <p className="checkout-page__error" role="alert">
                Le récapitulatif n'a pas pu être chargé. Le montant exact sera calculé par le serveur au moment du paiement.
            </p>
        );
    }

    let objError = null;
    if (strError !== '') {
        objError = (
            <p className="checkout-page__error" role="alert" tabIndex={-1}
                ref={(objElement) => { fSetTargetRef('error', objElement); }}>
                {strError}{' '}
                <Link to="/panier">Revenir au panier</Link>
            </p>
        );
    }

    return (
        <main className="checkout-page">
            <h1 className="checkout-page__title" ref={objHeadingRef} tabIndex={-1}>Ma commande</h1>
            {objLoginHint}

            <section aria-labelledby="checkout-recap-title" className="checkout-page__recap">
                <h2 id="checkout-recap-title" className="checkout-page__subtitle">Récapitulatif</h2>
                {objRecapError}
                <ul className="checkout-page__lines">
                    {tbLines.map((objLine) => (
                        <li key={objLine.strKey} className="checkout-page__line">
                            <span>{objLine.strName} — taille {objLine.strSize} × {objLine.intQuantity}</span>
                            <span>{fFormatPrice(objLine.intLineCents / 100)}</span>
                        </li>
                    ))}
                </ul>
                <p className="checkout-page__total">
                    <span>Total (TVA incluse)</span>
                    <strong>{fFormatPrice(intTotalCents / 100)}</strong>
                </p>
                <p className="checkout-page__note">Les frais de livraison éventuels sont indiqués avant la validation de la commande. Le montant final est calculé par le serveur.</p>
            </section>

            <form aria-label="Informations de commande" onSubmit={fHandleSubmit}>
                <fieldset className="checkout-page__fields" disabled={blSending}>
                    <legend className="checkout-page__subtitle">Livraison</legend>
                    {TB_FIELDS.map((objField) => (
                        <div className="checkout-page__row" key={objField.strKey}>
                            <label className="checkout-page__label" htmlFor={'checkout-' + objField.strKey}>{objField.strLabel}</label>
                            <input
                                id={'checkout-' + objField.strKey}
                                name={objField.strKey}
                                type={objField.strType}
                                ref={(objElement) => { fSetTargetRef(objField.strKey, objElement); }}
                                value={objForm[objField.strKey]}
                                maxLength={objField.intMax}
                                autoComplete={objField.strAuto}
                                required
                                onChange={(objEvent) => fHandleChange(objField.strKey, objEvent.target.value)}
                            />
                        </div>
                    ))}
                </fieldset>

                <fieldset className="checkout-page__fields" disabled={blSending}>
                    <legend className="checkout-page__subtitle">Moyen de paiement</legend>
                    <div className="checkout-page__option">
                        <input type="radio" id="checkout-method-stripe" name="paymentMethod" value="STRIPE"
                            checked={strMethod === 'STRIPE'} onChange={() => fSetStrMethod('STRIPE')} />
                        <label htmlFor="checkout-method-stripe">
                            <strong>Carte de crédit ou de débit, PayPal, virement bancaire</strong>
                            <span className="checkout-page__option-note">
                                Vous serez redirigé vers la page de paiement sécurisée de Stripe.
                                Vos données bancaires ne passent jamais par notre site.
                            </span>
                        </label>
                    </div>
                    <div className="checkout-page__option">
                        <input type="radio" id="checkout-method-paysafecard" name="paymentMethod" value="PAYSAFECARD"
                            checked={strMethod === 'PAYSAFECARD'} onChange={() => fSetStrMethod('PAYSAFECARD')} />
                        <label htmlFor="checkout-method-paysafecard">
                            <strong>Paysafecard (paiement simulé)</strong>
                            <span className="checkout-page__option-note">
                                Ce moyen de paiement est simulé : aucun code n'est demandé et aucun montant n'est débité ; la commande est enregistrée comme payée.
                            </span>
                        </label>
                    </div>
                </fieldset>

                {objError}

                <p className="checkout-page__note">
                    En validant, vous acceptez les <Link to="/cgv">conditions générales de vente</Link>. Voir aussi la{' '}
                    <Link to="/confidentialite">politique de confidentialité</Link>.
                </p>
                <button type="submit" className="checkout-page__submit" disabled={blSending}>{strSendLabel}</button>
            </form>
        </main>
    );
};

export default Checkout;
