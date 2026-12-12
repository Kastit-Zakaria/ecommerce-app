import { useState, useEffect, useRef } from 'react';
import objApi from '../services/api';
import fFormatPrice from '../utils/formatPrice';
import useModalBehavior from '../hooks/useModalBehavior';
import useCart from '../context/useCart';

// ProductModal : fenêtre de détail d'un produit (image, marque, prix, tailles, stock)
// Reçoit : intProductId (identifiant du produit à charger), fOnClose (fonction pour fermer le modal)
// Renvoie : le JSX du modal
// Pourquoi : montrer la fiche complète d'un produit sans quitter l'accueil
const ProductModal = ({ intProductId, fOnClose }) => {
    const [objProduct, fSetObjProduct] = useState(null);
    const [intSelectedSize, fSetIntSelectedSize] = useState(null);
    const { fAddItem, fOpenCart } = useCart();

    const objDialogRef = useRef(null);

    // 0. Comportement de fenêtre partagé avec la connexion et l'inscription : focus sur la fenêtre à l'ouverture
    //    et retour au bouton d'origine à la fermeture, Échap, piège de Tab, blocage du défilement de la page
    useModalBehavior(objDialogRef, objDialogRef, fOnClose);

    // 1. Charger le produit depuis l'API
    useEffect(() => {
        objApi.get(`/products/${intProductId}`)
            .then((objResponse) => {
                fSetObjProduct(objResponse.data);
            })
            .catch((objError) => {
                console.error('Erreur lors du chargement du produit :', objError);
            });
    }, [intProductId]);

    // fHandleAddToCart : ajoute le produit (dans la taille choisie) au panier, puis affiche le panier
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : US9, après le clic la fiche se ferme et le contenu du panier s'affiche
    const fHandleAddToCart = () => {
        let objSize = null;
        objProduct.sizes.forEach((objCandidate) => {
            if (objCandidate.id === intSelectedSize) {
                objSize = objCandidate;
            }
        });

        fAddItem(objProduct, objSize);
        fOnClose();
        fOpenCart();
    };

    // 2. Choisir ce qu'on affiche
    let objContent;
    if (objProduct === null) {
        objContent = <p className="product-modal__loading">Chargement…</p>;
    } else {
        let strStockLabel = 'En stock';
        if (objProduct.stock === 0) {
            strStockLabel = 'Rupture de stock';
        }

        // Le bouton « Ajouter au panier » reste grisé tant qu'une taille n'est pas choisie, ou si le produit est épuisé
        let blAddDisabled = false;
        let strAddHint = '';
        if (objProduct.stock === 0) {
            blAddDisabled = true;
            strAddHint = 'Cet article est en rupture de stock.';
        } else if (objProduct.sizes.length > 0 && intSelectedSize === null) {
            blAddDisabled = true;
            strAddHint = 'Choisissez une taille pour ajouter cet article au panier.';
        }

        objContent = (
            <div className="product-modal__body">
                <img className="product-modal__image" src={objProduct.imageUrl} alt={objProduct.name} />

                <div className="product-modal__info">
                    <p className="product-modal__brand">{objProduct.brand.name}</p>
                    <h2 className="product-modal__name" id="product-modal-title">{objProduct.name}</h2>
                    <p className="product-modal__price">{fFormatPrice(objProduct.price)}</p>
                    <p className="product-modal__description">{objProduct.description}</p>

                    <div>
                        <p className="product-modal__label">Taille</p>
                        <div className="product-modal__sizes">
                            {objProduct.sizes.map((objSize) => {
                                let strClassName = 'product-modal__size';
                                if (intSelectedSize === objSize.id) {
                                    strClassName = 'product-modal__size product-modal__size--active';
                                }

                                return (
                                    <button
                                        key={objSize.id}
                                        type="button"
                                        className={strClassName}
                                        onClick={() => fSetIntSelectedSize(objSize.id)}
                                    >
                                        {objSize.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <p className="product-modal__stock">{strStockLabel}</p>

                    <button
                        type="button"
                        className="product-modal__add"
                        disabled={blAddDisabled}
                        aria-describedby="product-modal-add-hint"
                        onClick={fHandleAddToCart}
                    >
                        Ajouter au panier
                    </button>
                    {/* Explique pourquoi le bouton est grisé (vide, donc masqué, quand il est utilisable) */}
                    <p className="product-modal__hint" id="product-modal-add-hint">
                        {strAddHint}
                    </p>
                </div>
            </div>
        );
    }

    // 3. Structure du modal : fond sombre + fenêtre
    return (
        <div className="product-modal">
            <div className="product-modal__backdrop" onClick={fOnClose}></div>

            <div
                ref={objDialogRef}
                tabIndex={-1}
                className="product-modal__dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="product-modal-title"
            >
                <button type="button" className="product-modal__close" onClick={fOnClose} aria-label="Fermer">
                    ✕
                </button>
                {objContent}
            </div>
        </div>
    );
};

export default ProductModal;