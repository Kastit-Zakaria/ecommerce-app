import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import CheckoutConfirmation from './CheckoutConfirmation';
import { CartProvider } from '../context/CartContext';
import objApi from '../services/api';

// Simulation d'axios : aucun appel réseau réel
vi.mock('../services/api', () => ({
    default: { get: vi.fn() },
}));

const fOrder = (strState, strMethod) => ({
    id: 42, status: 'PAID', paymentState: strState, paymentMethod: strMethod,
    subtotal: 99.8, shipping: 0, total: 99.8, email: 'camille@exemple.be', shippingName: 'Camille Martin',
    shippingAddress: 'Rue Neuve 20\n1000 Bruxelles', createdAt: '2026-12-16T10:00:00',
    items: [{ productName: 'Pull Noah', sizeLabel: 'L', quantity: 2, unitPrice: 49.9, lineTotal: 99.8 }],
    shippingMethod: 'HOME', shippingMethodLabel: 'Livraison à domicile', relayPoint: null,
    estimatedDeliveryFrom: '2026-12-22', estimatedDeliveryTo: '2026-12-24', deliveryStatus: 'PREPARATION',
    trackingNumber: 'SERA-ABCDEFGH2345',
});

// fRender : affiche la confirmation pour l'adresse donnée
// Reçoit : strSearch (la partie de l'adresse après le « ? »)
// Renvoie : rien
// Pourquoi : tester la page avec ou sans paramètres valides
const fRender = (strSearch) => {
    render(
        <MemoryRouter initialEntries={['/commande/confirmation' + strSearch]}>
            <CartProvider>
                <Routes>
                    <Route path="/commande/confirmation" element={<CheckoutConfirmation />} />
                    <Route path="/commande/echec" element={<p>Page d'échec</p>} />
                </Routes>
            </CartProvider>
        </MemoryRouter>
    );
};

describe('Confirmation de commande (US10)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        sessionStorage.clear();
        localStorage.setItem('sera-cart', JSON.stringify([{ intProductId: 10, intSizeId: 2, intQuantity: 2 }]));
    });

    it('affiche le mode, les frais, la fourchette de livraison, le statut et le numéro de suivi', async () => {
        objApi.get.mockResolvedValue({ data: { ...fOrder('PAID', 'CARD_CREDIT'), subtotal: 20, shipping: 4.95, total: 24.95 } });
        fRender('?commande=42&jeton=abc');

        await screen.findByRole('heading', { name: 'Merci pour votre commande' });
        expect(screen.getByText('Livraison — Livraison à domicile').parentElement).toHaveTextContent('4,95');
        expect(screen.getByText('Total (TVA incluse)').parentElement).toHaveTextContent('24,95');
        expect(screen.getByText(/Livraison prévue entre le/)).toHaveTextContent('mardi 22 décembre');
        expect(screen.getByText(/Livraison prévue entre le/)).toHaveTextContent('jeudi 24 décembre');
        expect(screen.getByText(/Statut de la livraison/)).toHaveTextContent('En préparation');
        expect(screen.getByText('SERA-ABCDEFGH2345')).toBeInTheDocument();
    });

    it('affiche le point relais choisi et « Offerte » quand les frais sont nuls', async () => {
        objApi.get.mockResolvedValue({ data: { ...fOrder('PAID', 'PAYPAL'), shippingMethod: 'RELAY', shippingMethodLabel: 'Point relais',
            relayPoint: { name: 'Librairie du Centre', address: 'Rue Neuve 45', postalCode: '1000', city: 'Bruxelles' } } });
        fRender('?commande=42&jeton=abc');

        await screen.findByRole('heading', { name: 'Merci pour votre commande' });
        expect(screen.getByText('Livraison — Point relais').parentElement).toHaveTextContent('Offerte');
        expect(screen.getByText(/Point relais :/)).toHaveTextContent('Librairie du Centre');
    });

    it("n'affiche ni suivi ni date tant que le virement n'est pas reçu", async () => {
        objApi.get.mockResolvedValue({ data: { ...fOrder('AWAITING_TRANSFER', 'SEPA_TRANSFER'), trackingNumber: null, deliveryStatus: null,
            estimatedDeliveryFrom: null, estimatedDeliveryTo: null } });
        fRender('?commande=42&jeton=abc');

        await screen.findByRole('heading', { name: 'Commande enregistrée' });
        expect(screen.queryByText(/Numéro de suivi/)).not.toBeInTheDocument();
        expect(screen.queryByText(/Livraison prévue entre/)).not.toBeInTheDocument();
    });

    it('affiche le numéro, le récapitulatif et le moyen de paiement, et vide le panier après un paiement réussi', async () => {
        sessionStorage.setItem('sera-pending-order', '42');
        objApi.get.mockResolvedValue({ data: fOrder('PAID', 'CARD_CREDIT') });
        fRender('?commande=42&jeton=abc');

        expect(await screen.findByRole('heading', { name: 'Merci pour votre commande' })).toBeInTheDocument();
        expect(screen.getByText('42')).toBeInTheDocument();
        expect(screen.getByText('Carte de crédit')).toBeInTheDocument();
        expect(screen.getByText(/Pull Noah — taille L × 2/)).toBeInTheDocument();
        expect(screen.getByText('Total (TVA incluse)').parentElement).toHaveTextContent('99,80');
        expect(screen.getByText(/Rue Neuve 20/)).toBeInTheDocument();
        expect(objApi.get).toHaveBeenCalledWith('/orders/42', { params: { token: 'abc' } });
        await waitFor(() => {
            expect(localStorage.getItem('sera-cart')).toBeNull();
        });
        expect(screen.getByRole('heading', { name: 'Merci pour votre commande' })).toHaveFocus();
    });

    it('ne vide pas le panier quand on rouvre un ancien lien de confirmation', async () => {
        objApi.get.mockResolvedValue({ data: fOrder('PAID', 'PAYPAL') });
        fRender('?commande=42&jeton=abc');

        await screen.findByRole('heading', { name: 'Merci pour votre commande' });
        expect(localStorage.getItem('sera-cart')).not.toBeNull();
    });

    it('indique clairement un paiement Paysafecard simulé', async () => {
        objApi.get.mockResolvedValue({ data: fOrder('PAID', 'PAYSAFECARD') });
        fRender('?commande=42&jeton=abc');

        expect(await screen.findByText('Paysafecard (paiement simulé)')).toBeInTheDocument();
    });

    it('annonce un virement en attente sans vider le panier', async () => {
        sessionStorage.setItem('sera-pending-order', '42');
        objApi.get.mockResolvedValue({ data: { ...fOrder('AWAITING_TRANSFER', null), status: 'PENDING' } });
        fRender('?commande=42&jeton=abc');

        expect(await screen.findByRole('heading', { name: 'Commande enregistrée' })).toBeInTheDocument();
        expect(screen.getByText(/nous attendons la réception de votre virement/)).toBeInTheDocument();
        expect(localStorage.getItem('sera-cart')).not.toBeNull();
    });

    it('envoie vers la page d\'échec quand le paiement n\'a pas abouti, panier intact', async () => {
        sessionStorage.setItem('sera-pending-order', '42');
        objApi.get.mockResolvedValue({ data: { ...fOrder('FAILED', null), status: 'CANCELLED' } });
        fRender('?commande=42&jeton=abc');

        expect(await screen.findByText("Page d'échec")).toBeInTheDocument();
        expect(localStorage.getItem('sera-cart')).not.toBeNull();
    });

    it('signale un lien invalide ou une commande introuvable', async () => {
        fRender('');
        expect(await screen.findByRole('heading', { name: 'Commande introuvable' })).toBeInTheDocument();
        expect(objApi.get).not.toHaveBeenCalled();
    });

    it('signale une commande introuvable (404)', async () => {
        objApi.get.mockRejectedValue({ response: { status: 404 } });
        fRender('?commande=42&jeton=faux');
        expect(await screen.findByRole('heading', { name: 'Commande introuvable' })).toBeInTheDocument();
    });

    it('propose de réessayer quand la vérification échoue, puis affiche la commande', async () => {
        objApi.get.mockRejectedValueOnce({ response: { status: 502 } });
        objApi.get.mockResolvedValueOnce({ data: fOrder('PAID', 'CARD_DEBIT') });
        fRender('?commande=42&jeton=abc');

        const objRetry = await screen.findByRole('button', { name: 'Réessayer' });
        expect(screen.getByRole('alert')).toHaveTextContent(/Impossible de vérifier votre paiement/);
        await userEvent.click(objRetry);

        expect(await screen.findByRole('heading', { name: 'Merci pour votre commande' })).toBeInTheDocument();
        expect(screen.getByText('Carte de débit')).toBeInTheDocument();
    });

    it('signale un remboursement à venir quand un article n\'est plus disponible', async () => {
        objApi.get.mockResolvedValue({ data: { ...fOrder('REFUND_REQUIRED', 'CARD_CREDIT'), status: 'REFUND_REQUIRED' } });
        fRender('?commande=42&jeton=abc');

        expect(await screen.findByRole('heading', { name: 'Commande à régulariser' })).toBeInTheDocument();
        expect(screen.getByRole('alert')).toHaveTextContent(/remboursé/);
    });
});
