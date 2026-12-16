import { createContext } from 'react';

// Objet de contexte partagé entre CartProvider (qui le remplit) et useCart (qui le lit)
const CartContext = createContext(null);

export default CartContext;
