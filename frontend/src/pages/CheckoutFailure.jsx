import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';

// CheckoutFailure : page d'échec du paiement
// Reçoit : rien
// Renvoie : le JSX de la page
// Pourquoi : expliquer que la commande n'est pas confirmée et rassurer : le panier est conservé, le client peut réessayer
const CheckoutFailure = () => {
    const objHeadingRef = useRef(null);

    // Focus sur le titre à l'arrivée sur la page
    useEffect(() => {
        if (objHeadingRef.current) {
            objHeadingRef.current.focus();
        }
    }, []);

    return (
        <main className="checkout-page">
            <h1 className="checkout-page__title" ref={objHeadingRef} tabIndex={-1}>Paiement non abouti</h1>
            <p className="checkout-page__error" role="alert">
                Votre paiement n'a pas abouti et votre commande n'est pas confirmée. Votre panier est conservé : vous pouvez
                réessayer ou choisir un autre moyen de paiement.
            </p>
            <p>
                <Link to="/commande" className="checkout-page__link">Réessayer ma commande</Link>
                {' '}
                <Link to="/panier" className="checkout-page__link checkout-page__link--light">Retourner au panier</Link>
            </p>
        </main>
    );
};

export default CheckoutFailure;
