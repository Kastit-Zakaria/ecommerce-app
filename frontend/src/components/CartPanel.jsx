import { useRef } from 'react';
import useCart from '../context/useCart';
import useModalBehavior from '../hooks/useModalBehavior';
import fFormatPrice from '../utils/formatPrice';

// CartPanel : fenêtre latérale qui affiche le contenu du panier
// Reçoit : rien (le panier vient du contexte)
// Renvoie : le JSX de la fenêtre du panier
// Pourquoi : US8, consulter son panier depuis n'importe quelle page sans la recharger
const CartPanel = () => {
    const { tbCartItems, flCartTotal, fCloseCart, fShowProductDetail } = useCart();
    const objDialogRef = useRef(null);

    // 0. Même comportement que les autres fenêtres : focus, Échap, piège de Tab, page bloquée
    useModalBehavior(objDialogRef, objDialogRef, fCloseCart);

    // 1. Choisir ce qu'on affiche : message si le panier est vide, sinon la liste et le total
    let objContent;
    if (tbCartItems.length === 0) {
        objContent = <p className="cart-panel__empty">Votre panier est vide.</p>;
    } else {
        objContent = (
            <>
                <ul className="cart-panel__list">
                    {tbCartItems.map((objItem) => {
                        const strKey = objItem.intProductId + '-' + objItem.intSizeId;
                        const flLineTotal = objItem.flUnitPrice * objItem.intQuantity;

                        return (
                            <li key={strKey} className="cart-panel__item">
                                {/* Image décorative : le nom du produit est juste à côté */}
                                <img className="cart-panel__image" src={objItem.strImageUrl} alt="" />

                                <div className="cart-panel__details">
                                    <button
                                        type="button"
                                        className="cart-panel__name"
                                        onClick={() => fShowProductDetail(objItem.intProductId)}
                                    >
                                        {objItem.strName}
                                    </button>

                                    <dl className="cart-panel__facts">
                                        {objItem.strSizeLabel !== '' && (
                                            <div className="cart-panel__fact">
                                                <dt>Taille</dt>
                                                <dd>{objItem.strSizeLabel}</dd>
                                            </div>
                                        )}
                                        <div className="cart-panel__fact">
                                            <dt>Quantité</dt>
                                            <dd>{objItem.intQuantity}</dd>
                                        </div>
                                        <div className="cart-panel__fact">
                                            <dt>Prix unitaire</dt>
                                            <dd>{fFormatPrice(objItem.flUnitPrice)}</dd>
                                        </div>
                                        <div className="cart-panel__fact cart-panel__fact--total">
                                            <dt>Total</dt>
                                            <dd>{fFormatPrice(flLineTotal)}</dd>
                                        </div>
                                    </dl>
                                </div>
                            </li>
                        );
                    })}
                </ul>

                <p className="cart-panel__total">
                    <span>Total du panier</span>
                    <span>{fFormatPrice(flCartTotal)}</span>
                </p>
            </>
        );
    }

    // 2. Structure : fond sombre + fenêtre collée à droite de l'écran
    return (
        <div className="cart-panel">
            <div className="cart-panel__backdrop" onClick={fCloseCart}></div>

            <div
                ref={objDialogRef}
                tabIndex={-1}
                className="cart-panel__dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="cart-panel-title"
            >
                <div className="cart-panel__header">
                    <h2 className="cart-panel__title" id="cart-panel-title">Mon panier</h2>
                    <button type="button" className="cart-panel__close" onClick={fCloseCart} aria-label="Fermer">
                        ✕
                    </button>
                </div>
                {objContent}
            </div>
        </div>
    );
};

export default CartPanel;
