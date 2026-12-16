import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CheckoutFailure from './CheckoutFailure';

describe('Paiement non abouti (US10)', () => {
    it('explique l\'échec, rassure sur le panier et propose de réessayer', () => {
        render(<MemoryRouter><CheckoutFailure /></MemoryRouter>);

        const objHeading = screen.getByRole('heading', { name: 'Paiement non abouti' });
        expect(objHeading).toHaveFocus();
        expect(screen.getByRole('alert')).toHaveTextContent(/Votre panier est conservé/);
        expect(screen.getByRole('link', { name: 'Réessayer ma commande' })).toHaveAttribute('href', '/commande');
        expect(screen.getByRole('link', { name: 'Retourner au panier' })).toHaveAttribute('href', '/panier');
    });
});
