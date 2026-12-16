import { useEffect } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';
import { CartProvider } from './CartContext';
import { AuthProvider } from './AuthContext';
import useCart from './useCart';
import useAuth from './useAuth';
import objApi from '../services/api';

// Simulation d'axios : aucun appel réseau réel
vi.mock('../services/api', () => ({
    default: { get: vi.fn(), post: vi.fn() },
}));

const objMember = { firstName: 'Camille', lastName: 'Dupont', email: 'c@exemple.com' };

// objCartRef / objAuthRef : donnent accès au panier et à la session depuis les tests
let objCartRef = null;
let objAuthRef = null;

// Probe : composant d'observation qui expose le panier et la session aux tests
// Reçoit : rien
// Renvoie : le nombre d'articles et le nombre de lignes affichés
// Pourquoi : lire et modifier le contexte comme le ferait un composant de l'application
const Probe = () => {
    const objCart = useCart();
    const objAuth = useAuth();
    useEffect(() => {
        objCartRef = objCart;
        objAuthRef = objAuth;
    });
    return <p>Articles : {objCart.intCount} / Lignes : {objCart.tbItems.length}</p>;
};

// fRenderCart : affiche la sonde dans le panier (et la session si demandé)
// Reçoit : blWithAuth (true pour ajouter AuthProvider)
// Renvoie : le résultat de render
// Pourquoi : un « visiteur » = un navigateur = un localStorage ; un nouveau rendu après localStorage.clear() est un autre visiteur
const fRenderCart = (blWithAuth = false) => {
    if (blWithAuth) {
        return render(<CartProvider><AuthProvider><Probe /></AuthProvider></CartProvider>);
    }
    return render(<CartProvider><Probe /></CartProvider>);
};

describe('CartContext', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        objApi.get.mockRejectedValue({ response: { status: 401 } });
    });

    it('ajoute un produit : une ligne de quantité 1', () => {
        fRenderCart();

        let strResult;
        act(() => { strResult = objCartRef.fAddItem(10, 2, 5); });

        expect(strResult).toBe('added');
        expect(objCartRef.tbItems).toEqual([{ intProductId: 10, intSizeId: 2, intQuantity: 1 }]);
        expect(screen.getByText('Articles : 1 / Lignes : 1')).toBeInTheDocument();
    });

    it('augmente la quantité de 1 si le produit est déjà dans le panier avec la même taille', () => {
        fRenderCart();

        act(() => { objCartRef.fAddItem(10, 2, 5); });
        act(() => { objCartRef.fAddItem(10, 2, 5); });

        expect(objCartRef.tbItems).toEqual([{ intProductId: 10, intSizeId: 2, intQuantity: 2 }]);
    });

    it('crée une ligne par taille : même produit, deux tailles, deux lignes', () => {
        fRenderCart();

        act(() => { objCartRef.fAddItem(10, 1, 5); });
        act(() => { objCartRef.fAddItem(10, 2, 5); });

        expect(objCartRef.tbItems).toHaveLength(2);
        expect(screen.getByText('Articles : 2 / Lignes : 2')).toBeInTheDocument();
    });

    it('ne dépasse jamais le stock du produit', () => {
        fRenderCart();

        act(() => { objCartRef.fAddItem(10, 2, 2); });
        act(() => { objCartRef.fAddItem(10, 2, 2); });
        let strResult;
        act(() => { strResult = objCartRef.fAddItem(10, 2, 2); });

        expect(strResult).toBe('max-stock');
        expect(objCartRef.tbItems[0].intQuantity).toBe(2);
    });

    it("refuse l'ajout d'un produit en rupture de stock", () => {
        fRenderCart();

        let strResult;
        act(() => { strResult = objCartRef.fAddItem(10, 2, 0); });

        expect(strResult).toBe('out-of-stock');
        expect(objCartRef.tbItems).toEqual([]);
    });

    it('modifie la quantité ; une quantité inférieure à 1 supprime la ligne', () => {
        fRenderCart();
        act(() => { objCartRef.fAddItem(10, 2, 9); });

        act(() => { objCartRef.fSetQuantity(10, 2, 4); });
        expect(objCartRef.tbItems[0].intQuantity).toBe(4);

        act(() => { objCartRef.fSetQuantity(10, 2, 0); });
        expect(objCartRef.tbItems).toEqual([]);
    });

    it('supprime une ligne sans toucher aux autres', () => {
        fRenderCart();
        act(() => { objCartRef.fAddItem(10, 1, 5); });
        act(() => { objCartRef.fAddItem(11, 1, 5); });

        act(() => { objCartRef.fRemoveItem(10, 1); });

        expect(objCartRef.tbItems).toEqual([{ intProductId: 11, intSizeId: 1, intQuantity: 1 }]);
    });

    it('ne mémorise que des identifiants et des quantités, jamais de prix', () => {
        fRenderCart();
        act(() => { objCartRef.fAddItem(10, 2, 5); });

        const objStored = JSON.parse(localStorage.getItem('sera-cart'));

        expect(objStored).toEqual([{ intProductId: 10, intSizeId: 2, intQuantity: 1 }]);
        expect(localStorage.getItem('sera-cart')).not.toMatch(/price|prix|name|nom/i);
    });

    it('retrouve le panier mémorisé après un rechargement', () => {
        localStorage.setItem('sera-cart', JSON.stringify([{ intProductId: 10, intSizeId: 2, intQuantity: 3 }]));

        fRenderCart();

        expect(screen.getByText('Articles : 3 / Lignes : 1')).toBeInTheDocument();
    });

    it('ignore un contenu illisible ou falsifié dans le navigateur', () => {
        localStorage.setItem('sera-cart', JSON.stringify([
            { intProductId: 'abc', intSizeId: 1, intQuantity: 1 },
            { intProductId: 10, intSizeId: 1, intQuantity: -4 },
            { intProductId: 10, intSizeId: 1, intQuantity: 2.5 },
            { intProductId: 11, intSizeId: 1, intQuantity: 100000, price: 0.01 },
            null,
        ]));

        fRenderCart();

        expect(objCartRef.tbItems).toEqual([{ intProductId: 11, intSizeId: 1, intQuantity: 99 }]);
    });

    it('repart d\'un panier vide si le contenu mémorisé n\'est pas du JSON', () => {
        localStorage.setItem('sera-cart', '{pas du json');

        fRenderCart();

        expect(screen.getByText('Articles : 0 / Lignes : 0')).toBeInTheDocument();
    });

    it('deux visiteurs ont deux paniers distincts : un autre navigateur ne voit pas le panier du premier', () => {
        // Visiteur A
        const objVisitorA = fRenderCart();
        act(() => { objCartRef.fAddItem(10, 2, 5); });
        expect(screen.getByText('Articles : 1 / Lignes : 1')).toBeInTheDocument();
        objVisitorA.unmount();
        const strStorageOfA = localStorage.getItem('sera-cart');

        // Visiteur B : autre navigateur, donc autre localStorage
        localStorage.clear();
        const objVisitorB = fRenderCart();
        expect(screen.getByText('Articles : 0 / Lignes : 0')).toBeInTheDocument();
        act(() => { objCartRef.fAddItem(11, 1, 5); });
        act(() => { objCartRef.fAddItem(11, 1, 5); });
        const strStorageOfB = localStorage.getItem('sera-cart');
        objVisitorB.unmount();

        // Le panier de A n'a pas été modifié par B, et inversement
        expect(JSON.parse(strStorageOfA)).toEqual([{ intProductId: 10, intSizeId: 2, intQuantity: 1 }]);
        expect(JSON.parse(strStorageOfB)).toEqual([{ intProductId: 11, intSizeId: 1, intQuantity: 2 }]);
    });

    it('un autre onglet qui modifie le panier est pris en compte', () => {
        fRenderCart();

        act(() => {
            localStorage.setItem('sera-cart', JSON.stringify([{ intProductId: 12, intSizeId: 1, intQuantity: 2 }]));
            window.dispatchEvent(new StorageEvent('storage', { key: 'sera-cart' }));
        });

        expect(screen.getByText('Articles : 2 / Lignes : 1')).toBeInTheDocument();
    });

    it('US5 : le panier rempli avant la connexion reste disponible après la connexion', async () => {
        objApi.post.mockResolvedValue({ data: objMember });
        fRenderCart(true);
        await waitFor(() => expect(objAuthRef.blChecking).toBe(false));
        act(() => { objCartRef.fAddItem(10, 2, 5); });

        await act(async () => { await objAuthRef.fLogin('c@exemple.com', 'secret'); });

        expect(objAuthRef.objUser).not.toBeNull();
        expect(screen.getByText('Articles : 1 / Lignes : 1')).toBeInTheDocument();
    });

    it('US5 : le panier rempli avant la création du compte reste disponible après l\'inscription', async () => {
        objApi.post.mockResolvedValue({ data: objMember });
        fRenderCart(true);
        await waitFor(() => expect(objAuthRef.blChecking).toBe(false));
        act(() => { objCartRef.fAddItem(10, 2, 5); });

        await act(async () => { await objAuthRef.fRegister({ email: 'c@exemple.com' }); });

        expect(objAuthRef.objUser).not.toBeNull();
        expect(screen.getByText('Articles : 1 / Lignes : 1')).toBeInTheDocument();
    });

    it('vide le panier à la déconnexion explicite', async () => {
        objApi.get.mockResolvedValue({ data: objMember });
        objApi.post.mockResolvedValue({});
        localStorage.setItem('sera-cart', JSON.stringify([{ intProductId: 10, intSizeId: 2, intQuantity: 1 }]));
        fRenderCart(true);
        await waitFor(() => expect(objAuthRef.objUser).not.toBeNull());

        await act(async () => { await objAuthRef.fLogout(); });

        expect(screen.getByText('Articles : 0 / Lignes : 0')).toBeInTheDocument();
        expect(localStorage.getItem('sera-cart')).toBeNull();
    });

    it("garde le panier si la déconnexion échoue (le membre reste connecté)", async () => {
        objApi.get.mockResolvedValue({ data: objMember });
        objApi.post.mockRejectedValue(new Error('réseau'));
        localStorage.setItem('sera-cart', JSON.stringify([{ intProductId: 10, intSizeId: 2, intQuantity: 1 }]));
        fRenderCart(true);
        await waitFor(() => expect(objAuthRef.objUser).not.toBeNull());

        await act(async () => { await objAuthRef.fLogout().catch(() => {}); });

        expect(screen.getByText('Articles : 1 / Lignes : 1')).toBeInTheDocument();
    });

    it('garde le panier quand la session expire (401)', async () => {
        objApi.get.mockResolvedValueOnce({ data: objMember });
        localStorage.setItem('sera-cart', JSON.stringify([{ intProductId: 10, intSizeId: 2, intQuantity: 1 }]));
        fRenderCart(true);
        await waitFor(() => expect(objAuthRef.objUser).not.toBeNull());

        objApi.get.mockRejectedValue({ response: { status: 401 } });
        await act(async () => { await objAuthRef.fRefreshProfile().catch(() => {}); });

        expect(objAuthRef.objUser).toBeNull();
        expect(screen.getByText('Articles : 1 / Lignes : 1')).toBeInTheDocument();
    });
});
