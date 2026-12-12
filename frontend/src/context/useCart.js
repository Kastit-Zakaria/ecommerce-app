import { useContext } from 'react';
import CartContext from './cartContextObject';

// useCart : donne accès au panier et aux fonctions pour le remplir et l'afficher
// Reçoit : rien
// Renvoie : { tbCartItems, intItemCount, flCartTotal, blCartOpen, intDetailProductId,
//            fAddItem, fOpenCart, fCloseCart, fShowProductDetail, fCloseProductDetail }
// Pourquoi : éviter de répéter useContext dans chaque composant
const useCart = () => {
    return useContext(CartContext);
};

export default useCart;
