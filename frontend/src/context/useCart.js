import { useContext } from 'react';
import CartContext from './cartContextObject';

// useCart : donne accès au panier du visiteur et aux fonctions pour le modifier
// Reçoit : rien
// Renvoie : { tbItems, intCount, fAddItem, fSetQuantity, fRemoveItem, fRemoveProduct, fClearCart }
// Pourquoi : éviter de répéter useContext dans chaque composant
const useCart = () => {
    return useContext(CartContext);
};

export default useCart;
