import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Header from './Header';
import { AuthProvider } from '../context/AuthContext';
import { CartProvider } from '../context/CartContext';
import objApi from '../services/api';

// Simulation d'axios : aucun appel réseau réel
vi.mock('../services/api', () => ({
    default: { get: vi.fn(), post: vi.fn() },
}));

// fRenderHeader : affiche l'en-tête avec le panier et la session
// Reçoit : rien
// Renvoie : rien
// Pourquoi : tester l'icône panier
const fRenderHeader = () => {
    render(
        <MemoryRouter>
            <CartProvider>
                <AuthProvider>
                    <Header objSelectedCategory={null} fOnSelectCategory={vi.fn()} />
                </AuthProvider>
            </CartProvider>
        </MemoryRouter>
    );
};

describe('Header : icône panier (US8)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        objApi.get.mockImplementation((strUrl) => {
            if (strUrl === '/auth/me') {
                return Promise.reject({ response: { status: 401 } });
            }
            return Promise.resolve({ data: [] });
        });
    });

    it('mène à /panier, sans pastille quand le panier est vide', () => {
        fRenderHeader();

        const objLink = screen.getByRole('link', { name: 'Panier' });
        expect(objLink).toHaveAttribute('href', '/panier');
        expect(objLink.querySelector('.header__cart-count')).toBeNull();
    });

    it('affiche le nombre d\'articles (somme des quantités) et l\'annonce dans son nom', () => {
        localStorage.setItem('sera-cart', JSON.stringify([
            { intProductId: 10, intSizeId: 1, intQuantity: 2 },
            { intProductId: 11, intSizeId: 1, intQuantity: 1 },
        ]));

        fRenderHeader();

        const objLink = screen.getByRole('link', { name: 'Panier, 3 articles' });
        expect(objLink).toHaveTextContent('3');
    });

    it('accorde « article » au singulier pour un seul article', () => {
        localStorage.setItem('sera-cart', JSON.stringify([{ intProductId: 10, intSizeId: 1, intQuantity: 1 }]));

        fRenderHeader();

        expect(screen.getByRole('link', { name: 'Panier, 1 article' })).toBeInTheDocument();
    });
});
