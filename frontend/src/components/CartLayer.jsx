import useCart from '../context/useCart';
import CartPanel from './CartPanel';
import ProductModal from './ProductModal';

// CartLayer : affiche, par-dessus la page en cours, la fenêtre du panier ou la fiche d'un produit du panier
// Reçoit : rien (l'état vient du contexte du panier)
// Renvoie : le JSX des fenêtres ouvertes, ou rien
// Pourquoi : le panier et ses fiches produit doivent s'ouvrir depuis n'importe quelle page (US8)
const CartLayer = () => {
    const { blCartOpen, intDetailProductId, fCloseProductDetail } = useCart();

    return (
        <>
            {blCartOpen && <CartPanel />}
            {intDetailProductId !== null && (
                <ProductModal intProductId={intDetailProductId} fOnClose={fCloseProductDetail} />
            )}
        </>
    );
};

export default CartLayer;
