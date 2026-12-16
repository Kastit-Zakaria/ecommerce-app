import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import Cart from './Cart';
import { CartProvider } from '../context/CartContext';
import objApi from '../services/api';

// Simulation d'axios : aucun appel réseau réel
vi.mock('../services/api', () => ({
    default: { get: vi.fn() },
}));

const objPull = {
    id: 10, name: 'Pull Noah', description: 'Un pull.', price: 49.9, stock: 5, imageUrl: '/pull.jpg',
    brand: { id: 1, name: 'Marque Test' }, sizes: [{ id: 1, label: 'M' }, { id: 2, label: 'L' }],
};
const objJean = {
    id: 11, name: 'Jean Léa', description: 'Un jean.', price: 79, stock: 3, imageUrl: '/jean.jpg',
    brand: { id: 1, name: 'Marque Test' }, sizes: [{ id: 1, label: 'M' }, { id: 2, label: 'L' }],
};

// fMockProducts : simule GET /products/{id}
// Reçoit : objProductsById (les produits connus de l'API, les autres répondent 404)
// Renvoie : rien
// Pourquoi : choisir le contenu de l'API pour chaque test
const fMockProducts = (objProductsById) => {
    objApi.get.mockImplementation((strUrl) => {
        const intId = Number(strUrl.replace('/products/', ''));
        if (objProductsById[intId]) {
            return Promise.resolve({ data: objProductsById[intId] });
        }
        return Promise.reject({ response: { status: 404 } });
    });
};

// fStoreCart : place des lignes dans le panier du navigateur avant l'affichage
// Reçoit : tbLines (liste de [produit, taille, quantité])
// Renvoie : rien
// Pourquoi : démarrer un test avec un panier rempli
const fStoreCart = (tbLines) => {
    localStorage.setItem('sera-cart', JSON.stringify(tbLines.map((tbLine) => {
        return { intProductId: tbLine[0], intSizeId: tbLine[1], intQuantity: tbLine[2] };
    })));
};

// fRenderCart : affiche la page panier dans le routeur et le contexte du panier
// Reçoit : rien
// Renvoie : rien
// Pourquoi : éviter de répéter la mise en place
const fRenderCart = () => {
    render(
        <MemoryRouter initialEntries={['/panier']}>
            <CartProvider>
                <Routes>
                    <Route path="/panier" element={<Cart />} />
                    <Route path="/" element={<p>Accueil</p>} />
                </Routes>
            </CartProvider>
        </MemoryRouter>
    );
};

describe('Page Panier (US8)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('affiche un message si le panier est vide, sans appeler l\'API', () => {
        fRenderCart();

        expect(screen.getByRole('heading', { name: 'Mon panier' })).toBeInTheDocument();
        expect(screen.getByText('Votre panier est vide.')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Continuer mes achats' })).toHaveAttribute('href', '/');
        expect(objApi.get).not.toHaveBeenCalled();
    });

    it('affiche nom, taille, quantité, prix unitaire, total de la ligne et total du panier', async () => {
        fMockProducts({ 10: objPull, 11: objJean });
        fStoreCart([[10, 2, 2], [11, 1, 1]]);

        fRenderCart();

        const tbRows = await screen.findAllByRole('listitem');
        expect(tbRows).toHaveLength(2);
        expect(within(tbRows[0]).getByRole('button', { name: 'Pull Noah' })).toBeInTheDocument();
        expect(within(tbRows[0]).getByText('Taille : L')).toBeInTheDocument();
        expect(within(tbRows[0]).getByText(/Prix unitaire : 49,90/)).toBeInTheDocument();
        expect(within(tbRows[0]).getByRole('group', { name: /Quantité de Pull Noah/ })).toHaveTextContent('2');
        expect(within(tbRows[0]).getByText(/99,80/)).toBeInTheDocument();
        expect(within(tbRows[1]).getByText(/Prix unitaire : 79,00/)).toBeInTheDocument();
        expect(within(tbRows[1]).getByText(/Total pour ce produit/).parentElement).toHaveTextContent('79,00');
        // 2 × 49,90 + 79,00 = 178,80
        expect(screen.getByText('Total du panier').parentElement).toHaveTextContent('178,80');
        expect(screen.getByRole('link', { name: 'Valider ma commande' })).toHaveAttribute('href', '/commande');
    });

    it('lit les noms et les prix dans l\'API : un prix falsifié dans le navigateur est sans effet', async () => {
        fMockProducts({ 10: objPull });
        localStorage.setItem('sera-cart', JSON.stringify([{ intProductId: 10, intSizeId: 1, intQuantity: 1, price: 0.01, name: 'Faux' }]));

        fRenderCart();

        expect(await screen.findByRole('button', { name: 'Pull Noah' })).toBeInTheDocument();
        expect(screen.getByText('Total du panier').parentElement).toHaveTextContent('49,90');
        expect(screen.queryByText('Faux')).not.toBeInTheDocument();
        expect(objApi.get).toHaveBeenCalledWith('/products/10');
    });

    it('le + augmente la quantité et le total, et l\'annonce dans la zone aria-live', async () => {
        fMockProducts({ 10: objPull });
        fStoreCart([[10, 1, 1]]);
        fRenderCart();
        await screen.findByRole('button', { name: 'Pull Noah' });

        await userEvent.click(screen.getByRole('button', { name: 'Augmenter la quantité de Pull Noah' }));

        expect(screen.getByRole('group', { name: /Quantité de Pull Noah/ })).toHaveTextContent('2');
        expect(screen.getByText('Total du panier').parentElement).toHaveTextContent('99,80');
        expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent('Quantité de Pull Noah : 2. Total du panier : 99,80');
        expect(JSON.parse(localStorage.getItem('sera-cart'))[0].intQuantity).toBe(2);
    });

    it('le − diminue la quantité', async () => {
        fMockProducts({ 10: objPull });
        fStoreCart([[10, 1, 3]]);
        fRenderCart();
        await screen.findByRole('button', { name: 'Pull Noah' });

        await userEvent.click(screen.getByRole('button', { name: 'Diminuer la quantité de Pull Noah' }));

        expect(screen.getByRole('group', { name: /Quantité de Pull Noah/ })).toHaveTextContent('2');
    });

    it('le − sur une quantité de 1 supprime la ligne', async () => {
        fMockProducts({ 10: objPull });
        fStoreCart([[10, 1, 1]]);
        fRenderCart();
        await screen.findByRole('button', { name: 'Pull Noah' });

        await userEvent.click(screen.getByRole('button', { name: 'Diminuer la quantité de Pull Noah' }));

        expect(screen.getByText('Votre panier est vide.')).toBeInTheDocument();
        expect(localStorage.getItem('sera-cart')).toBeNull();
    });

    it('le + s\'arrête au stock : message, bouton marqué indisponible, quantité inchangée', async () => {
        fMockProducts({ 11: objJean });
        fStoreCart([[11, 1, 3]]);
        fRenderCart();
        await screen.findByRole('button', { name: 'Jean Léa' });

        const objPlus = screen.getByRole('button', { name: 'Augmenter la quantité de Jean Léa' });
        expect(objPlus).toHaveAttribute('aria-disabled', 'true');
        expect(screen.getByText('Quantité maximale disponible atteinte.')).toBeInTheDocument();
        await userEvent.click(objPlus);

        expect(screen.getByRole('group', { name: /Quantité de Jean Léa/ })).toHaveTextContent('3');
    });

    it('supprime une ligne puis place le focus sur le bouton Supprimer de la ligne suivante', async () => {
        fMockProducts({ 10: objPull, 11: objJean });
        fStoreCart([[10, 1, 1], [11, 1, 1]]);
        fRenderCart();
        await screen.findByRole('button', { name: 'Pull Noah' });

        await userEvent.click(screen.getByRole('button', { name: 'Supprimer Pull Noah du panier' }));

        expect(screen.queryByRole('button', { name: 'Pull Noah' })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Supprimer Jean Léa du panier' })).toHaveFocus();
        expect(screen.getByText('Total du panier').parentElement).toHaveTextContent('79,00');
    });

    it('supprime la dernière ligne : focus sur le titre et message de panier vide', async () => {
        fMockProducts({ 10: objPull });
        fStoreCart([[10, 1, 1]]);
        fRenderCart();
        await screen.findByRole('button', { name: 'Pull Noah' });

        await userEvent.click(screen.getByRole('button', { name: 'Supprimer Pull Noah du panier' }));

        expect(screen.getByRole('heading', { name: 'Mon panier' })).toHaveFocus();
        expect(screen.getByText('Votre panier est vide.')).toBeInTheDocument();
    });

    it('retire un produit qui n\'existe plus (404) avec un message', async () => {
        fMockProducts({ 10: objPull });
        fStoreCart([[10, 1, 1], [99, 1, 2]]);

        fRenderCart();

        expect(await screen.findByRole('button', { name: 'Pull Noah' })).toBeInTheDocument();
        expect(screen.getByText("Un produit de votre panier n'existe plus : il a été retiré.")).toBeInTheDocument();
        expect(JSON.parse(localStorage.getItem('sera-cart'))).toEqual([{ intProductId: 10, intSizeId: 1, intQuantity: 1 }]);
    });

    it('ramène la quantité au stock disponible avec un message', async () => {
        fMockProducts({ 11: objJean });
        fStoreCart([[11, 1, 8]]);

        fRenderCart();

        expect(await screen.findByRole('button', { name: 'Jean Léa' })).toBeInTheDocument();
        expect(screen.getByText(/la quantité a été ramenée à 3/)).toBeInTheDocument();
        expect(screen.getByRole('group', { name: /Quantité de Jean Léa/ })).toHaveTextContent('3');
    });

    it('retire une ligne dont la taille n\'est plus proposée', async () => {
        fMockProducts({ 10: objPull });
        fStoreCart([[10, 9, 1]]);

        fRenderCart();

        expect(await screen.findByText(/cette taille n'est plus proposée/)).toBeInTheDocument();
        expect(screen.getByText('Votre panier est vide.')).toBeInTheDocument();
    });

    it('retire une ligne dont le produit est désormais en rupture de stock', async () => {
        fMockProducts({ 10: { ...objPull, stock: 0 } });
        fStoreCart([[10, 1, 1]]);

        fRenderCart();

        expect(await screen.findByText(/n'est plus en stock/)).toBeInTheDocument();
        expect(screen.getByText('Votre panier est vide.')).toBeInTheDocument();
    });

    it('en cas d\'erreur de l\'API : message, panier conservé, bouton Réessayer', async () => {
        objApi.get.mockRejectedValue({ response: { status: 500 } });
        fStoreCart([[10, 1, 1]]);

        fRenderCart();

        expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de charger votre panier');
        expect(localStorage.getItem('sera-cart')).not.toBeNull();

        fMockProducts({ 10: objPull });
        await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }));

        expect(await screen.findByRole('button', { name: 'Pull Noah' })).toBeInTheDocument();
    });

    it('un clic sur le nom du produit ouvre sa fiche (ProductModal)', async () => {
        fMockProducts({ 10: objPull });
        fStoreCart([[10, 1, 1]]);
        fRenderCart();

        await userEvent.click(await screen.findByRole('button', { name: 'Pull Noah' }));

        const objDialog = await screen.findByRole('dialog');
        expect(await within(objDialog).findByRole('heading', { name: 'Pull Noah' })).toBeInTheDocument();
        expect(within(objDialog).getByText('Marque Test')).toBeInTheDocument();
    });

    it('ajouter depuis la fiche ouverte dans le panier met le panier à jour', async () => {
        fMockProducts({ 10: objPull });
        fStoreCart([[10, 1, 1]]);
        fRenderCart();
        await userEvent.click(await screen.findByRole('button', { name: 'Pull Noah' }));
        const objDialog = await screen.findByRole('dialog');
        await within(objDialog).findByRole('heading', { name: 'Pull Noah' });

        await userEvent.click(within(objDialog).getByRole('button', { name: 'M' }));
        await userEvent.click(within(objDialog).getByRole('button', { name: 'Ajouter au panier' }));

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(screen.getByRole('group', { name: /Quantité de Pull Noah/ })).toHaveTextContent('2');
    });
});
