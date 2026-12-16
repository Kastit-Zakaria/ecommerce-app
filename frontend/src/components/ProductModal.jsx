import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import objApi from '../services/api';
import fFormatPrice from '../utils/formatPrice';
import useModalBehavior from '../hooks/useModalBehavior';
import useCart from '../context/useCart';

// ProductModal : fenêtre de détail d'un produit (image, marque, prix, tailles, stock, ajout au panier)
// Reçoit : intProductId (identifiant du produit à charger), fOnClose (fonction pour fermer le modal)
// Renvoie : le JSX du modal
// Pourquoi : montrer la fiche complète d'un produit sans quitter la page, et l'ajouter au panier
const ProductModal = ({ intProductId, fOnClose }) => {
    const [objProduct, fSetObjProduct] = useState(null);
    const [intSelectedSize, fSetIntSelectedSize] = useState(null);
    const [strMessage, fSetStrMessage] = useState('');
    const { fAddItem } = useCart();
    const fNavigate = useNavigate();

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

    // fHandleSelectSize : retient la taille choisie
    // Reçoit : intSizeId (l'identifiant de la taille cliquée)
    // Renvoie : rien
    // Pourquoi : la taille est obligatoire pour ajouter au panier ; le message précédent n'a plus lieu d'être
    const fHandleSelectSize = (intSizeId) => {
        fSetIntSelectedSize(intSizeId);
        fSetStrMessage('');
    };

    // fHandleAddToCart : ajoute le produit dans la taille choisie, puis affiche le panier
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : exiger une taille, respecter le stock, puis fermer la fiche et aller sur la page panier
    const fHandleAddToCart = () => {
        if (intSelectedSize === null) {
            fSetStrMessage("Veuillez choisir une taille avant d'ajouter ce produit au panier.");
            return;
        }

        const strResult = fAddItem(objProduct.id, intSelectedSize, objProduct.stock);
        if (strResult === 'added') {
            fSetStrMessage('');
            fOnClose();
            fNavigate('/panier');
        } else if (strResult === 'out-of-stock') {
            fSetStrMessage('Ce produit est en rupture de stock.');
        } else if (strResult === 'max-stock') {
            fSetStrMessage('Vous avez déjà ajouté toute la quantité disponible en stock pour cette taille.');
        } else {
            fSetStrMessage('Vous avez atteint la quantité maximale pour ce produit.');
        }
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

        objContent = (
            <div className="product-modal__body">
                <img className="product-modal__image" src={objProduct.imageUrl} alt={objProduct.name} />

                <div className="product-modal__info">
                    <p className="product-modal__brand">{objProduct.brand.name}</p>
                    <h2 className="product-modal__name" id="product-modal-title">{objProduct.name}</h2>
                    <p className="product-modal__price">{fFormatPrice(objProduct.price)}</p>
                    <p className="product-modal__description">{objProduct.description}</p>

                    <div>
                        <p className="product-modal__label" id="product-modal-sizes-label">Taille</p>
                        <div className="product-modal__sizes" role="group" aria-labelledby="product-modal-sizes-label">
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
                                        aria-pressed={intSelectedSize === objSize.id}
                                        onClick={() => fHandleSelectSize(objSize.id)}
                                    >
                                        {objSize.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <p className="product-modal__stock">{strStockLabel}</p>

                    {/* Zone d'alerte toujours présente : le message est annoncé à son apparition */}
                    <div role="alert" className="product-modal__alert">
                        {strMessage !== '' && <p className="product-modal__error">{strMessage}</p>}
                    </div>

                    <button type="button" className="product-modal__add" onClick={fHandleAddToCart}>
                        Ajouter au panier
                    </button>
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