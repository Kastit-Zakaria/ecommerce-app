import { useState, useEffect, useRef } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import objApi from '../services/api';
import useCart from '../context/useCart';
import fFormatPrice from '../utils/formatPrice';
import { fConsumePendingOrder, fMethodLabel } from '../utils/checkoutStorage';
import { fFormatDate, fDeliveryStatusLabel } from '../utils/shipping';

// CheckoutConfirmation : page de confirmation de commande
// Reçoit : rien (le numéro et le jeton de la commande sont dans l'adresse)
// Renvoie : le JSX de la page
// Pourquoi : afficher le numéro et le récapitulatif ; à chaque consultation le serveur vérifie le paiement auprès de Stripe,
//            donc une commande payée par virement passe de « en attente » à « payée » dès que le virement est reçu.
//            Le panier n'est vidé qu'après un paiement réussi.
const CheckoutConfirmation = () => {
    const [objParams] = useSearchParams();
    const { fClearCart } = useCart();
    const [objOrder, fSetObjOrder] = useState(null);
    const [blError, fSetBlError] = useState(false);
    const [blNotFound, fSetBlNotFound] = useState(false);
    const [intRetry, fSetIntRetry] = useState(0);
    const objHeadingRef = useRef(null);

    const strOrderId = objParams.get('commande');
    const strToken = objParams.get('jeton');

    // Lecture de la commande : le serveur redemande l'état du paiement à Stripe
    useEffect(() => {
        if (!strOrderId || !strToken) {
            return undefined;
        }
        let blActive = true;
        objApi.get('/orders/' + encodeURIComponent(strOrderId), { params: { token: strToken } })
            .then((objResponse) => {
                if (!blActive) {
                    return;
                }
                const objData = objResponse.data;
                if (objData.paymentState === 'PAID' && fConsumePendingOrder(objData.id)) {
                    fClearCart();
                }
                fSetObjOrder(objData);
                fSetBlError(false);
            })
            .catch((objError) => {
                if (!blActive) {
                    return;
                }
                if (objError.response && objError.response.status === 404) {
                    fSetBlNotFound(true);
                } else {
                    fSetBlError(true);
                }
            });
        return () => {
            blActive = false;
        };
    }, [strOrderId, strToken, intRetry, fClearCart]);

    // Focus sur le titre dès que le résultat est affiché
    useEffect(() => {
        if (objOrder !== null && objHeadingRef.current) {
            objHeadingRef.current.focus();
        }
    }, [objOrder]);

    if (!strOrderId || !strToken || blNotFound) {
        return (
            <main className="checkout-page">
                <h1 className="checkout-page__title" tabIndex={-1}>Commande introuvable</h1>
                <p>Ce lien de confirmation n'est pas valide.</p>
                <Link to="/" className="checkout-page__link">Retour à l'accueil</Link>
            </main>
        );
    }

    if (blError) {
        return (
            <main className="checkout-page">
                <h1 className="checkout-page__title">Confirmation de commande</h1>
                <p className="checkout-page__error" role="alert">
                    Impossible de vérifier votre paiement pour le moment. Votre commande n'est pas perdue : veuillez réessayer.
                </p>
                <button type="button" className="checkout-page__submit" onClick={() => { fSetBlError(false); fSetIntRetry(intRetry + 1); }}>
                    Réessayer
                </button>
            </main>
        );
    }

    if (objOrder === null) {
        return (
            <main className="checkout-page">
                <h1 className="checkout-page__title">Confirmation de commande</h1>
                <p role="status">Vérification de votre paiement…</p>
            </main>
        );
    }

    // Paiement non abouti (refusé, abandonné ou expiré) : page d'échec, panier intact
    if (objOrder.paymentState === 'FAILED' || objOrder.paymentState === 'OPEN') {
        return <Navigate to="/commande/echec" replace state={{ strReason: objOrder.paymentState }} />;
    }

    let strTitle = 'Merci pour votre commande';
    let objStatusMessage = (
        <p className="checkout-page__success" role="status">Votre paiement est confirmé.</p>
    );
    if (objOrder.paymentState === 'AWAITING_TRANSFER') {
        strTitle = 'Commande enregistrée';
        objStatusMessage = (
            <p className="checkout-page__notice" role="status">
                Votre commande est enregistrée : nous attendons la réception de votre virement. Cette page se met à jour
                quand le virement est reçu : revenez la consulter avec le lien de cette page.
            </p>
        );
    } else if (objOrder.paymentState === 'REFUND_REQUIRED') {
        strTitle = 'Commande à régulariser';
        objStatusMessage = (
            <p className="checkout-page__error" role="alert">
                Votre paiement a bien été reçu, mais un article n'est plus disponible en quantité suffisante. Votre commande
                ne sera pas expédiée et le montant vous sera remboursé. Indiquez le numéro de commande en nous contactant.
            </p>
        );
    }

    let objMethod = null;
    if (objOrder.paymentMethod) {
        objMethod = <p>Moyen de paiement : <strong>{fMethodLabel(objOrder.paymentMethod)}</strong></p>;
    }

    let strShippingPrice = fFormatPrice(objOrder.shipping);
    if (objOrder.shipping === 0) {
        strShippingPrice = 'Offerte';
    }

    let objRelay = null;
    if (objOrder.relayPoint) {
        objRelay = (
            <p>Point relais : <strong>{objOrder.relayPoint.name}</strong>, {objOrder.relayPoint.address}, {objOrder.relayPoint.postalCode} {objOrder.relayPoint.city}</p>
        );
    }

    // Date estimée, statut et suivi : seulement une fois la commande payée
    let objTracking = null;
    if (objOrder.trackingNumber) {
        objTracking = (
            <>
                <p>Livraison prévue entre le <strong>{fFormatDate(objOrder.estimatedDeliveryFrom)}</strong> et le <strong>{fFormatDate(objOrder.estimatedDeliveryTo)}</strong></p>
                <p>Statut de la livraison : <strong>{fDeliveryStatusLabel(objOrder.deliveryStatus)}</strong></p>
                <p>Numéro de suivi : <strong className="checkout-page__tracking">{objOrder.trackingNumber}</strong></p>
            </>
        );
    }

    return (
        <main className="checkout-page">
            <h1 className="checkout-page__title" ref={objHeadingRef} tabIndex={-1}>{strTitle}</h1>
            {objStatusMessage}
            <p>Numéro de commande : <strong>{objOrder.id}</strong></p>
            {objMethod}

            <section aria-labelledby="confirmation-recap-title" className="checkout-page__recap">
                <h2 id="confirmation-recap-title" className="checkout-page__subtitle">Récapitulatif</h2>
                <ul className="checkout-page__lines">
                    {objOrder.items.map((objLine, intIndex) => (
                        <li key={intIndex} className="checkout-page__line">
                            <span>{objLine.productName} — taille {objLine.sizeLabel} × {objLine.quantity}</span>
                            <span>{fFormatPrice(objLine.lineTotal)}</span>
                        </li>
                    ))}
                </ul>
                <p className="checkout-page__line">
                    <span>Livraison — {objOrder.shippingMethodLabel}</span>
                    <span>{strShippingPrice}</span>
                </p>
                <p className="checkout-page__total">
                    <span>Total (TVA incluse)</span>
                    <strong>{fFormatPrice(objOrder.total)}</strong>
                </p>
            </section>

            <section aria-labelledby="confirmation-delivery-title" className="checkout-page__recap">
                <h2 id="confirmation-delivery-title" className="checkout-page__subtitle">Livraison</h2>
                <p className="checkout-page__address">
                    {objOrder.shippingName}<br />
                    {objOrder.shippingAddress}<br />
                    {objOrder.email}
                </p>
                <p>Mode de livraison : <strong>{objOrder.shippingMethodLabel}</strong></p>
                {objRelay}
                {objTracking}
            </section>

            <Link to="/" className="checkout-page__link">Continuer mes achats</Link>
        </main>
    );
};

export default CheckoutConfirmation;
