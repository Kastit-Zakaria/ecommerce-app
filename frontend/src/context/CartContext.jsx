import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import CartContext from './cartContextObject';
import { STR_CART_KEY, INT_MAX_QUANTITY, fReadCart, fSaveCart } from '../utils/cartStorage';

// CartProvider : garde le panier du visiteur pour toute l'application
// Reçoit : children (les composants de l'application)
// Renvoie : le contexte du panier autour des enfants
// Pourquoi : afficher le nombre d'articles dans l'en-tête et partager le panier entre la fiche produit et la page panier.
//            Le panier n'est lu et écrit que dans le navigateur du visiteur : il ne contient que des identifiants et des quantités
export const CartProvider = ({ children }) => {
    const [tbItems, fSetTbItems] = useState(() => fReadCart());
    // Copie toujours à jour des lignes : plusieurs modifications dans le même rendu partent de la bonne valeur
    const objItemsRef = useRef(tbItems);

    // fCommit : remplace le panier en mémoire et dans le navigateur
    // Reçoit : tbNewItems (la nouvelle liste de lignes)
    // Renvoie : rien
    // Pourquoi : un seul endroit où le panier change
    const fCommit = useCallback((tbNewItems) => {
        objItemsRef.current = tbNewItems;
        fSetTbItems(tbNewItems);
        fSaveCart(tbNewItems);
    }, []);

    // Un autre onglet modifie le panier : on relit le navigateur pour rester à jour
    useEffect(() => {
        // fHandleStorage : relit le panier quand le stockage change dans un autre onglet
        // Reçoit : objEvent (l'événement de stockage)
        // Renvoie : rien
        // Pourquoi : deux onglets du même visiteur montrent le même panier
        const fHandleStorage = (objEvent) => {
            if (objEvent.key !== null && objEvent.key !== STR_CART_KEY) {
                return;
            }
            const tbStored = fReadCart();
            objItemsRef.current = tbStored;
            fSetTbItems(tbStored);
        };

        window.addEventListener('storage', fHandleStorage);

        // Nettoyage : exécuté au démontage
        return () => {
            window.removeEventListener('storage', fHandleStorage);
        };
    }, []);

    // fAddItem : ajoute 1 exemplaire d'un produit dans une taille
    // Reçoit : intProductId, intSizeId, intStock (le stock du produit lu dans l'API)
    // Renvoie : 'added', 'out-of-stock' (rupture), 'max-stock' (le stock est atteint) ou 'max-quantity' (plafond de la ligne)
    // Pourquoi : ajouter depuis la fiche produit ; si la ligne existe déjà, sa quantité augmente de 1
    const fAddItem = useCallback((intProductId, intSizeId, intStock) => {
        if (intStock === 0) {
            return 'out-of-stock';
        }

        const tbCurrent = objItemsRef.current;
        const objExisting = tbCurrent.find((objItem) => {
            return objItem.intProductId === intProductId && objItem.intSizeId === intSizeId;
        });

        let intCurrentQuantity = 0;
        if (objExisting) {
            intCurrentQuantity = objExisting.intQuantity;
        }
        if (intCurrentQuantity + 1 > intStock) {
            return 'max-stock';
        }
        if (intCurrentQuantity + 1 > INT_MAX_QUANTITY) {
            return 'max-quantity';
        }

        if (objExisting) {
            fCommit(tbCurrent.map((objItem) => {
                if (objItem === objExisting) {
                    return { ...objItem, intQuantity: intCurrentQuantity + 1 };
                }
                return objItem;
            }));
        } else {
            fCommit([...tbCurrent, { intProductId, intSizeId, intQuantity: 1 }]);
        }
        return 'added';
    }, [fCommit]);

    // fSetQuantity : fixe la quantité d'une ligne
    // Reçoit : intProductId, intSizeId, intQuantity (la nouvelle quantité ; moins de 1 supprime la ligne)
    // Renvoie : rien
    // Pourquoi : augmenter ou diminuer la quantité depuis la page panier
    const fSetQuantity = useCallback((intProductId, intSizeId, intQuantity) => {
        const tbCurrent = objItemsRef.current;
        if (intQuantity < 1) {
            fCommit(tbCurrent.filter((objItem) => {
                return !(objItem.intProductId === intProductId && objItem.intSizeId === intSizeId);
            }));
            return;
        }

        const intSafeQuantity = Math.min(intQuantity, INT_MAX_QUANTITY);
        fCommit(tbCurrent.map((objItem) => {
            if (objItem.intProductId === intProductId && objItem.intSizeId === intSizeId) {
                return { ...objItem, intQuantity: intSafeQuantity };
            }
            return objItem;
        }));
    }, [fCommit]);

    // fRemoveItem : supprime une ligne du panier
    // Reçoit : intProductId, intSizeId
    // Renvoie : rien
    // Pourquoi : retirer un produit choisi
    const fRemoveItem = useCallback((intProductId, intSizeId) => {
        fSetQuantity(intProductId, intSizeId, 0);
    }, [fSetQuantity]);

    // fRemoveProduct : supprime toutes les lignes d'un produit, quelle que soit la taille
    // Reçoit : intProductId
    // Renvoie : rien
    // Pourquoi : retirer un produit qui n'existe plus
    const fRemoveProduct = useCallback((intProductId) => {
        fCommit(objItemsRef.current.filter((objItem) => objItem.intProductId !== intProductId));
    }, [fCommit]);

    // fClearCart : vide le panier
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : à la déconnexion, le panier ne doit pas être transmis à la personne suivante sur le même navigateur
    const fClearCart = useCallback(() => {
        fCommit([]);
    }, [fCommit]);

    // Nombre total d'articles (somme des quantités), affiché dans l'en-tête
    let intCount = 0;
    tbItems.forEach((objItem) => {
        intCount += objItem.intQuantity;
    });

    const objValue = useMemo(() => {
        return { tbItems, intCount, fAddItem, fSetQuantity, fRemoveItem, fRemoveProduct, fClearCart };
    }, [tbItems, intCount, fAddItem, fSetQuantity, fRemoveItem, fRemoveProduct, fClearCart]);

    return (
        <CartContext.Provider value={objValue}>
            {children}
        </CartContext.Provider>
    );
};
