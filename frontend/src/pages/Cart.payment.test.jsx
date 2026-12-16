import { describe, it, expect, vi } from 'vitest';
import objApi from '../services/api';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Cart from './Cart';
import { CartProvider } from '../context/CartContext';

// Simulation d'axios : aucun appel réseau réel
vi.mock('../services/api', () => ({
    default: { get: vi.fn() },
}));

describe('Panier : retour d\'un paiement annulé (US10)', () => {
    it('affiche un message quand le paiement Stripe a été annulé, panier conservé', () => {
        objApi.get.mockResolvedValue({ data: { id: 10, name: 'Pull Noah', price: 49.9, stock: 5, imageUrl: '/pull.jpg', brand: { id: 1, name: 'Marque' }, sizes: [{ id: 1, label: 'M' }] } });
        localStorage.setItem('sera-cart', JSON.stringify([{ intProductId: 10, intSizeId: 1, intQuantity: 1 }]));
        render(
            <MemoryRouter initialEntries={['/panier?paiement=annule']}>
                <CartProvider><Cart /></CartProvider>
            </MemoryRouter>
        );

        expect(screen.getByText(/Le paiement a été annulé/)).toBeInTheDocument();
        expect(localStorage.getItem('sera-cart')).not.toBeNull();
    });

    it('n\'affiche aucun message sans paramètre d\'annulation', () => {
        render(
            <MemoryRouter initialEntries={['/panier']}>
                <CartProvider><Cart /></CartProvider>
            </MemoryRouter>
        );

        expect(screen.queryByText(/Le paiement a été annulé/)).not.toBeInTheDocument();
    });
});
