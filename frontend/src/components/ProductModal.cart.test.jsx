import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ProductModal from './ProductModal';
import { CartProvider } from '../context/CartContext';
import objApi from '../services/api';

// Simulation d'axios : aucun appel réseau réel
vi.mock('../services/api', () => ({
    default: { get: vi.fn() },
}));

const objProduct = {
    id: 10,
    name: 'Pull Noah',
    description: 'Un pull.',
    price: 49.9,
    stock: 2,
    imageUrl: '/pull.jpg',
    brand: { id: 1, name: 'Marque Test' },
    sizes: [{ id: 1, label: 'M' }, { id: 2, label: 'L' }],
};

// fRenderModal : affiche la fiche sur une page d'accueil factice, avec une page /panier factice
// Reçoit : fOnClose (fonction de fermeture)
// Renvoie : rien
// Pourquoi : vérifier la navigation vers /panier après l'ajout
const fRenderModal = (fOnClose) => {
    render(
        <MemoryRouter initialEntries={['/']}>
            <CartProvider>
                <Routes>
                    <Route path="/" element={<ProductModal intProductId={10} fOnClose={fOnClose} />} />
                    <Route path="/panier" element={<p>Page panier</p>} />
                </Routes>
            </CartProvider>
        </MemoryRouter>
    );
};

describe('ProductModal : ajout au panier (US9)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        objApi.get.mockResolvedValue({ data: objProduct });
    });

    it('le bouton « Ajouter au panier » est actif', async () => {
        fRenderModal(vi.fn());
        await screen.findByRole('heading', { name: 'Pull Noah' });

        expect(screen.getByRole('button', { name: 'Ajouter au panier' })).toBeEnabled();
    });

    it('exige le choix d\'une taille : message clair et rien dans le panier', async () => {
        const fOnClose = vi.fn();
        fRenderModal(fOnClose);
        await screen.findByRole('heading', { name: 'Pull Noah' });

        await userEvent.click(screen.getByRole('button', { name: 'Ajouter au panier' }));

        expect(screen.getByRole('alert')).toHaveTextContent("Veuillez choisir une taille avant d'ajouter ce produit au panier.");
        expect(fOnClose).not.toHaveBeenCalled();
        expect(localStorage.getItem('sera-cart')).toBeNull();
        expect(screen.queryByText('Page panier')).not.toBeInTheDocument();
    });

    it('efface le message quand une taille est choisie', async () => {
        fRenderModal(vi.fn());
        await screen.findByRole('heading', { name: 'Pull Noah' });
        await userEvent.click(screen.getByRole('button', { name: 'Ajouter au panier' }));

        await userEvent.click(screen.getByRole('button', { name: 'L' }));

        expect(screen.getByRole('alert')).toBeEmptyDOMElement();
    });

    it('ajoute le produit dans la taille choisie, ferme la fiche et ouvre /panier', async () => {
        const fOnClose = vi.fn();
        fRenderModal(fOnClose);
        await screen.findByRole('heading', { name: 'Pull Noah' });

        await userEvent.click(screen.getByRole('button', { name: 'L' }));
        await userEvent.click(screen.getByRole('button', { name: 'Ajouter au panier' }));

        expect(fOnClose).toHaveBeenCalled();
        expect(await screen.findByText('Page panier')).toBeInTheDocument();
        expect(JSON.parse(localStorage.getItem('sera-cart'))).toEqual([{ intProductId: 10, intSizeId: 2, intQuantity: 1 }]);
    });

    it('augmente la quantité de 1 si le produit est déjà dans le panier', async () => {
        localStorage.setItem('sera-cart', JSON.stringify([{ intProductId: 10, intSizeId: 2, intQuantity: 1 }]));
        fRenderModal(vi.fn());
        await screen.findByRole('heading', { name: 'Pull Noah' });

        await userEvent.click(screen.getByRole('button', { name: 'L' }));
        await userEvent.click(screen.getByRole('button', { name: 'Ajouter au panier' }));

        expect(JSON.parse(localStorage.getItem('sera-cart'))).toEqual([{ intProductId: 10, intSizeId: 2, intQuantity: 2 }]);
    });

    it('refuse un ajout qui dépasserait le stock', async () => {
        localStorage.setItem('sera-cart', JSON.stringify([{ intProductId: 10, intSizeId: 2, intQuantity: 2 }]));
        const fOnClose = vi.fn();
        fRenderModal(fOnClose);
        await screen.findByRole('heading', { name: 'Pull Noah' });

        await userEvent.click(screen.getByRole('button', { name: 'L' }));
        await userEvent.click(screen.getByRole('button', { name: 'Ajouter au panier' }));

        expect(screen.getByRole('alert')).toHaveTextContent('toute la quantité disponible en stock');
        expect(fOnClose).not.toHaveBeenCalled();
        expect(JSON.parse(localStorage.getItem('sera-cart'))[0].intQuantity).toBe(2);
    });

    it('en rupture de stock : le bouton reste actif et un message l\'explique', async () => {
        objApi.get.mockResolvedValue({ data: { ...objProduct, stock: 0 } });
        const fOnClose = vi.fn();
        fRenderModal(fOnClose);
        await screen.findByRole('heading', { name: 'Pull Noah' });

        await userEvent.click(screen.getByRole('button', { name: 'M' }));
        const objButton = screen.getByRole('button', { name: 'Ajouter au panier' });
        expect(objButton).toBeEnabled();
        await userEvent.click(objButton);

        expect(screen.getByRole('alert')).toHaveTextContent('Ce produit est en rupture de stock.');
        expect(fOnClose).not.toHaveBeenCalled();
        expect(localStorage.getItem('sera-cart')).toBeNull();
    });
});
