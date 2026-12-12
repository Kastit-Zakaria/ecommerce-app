import { useState, useEffect, useCallback } from 'react';
import CartContext from './cartContextObject';

// Clé du panier dans le stockage local du navigateur
const STR_CART_KEY = 'sera-panier';

// fReadStoredCart : relit le panier enregistré dans le navigateur
// Reçoit : rien
// Renvoie : le tableau des lignes du panier (vide si rien n'est enregistré ou si la donnée est illisible)
// Pourquoi : retrouver le panier après un rechargement de la page ou à la visite suivante
const fReadStoredCart = () => {
    try {
        const strStored = localStorage.getItem(STR_CART_KEY);
        if (strStored === null) {
            return [];
        }
        const tbStored = JSON.parse(strStored);
        if (Array.isArray(tbStored)) {
            return tbStored;
        }
        return [];
    } catch {
        // Stockage indisponible (navigation privée stricte) ou donnée abîmée : on repart d'un panier vide
        return [];
    }
};

// CartProvider : garde le panier du visiteur pour toute l'application
// Reçoit : children (les composants de l'application)
// Renvoie : le contexte du panier autour des enfants
// Pourquoi : ajouter au panier depuis une fiche produit et l'afficher depuis n'importe quelle page,
//            sans compte (un visiteur peut remplir son panier)
export const CartProvider = ({ children }) => {
    const [tbCartItems, fSetTbCartItems] = useState(fReadStoredCart);
    const [blCartOpen, fSetBlCartOpen] = useState(false);
    // Produit dont la fiche est ouverte depuis le panier (null si aucune)
    const [intDetailProductId, fSetIntDetailProductId] = useState(null);

    // À chaque changement : enregistrer le panier dans le navigateur
    useEffect(() => {
        try {
            localStorage.setItem(STR_CART_KEY, JSON.stringify(tbCartItems));
        } catch {
            // Stockage indisponible : le panier reste utilisable jusqu'à la fermeture de l'onglet
        }
    }, [tbCartItems]);

    // fAddItem : ajoute un produit au panier, ou augmente sa quantité de 1 s'il y est déjà
    // Reçoit : objProduct (le produit renvoyé par l'API), objSize (la taille choisie, ou null si le produit n'en a pas)
    // Renvoie : rien
    // Pourquoi : US9 ; une même référence dans deux tailles différentes forme deux lignes distinctes
    const fAddItem = useCallback((objProduct, objSize) => {
        let intSizeId = null;
        let strSizeLabel = '';
        if (objSize !== null) {
            intSizeId = objSize.id;
            strSizeLabel = objSize.label;
        }

        fSetTbCartItems((tbPrevious) => {
            let blFound = false;
            const tbNext = tbPrevious.map((objItem) => {
                if (objItem.intProductId === objProduct.id && objItem.intSizeId === intSizeId) {
                    blFound = true;
                    return { ...objItem, intQuantity: objItem.intQuantity + 1 };
                }
                return objItem;
            });

            if (blFound) {
                return tbNext;
            }

            return [
                ...tbPrevious,
                {
                    intProductId: objProduct.id,
                    strName: objProduct.name,
                    strImageUrl: objProduct.imageUrl,
                    flUnitPrice: objProduct.price,
                    intSizeId: intSizeId,
                    strSizeLabel: strSizeLabel,
                    intQuantity: 1,
                },
            ];
        });
    }, []);

    // fOpenCart / fCloseCart : affiche ou ferme la fenêtre du panier
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : le panier s'ouvre depuis l'icône de l'en-tête (US8) et après un ajout (US9)
    const fOpenCart = useCallback(() => {
        fSetBlCartOpen(true);
    }, []);

    const fCloseCart = useCallback(() => {
        fSetBlCartOpen(false);
    }, []);

    // fShowProductDetail : ferme le panier et ouvre la fiche d'un de ses produits
    // Reçoit : intProductId (l'identifiant du produit cliqué)
    // Renvoie : rien
    // Pourquoi : US8, un clic sur le nom d'un produit du panier affiche ses détails, sur n'importe quelle page
    const fShowProductDetail = useCallback((intProductId) => {
        fSetBlCartOpen(false);
        fSetIntDetailProductId(intProductId);
    }, []);

    // fCloseProductDetail : ferme la fiche ouverte depuis le panier
    // Reçoit : rien
    // Renvoie : rien
    // Pourquoi : fournir la fonction de fermeture à la fiche produit
    const fCloseProductDetail = useCallback(() => {
        fSetIntDetailProductId(null);
    }, []);

    // Nombre d'articles (somme des quantités) et prix total du panier
    let intItemCount = 0;
    let flCartTotal = 0;
    tbCartItems.forEach((objItem) => {
        intItemCount = intItemCount + objItem.intQuantity;
        flCartTotal = flCartTotal + objItem.flUnitPrice * objItem.intQuantity;
    });

    return (
        <CartContext.Provider
            value={{
                tbCartItems,
                intItemCount,
                flCartTotal,
                blCartOpen,
                intDetailProductId,
                fAddItem,
                fOpenCart,
                fCloseCart,
                fShowProductDetail,
                fCloseProductDetail,
            }}
        >
            {children}
        </CartContext.Provider>
    );
};
