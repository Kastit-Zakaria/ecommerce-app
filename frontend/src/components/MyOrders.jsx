import { useEffect, useState } from 'react';
import objApi from '../services/api';
import fFormatPrice from '../utils/formatPrice';
import { fDeliveryStatusLabel, fPaymentStateLabel } from '../utils/shipping';

// fFormatOrderDate : met en forme la date d'une commande
// Reçoit : strDate (date et heure ISO envoyées par l'API)
// Renvoie : la date en français, par exemple « 16/12/2026 »
// Pourquoi : afficher la date de la commande dans le tableau
const fFormatOrderDate = (strDate) => {
    return new Intl.DateTimeFormat('fr-BE').format(new Date(strDate));
};

// MyOrders : section « Mes commandes » de Mon compte
// Reçoit : rien
// Renvoie : le JSX de la section
// Pourquoi : lister les commandes du membre (date, total, paiement, livraison, numéro de suivi) ;
//            les commandes passées sans compte n'y figurent pas
const MyOrders = () => {
    const [tbOrders, fSetTbOrders] = useState(null);
    const [blError, fSetBlError] = useState(false);
    const [intRetry, fSetIntRetry] = useState(0);

    // Lecture des commandes du membre connecté
    useEffect(() => {
        let blActive = true;
        objApi.get('/orders/mine')
            .then((objResponse) => {
                if (blActive && Array.isArray(objResponse.data)) {
                    fSetTbOrders(objResponse.data);
                    fSetBlError(false);
                }
            })
            .catch(() => {
                if (blActive) {
                    fSetBlError(true);
                }
            });
        return () => {
            blActive = false;
        };
    }, [intRetry]);

    let objContent = <p role="status">Chargement de vos commandes…</p>;
    if (blError) {
        objContent = (
            <>
                <p className="account-page__error" role="alert">Impossible de charger vos commandes. Veuillez réessayer.</p>
                <button type="button" onClick={() => { fSetBlError(false); fSetIntRetry(intRetry + 1); }}>Réessayer</button>
            </>
        );
    } else if (tbOrders !== null && tbOrders.length === 0) {
        objContent = <p>Vous n'avez pas encore passé de commande avec ce compte.</p>;
    } else if (tbOrders !== null) {
        objContent = (
            <table className="account-orders__table">
                <caption className="account-orders__caption">Vos commandes, de la plus récente à la plus ancienne</caption>
                <thead>
                    <tr>
                        <th scope="col">Commande</th>
                        <th scope="col">Date</th>
                        <th scope="col">Total</th>
                        <th scope="col">Paiement</th>
                        <th scope="col">Livraison</th>
                        <th scope="col">Numéro de suivi</th>
                    </tr>
                </thead>
                <tbody>
                    {tbOrders.map((objOrder) => {
                        let strTracking = '—';
                        if (objOrder.trackingNumber) {
                            strTracking = objOrder.trackingNumber;
                        }
                        return (
                            <tr key={objOrder.id}>
                                <th scope="row">n° {objOrder.id}</th>
                                <td>{fFormatOrderDate(objOrder.createdAt)}</td>
                                <td>{fFormatPrice(objOrder.total)}</td>
                                <td>{fPaymentStateLabel(objOrder.paymentState)}</td>
                                <td>{fDeliveryStatusLabel(objOrder.deliveryStatus)}</td>
                                <td className="account-orders__tracking">{strTracking}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        );
    }

    return (
        <section aria-labelledby="account-orders-title" className="account-orders">
            <h2 id="account-orders-title" className="account-page__intro">Mes commandes</h2>
            {objContent}
        </section>
    );
};

export default MyOrders;
