import { useState, useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import objApi from '../services/api';
import fFormatPrice from '../utils/formatPrice';
import useCart from '../context/useCart';
import ProductModal from '../components/ProductModal';
import { INT_MAX_QUANTITY } from '../utils/cartStorage';

// fLineKey : clé d'une ligne du panier (un produit dans une taille)
// Reçoit : intProductId, intSizeId
// Renvoie : une chaîne unique pour cette ligne
// Pourquoi : repérer une ligne dans la liste et retrouver son bouton « Supprimer »
const fLineKey = (intProductId, intSizeId) => {
    return intProductId + '-' + intSizeId;
};

// fMaxQuantity : quantité maximale autorisée pour un produit
// Reçoit : objProduct (le produit lu dans l'API)
// Renvoie : le stock s'il est plus petit que le plafond d'une ligne, sinon le plafond
// Pourquoi : la quantité ne peut jamais dépasser le stock
const fMaxQuantity = (objProduct) => {
    if (objProduct.stock < INT_MAX_QUANTITY) {
        return objProduct.stock;
    }
    return INT_MAX_QUANTITY;
};

// fLineCents : total d'une ligne en centimes
// Reçoit : flPrice (prix unitaire lu dans l'API), intQuantity
// Renvoie : un nombre entier de centimes
// Pourquoi : additionner des centimes entiers évite les erreurs d'arrondi des nombres décimaux
const fLineCents = (flPrice, intQuantity) => {
    return Math.round(flPrice * 100) * intQuantity;
};

// Cart : page « Panier » (accessible à tous)
// Reçoit : rien
// Renvoie : le JSX de la page
// Pourquoi : afficher les produits du panier avec leurs prix lus dans l'API, et permettre de les modifier
const Cart = () => {
    const { tbItems, fSetQuantity, fRemoveItem, fRemoveProduct } = useCart();
    // Produits lus dans l'API, indexés par identifiant : le panier ne stocke jamais de nom ni de prix
    const [objProducts, fSetObjProducts] = useState({});
    const [blLoadError, fSetBlLoadError] = useState(false);
    const [intRetry, fSetIntRetry] = useState(0);
    // Messages qui restent affichés (produit retiré, quantité ajustée)
    const [tbNotices, fSetTbNotices] = useState([]);
    // Phrase annoncée aux lecteurs d'écran après une modification
    const [strAnnounce, fSetStrAnnounce] = useState('');
    const [intModalProductId, fSetIntModalProductId] = useState(null);
    // Retour de Stripe après une annulation du paiement : le panier est conservé
    const [objParams] = useSearchParams();
    const blPaymentCancelled = objParams.get('paiement') === 'annule';

    const objHeadingRef = useRef(null);
    const objRemoveButtonsRef = useRef({});
    // Cible du focus après une suppression : { strKey } (bouton d'une autre ligne) ou { strKey: null } (titre)
    const objPendingFocusRef = useRef(null);
    // Lignes du panier à jour, lisibles depuis une réponse de l'API arrivée plus tard
    const objItemsRef = useRef(tbItems);
    useEffect(() => {
        objItemsRef.current = tbItems;
    }, [tbItems]);

    // Produits du panier dont on n'a pas encore lu les informations
    const tbMissingIds = [];
    tbItems.forEach((objItem) => {
        if (!objProducts[objItem.intProductId] && !tbMissingIds.includes(objItem.intProductId)) {
            tbMissingIds.push(objItem.intProductId);
        }
    });
    const strMissingKey = tbMissingIds.join(',');

    // 1. Lire dans l'API les produits manquants : un 404 retire le produit du panier
    useEffect(() => {
        if (strMissingKey === '') {
            return undefined;
        }

        let blActive = true;
        const tbIds = strMissingKey.split(',').map(Number);

        Promise.all(tbIds.map((intId) => {
            return objApi.get(`/products/${intId}`)
                .then((objResponse) => ({ intId, objProduct: objResponse.data }))
                .catch((objError) => ({ intId, objError }));
        })).then((tbResults) => {
            if (!blActive) {
                return;
            }

            const objLoaded = {};
            const tbNewNotices = [];
            let blError = false;

            tbResults.forEach((objResult) => {
                if (objResult.objProduct) {
                    objLoaded[objResult.intId] = objResult.objProduct;
                    return;
                }
                if (objResult.objError.response && objResult.objError.response.status === 404) {
                    fRemoveProduct(objResult.intId);
                    tbNewNotices.push("Un produit de votre panier n'existe plus : il a été retiré.");
                } else {
                    blError = true;
                }
            });

            // Vérifier chaque ligne avec les données fraîches : taille disparue, rupture, stock inférieur à la quantité
            objItemsRef.current.forEach((objItem) => {
                const objProduct = objLoaded[objItem.intProductId];
                if (!objProduct) {
                    return;
                }
                const objSize = objProduct.sizes.find((objS) => objS.id === objItem.intSizeId);
                if (!objSize) {
                    fRemoveItem(objItem.intProductId, objItem.intSizeId);
                    tbNewNotices.push(objProduct.name + " : cette taille n'est plus proposée, la ligne a été retirée.");
                } else if (objProduct.stock === 0) {
                    fRemoveItem(objItem.intProductId, objItem.intSizeId);
                    tbNewNotices.push(objProduct.name + " (" + objSize.label + ") n'est plus en stock : la ligne a été retirée.");
                } else if (objItem.intQuantity > fMaxQuantity(objProduct)) {
                    fSetQuantity(objItem.intProductId, objItem.intSizeId, fMaxQuantity(objProduct));
                    tbNewNotices.push(objProduct.name + " (" + objSize.label + ") : la quantité a été ramenée à " + fMaxQuantity(objProduct) + ", le stock disponible.");
                }
            });

            fSetObjProducts((objPrevious) => ({ ...objPrevious, ...objLoaded }));
            if (tbNewNotices.length > 0) {
                fSetTbNotices((tbPrevious) => [...tbPrevious, ...tbNewNotices]);
            }
            fSetBlLoadError(blError);
        });

        // Nettoyage : une réponse tardive d'une page quittée est ignorée
        return () => {
            blActive = false;
        };
    }, [strMissingKey, intRetry, fSetQuantity, fRemoveItem, fRemoveProduct]);

    // 2. Après une suppression : focus sur le bouton de la ligne voisine, sinon sur le titre
    useEffect(() => {
        if (objPendingFocusRef.current === null) {
            return;
        }
        const strTargetKey = objPendingFocusRef.current.strKey;
        objPendingFocusRef.current = null;

        const objTarget = objRemoveButtonsRef.current[strTargetKey];
        if (strTargetKey !== null && objTarget) {
            objTarget.focus();
        } else {
            objHeadingRef.current.focus();
        }
    }, [tbItems]);

    // Lignes affichables : produit lu et taille connue
    const tbLines = [];
    tbItems.forEach((objItem) => {
        const objProduct = objProducts[objItem.intProductId];
        if (!objProduct) {
            return;
        }
        const objSize = objProduct.sizes.find((objS) => objS.id === objItem.intSizeId);
        if (!objSize) {
            return;
        }
        tbLines.push({ objItem, objProduct, objSize, strKey: fLineKey(objItem.intProductId, objItem.intSizeId) });
    });

    // fTotalCents : total du panier en centimes, éventuellement avec une quantité modifiée
    // Reçoit : strChangedKey (clé de la ligne modifiée ou ''), intNewQuantity (sa nouvelle quantité, 0 pour une suppression)
    // Renvoie : le total en centimes
    // Pourquoi : annoncer le nouveau total au moment de la modification
    const fTotalCents = (strChangedKey, intNewQuantity) => {
        let intTotal = 0;
        tbLines.forEach((objLine) => {
            let intQuantity = objLine.objItem.intQuantity;
            if (objLine.strKey === strChangedKey) {
                intQuantity = intNewQuantity;
            }
            intTotal += fLineCents(objLine.objProduct.price, intQuantity);
        });
        return intTotal;
    };

    // fRemoveLine : supprime une ligne et prépare le focus
    // Reçoit : objLine (la ligne à supprimer)
    // Renvoie : rien
    // Pourquoi : retirer le produit, annoncer le nouveau total et placer le focus sur la ligne voisine ou sur le titre
    const fRemoveLine = (objLine) => {
        const intIndex = tbLines.indexOf(objLine);
        let objNeighbour = null;
        if (intIndex + 1 < tbLines.length) {
            objNeighbour = tbLines[intIndex + 1];
        } else if (intIndex > 0) {
            objNeighbour = tbLines[intIndex - 1];
        }

        let strNeighbourKey = null;
        if (objNeighbour !== null) {
            strNeighbourKey = objNeighbour.strKey;
        }
        objPendingFocusRef.current = { strKey: strNeighbourKey };

        if (objNeighbour === null) {
            fSetStrAnnounce(objLine.objProduct.name + ' retiré du panier. Votre panier est vide.');
        } else {
            fSetStrAnnounce(objLine.objProduct.name + ' retiré du panier. Total du panier : ' + fFormatPrice(fTotalCents(objLine.strKey, 0) / 100) + '.');
        }
        fRemoveItem(objLine.objItem.intProductId, objLine.objItem.intSizeId);
    };

    // fHandleDecrease : diminue la quantité de 1 (la supprime si elle passe sous 1)
    // Reçoit : objLine (la ligne modifiée)
    // Renvoie : rien
    // Pourquoi : corriger la quantité depuis le panier
    const fHandleDecrease = (objLine) => {
        const intNewQuantity = objLine.objItem.intQuantity - 1;
        if (intNewQuantity < 1) {
            fRemoveLine(objLine);
            return;
        }
        fSetQuantity(objLine.objItem.intProductId, objLine.objItem.intSizeId, intNewQuantity);
        fSetStrAnnounce('Quantité de ' + objLine.objProduct.name + ' : ' + intNewQuantity + '. Total du panier : ' + fFormatPrice(fTotalCents(objLine.strKey, intNewQuantity) / 100) + '.');
    };

    // fHandleIncrease : augmente la quantité de 1, sans dépasser le stock
    // Reçoit : objLine (la ligne modifiée)
    // Renvoie : rien
    // Pourquoi : corriger la quantité depuis le panier
    const fHandleIncrease = (objLine) => {
        const intNewQuantity = objLine.objItem.intQuantity + 1;
        if (intNewQuantity > fMaxQuantity(objLine.objProduct)) {
            fSetStrAnnounce('Quantité maximale atteinte pour ' + objLine.objProduct.name + '.');
            return;
        }
        fSetQuantity(objLine.objItem.intProductId, objLine.objItem.intSizeId, intNewQuantity);
        fSetStrAnnounce('Quantité de ' + objLine.objProduct.name + ' : ' + intNewQuantity + '. Total du panier : ' + fFormatPrice(fTotalCents(objLine.strKey, intNewQuantity) / 100) + '.');
    };

    // fSetRemoveButtonRef : retient le bouton « Supprimer » d'une ligne
    // Reçoit : strKey (clé de la ligne)
    // Renvoie : la fonction à placer dans l'attribut ref du bouton
    // Pourquoi : pouvoir y placer le focus après la suppression d'une ligne voisine
    const fSetRemoveButtonRef = (strKey) => {
        return (objButton) => {
            if (objButton) {
                objRemoveButtonsRef.current[strKey] = objButton;
            } else {
                delete objRemoveButtonsRef.current[strKey];
            }
        };
    };

    // 3. Choisir ce qu'on affiche
    const blLoading = strMissingKey !== '' && !blLoadError;
    let objContent;
    if (tbItems.length === 0) {
        objContent = (
            <div className="cart-page__empty">
                <p>Votre panier est vide.</p>
                <Link to="/" className="cart-page__link">Continuer mes achats</Link>
            </div>
        );
    } else if (blLoadError) {
        objContent = (
            <div role="alert" className="cart-page__error">
                <p>Impossible de charger votre panier pour le moment. Veuillez réessayer.</p>
                <button
                    type="button"
                    className="cart-page__button"
                    onClick={() => {
                        fSetBlLoadError(false);
                        fSetIntRetry(intRetry + 1);
                    }}
                >
                    Réessayer
                </button>
            </div>
        );
    } else if (blLoading) {
        objContent = <p role="status" className="cart-page__loading">Chargement du panier…</p>;
    } else {
        objContent = (
            <>
                <ul className="cart-page__list">
                    {tbLines.map((objLine) => {
                        const strName = objLine.objProduct.name;
                        const intQuantity = objLine.objItem.intQuantity;
                        const blAtMax = intQuantity >= fMaxQuantity(objLine.objProduct);
                        // Au stock maximum, le bouton « + » reste focalisable (aria-disabled) et renvoie vers le message
                        const objPlusAria = {};
                        if (blAtMax) {
                            objPlusAria['aria-describedby'] = 'cart-max-' + objLine.strKey;
                        }

                        return (
                            <li key={objLine.strKey} className="cart-line">
                                <img className="cart-line__image" src={objLine.objProduct.imageUrl} alt="" />

                                <div className="cart-line__info">
                                    <button
                                        type="button"
                                        className="cart-line__name"
                                        onClick={() => fSetIntModalProductId(objLine.objProduct.id)}
                                    >
                                        {strName}
                                    </button>
                                    <p className="cart-line__size">Taille : {objLine.objSize.label}</p>
                                    <p className="cart-line__unit">Prix unitaire : {fFormatPrice(objLine.objProduct.price)}</p>
                                    {blAtMax && (
                                        <p className="cart-line__max" id={'cart-max-' + objLine.strKey}>Quantité maximale disponible atteinte.</p>
                                    )}
                                </div>

                                <div className="cart-line__quantity" role="group" aria-label={'Quantité de ' + strName + ', taille ' + objLine.objSize.label}>
                                    <button
                                        type="button"
                                        className="cart-line__step"
                                        aria-label={'Diminuer la quantité de ' + strName}
                                        onClick={() => fHandleDecrease(objLine)}
                                    >
                                        −
                                    </button>
                                    <span className="cart-line__count">
                                        <span className="visually-hidden">Quantité : </span>{intQuantity}
                                    </span>
                                    <button
                                        type="button"
                                        className="cart-line__step"
                                        aria-label={'Augmenter la quantité de ' + strName}
                                        aria-disabled={blAtMax}
                                        {...objPlusAria}
                                        onClick={() => fHandleIncrease(objLine)}
                                    >
                                        +
                                    </button>
                                </div>

                                <p className="cart-line__total">
                                    <span className="visually-hidden">Total pour ce produit : </span>
                                    {fFormatPrice(fLineCents(objLine.objProduct.price, intQuantity) / 100)}
                                </p>

                                <button
                                    type="button"
                                    ref={fSetRemoveButtonRef(objLine.strKey)}
                                    className="cart-line__remove"
                                    aria-label={'Supprimer ' + strName + ' du panier'}
                                    onClick={() => fRemoveLine(objLine)}
                                >
                                    Supprimer
                                </button>
                            </li>
                        );
                    })}
                </ul>

                <div className="cart-page__summary">
                    <p className="cart-page__total">
                        <span>Total du panier</span>
                        <strong>{fFormatPrice(fTotalCents('', 0) / 100)}</strong>
                    </p>
                    <Link to="/commande" className="cart-page__checkout">Valider ma commande</Link>
                </div>
            </>
        );
    }

    let objModal = null;
    if (intModalProductId !== null) {
        objModal = (
            <ProductModal
                intProductId={intModalProductId}
                fOnClose={() => fSetIntModalProductId(null)}
            />
        );
    }

    return (
        <main className="cart-page">
            <h1 className="cart-page__title" ref={objHeadingRef} tabIndex={-1}>Mon panier</h1>

            {blPaymentCancelled && (
                <p className="cart-page__notice" role="status">
                    Le paiement a été annulé : votre commande n'est pas confirmée et votre panier est conservé.
                </p>
            )}

            {/* Zones d'annonce toujours présentes : leur contenu est lu à l'apparition */}
            <p className="visually-hidden" aria-live="polite" aria-atomic="true">{strAnnounce}</p>
            <div role="status" className="cart-page__notices">
                {tbNotices.map((strNotice, intIndex) => (
                    <p key={intIndex} className="cart-page__notice">{strNotice}</p>
                ))}
            </div>

            {objContent}
            {objModal}
        </main>
    );
};

export default Cart;
