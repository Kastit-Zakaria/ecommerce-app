import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import Checkout from './Checkout';
import { CartProvider } from '../context/CartContext';
import { AuthProvider } from '../context/AuthContext';
import objApi from '../services/api';
import { fGoToExternal } from '../utils/redirect';

// Simulation d'axios et de la redirection vers Stripe : aucun appel réseau réel
vi.mock('../services/api', () => ({
    default: { get: vi.fn(), post: vi.fn() },
}));
vi.mock('../utils/redirect', () => ({
    fGoToExternal: vi.fn(),
}));

const objPull = {
    id: 10, name: 'Pull Noah', price: 49.9, stock: 5,
    sizes: [{ id: 1, label: 'M' }, { id: 2, label: 'L' }],
};

const objMember = {
    firstName: 'Camille', lastName: 'Martin', email: 'camille@exemple.be',
    address: 'Rue Neuve 20', postalCode: '1000', city: 'Bruxelles',
};

// fRender : affiche l'étape de commande avec le panier et la session
// Reçoit : objUser (le membre connecté, ou null pour un visiteur), blWithCart (panier rempli ou vide)
// Renvoie : rien
// Pourquoi : tester l'étape de commande dans ses deux situations
const fRender = (objUser, blWithCart) => {
    if (blWithCart) {
        localStorage.setItem('sera-cart', JSON.stringify([{ intProductId: 10, intSizeId: 2, intQuantity: 2 }]));
    }
    objApi.get.mockImplementation((strUrl) => {
        if (strUrl === '/auth/me') {
            if (objUser === null) {
                return Promise.reject({ response: { status: 401 } });
            }
            return Promise.resolve({ data: objUser });
        }
        return Promise.resolve({ data: objPull });
    });
    render(
        <MemoryRouter initialEntries={['/commande']}>
            <CartProvider>
                <AuthProvider>
                    <Routes>
                        <Route path="/commande" element={<Checkout />} />
                        <Route path="/commande/confirmation" element={<p>Page de confirmation</p>} />
                    </Routes>
                </AuthProvider>
            </CartProvider>
        </MemoryRouter>
    );
};

// fFillForm : remplit les cinq champs de livraison
// Reçoit : rien
// Renvoie : une promesse
// Pourquoi : simuler la saisie d'un visiteur
const fFillForm = async () => {
    const objUserEvent = userEvent.setup();
    await objUserEvent.type(screen.getByLabelText('Nom et prénom'), 'Camille Martin');
    await objUserEvent.type(screen.getByLabelText('Adresse e-mail'), 'camille@exemple.be');
    await objUserEvent.type(screen.getByLabelText('Adresse de livraison'), 'Rue Neuve 20');
    await objUserEvent.type(screen.getByLabelText('Code postal'), '1000');
    await objUserEvent.type(screen.getByLabelText('Ville'), 'Bruxelles');
    return objUserEvent;
};

describe('Étape de commande (US10)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        sessionStorage.clear();
    });

    it('affiche un message et un lien quand le panier est vide', async () => {
        fRender(null, false);
        expect(await screen.findByText('Votre panier est vide.')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Continuer mes achats' })).toHaveAttribute('href', '/');
    });

    it('affiche le récapitulatif lu dans l\'API et propose Stripe et Paysafecard (simulé)', async () => {
        fRender(null, true);
        expect(await screen.findByText(/Pull Noah — taille L × 2/)).toBeInTheDocument();
        // 2 × 49,90
        expect(screen.getByText('Total (TVA incluse)').parentElement).toHaveTextContent('99,80');
        expect(screen.getByRole('radio', { name: /Carte de crédit ou de débit, PayPal, virement bancaire/ })).toBeChecked();
        expect(screen.getByRole('radio', { name: /Paysafecard \(paiement simulé\)/ })).not.toBeChecked();
        expect(screen.getByText(/Ce moyen de paiement est simulé/)).toBeInTheDocument();
    });

    it('invite un visiteur à se connecter sans l\'obliger à créer un compte', async () => {
        fRender(null, true);
        expect(await screen.findByText(/Pas besoin de compte pour commander/)).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Se connecter' })).toBeInTheDocument();
    });

    it('préremplit les champs pour un membre connecté', async () => {
        fRender(objMember, true);
        await waitFor(() => {
            expect(screen.getByLabelText('Nom et prénom')).toHaveValue('Camille Martin');
        });
        expect(screen.getByLabelText('Adresse e-mail')).toHaveValue('camille@exemple.be');
        expect(screen.getByLabelText('Adresse de livraison')).toHaveValue('Rue Neuve 20');
        expect(screen.getByLabelText('Code postal')).toHaveValue('1000');
        expect(screen.getByLabelText('Ville')).toHaveValue('Bruxelles');
        expect(screen.queryByText(/Pas besoin de compte pour commander/)).not.toBeInTheDocument();
    });

    it('envoie uniquement des identifiants et des quantités, puis redirige vers Stripe sans vider le panier', async () => {
        objApi.post.mockResolvedValue({ data: { orderId: 7, accessToken: 'jeton', status: 'PENDING', redirectUrl: 'https://checkout.stripe.test/x' } });
        fRender(null, true);
        await screen.findByText(/Pull Noah — taille L × 2/);
        const objUserEvent = await fFillForm();

        await objUserEvent.click(screen.getByRole('button', { name: 'Commander avec obligation de paiement' }));

        await waitFor(() => {
            expect(fGoToExternal).toHaveBeenCalledWith('https://checkout.stripe.test/x');
        });
        const objBody = objApi.post.mock.calls[0][1];
        expect(objApi.post.mock.calls[0][0]).toBe('/orders');
        expect(objBody.paymentMethod).toBe('STRIPE');
        expect(objBody.email).toBe('camille@exemple.be');
        expect(objBody.items).toEqual([{ productId: 10, sizeId: 2, quantity: 2 }]);
        expect(JSON.stringify(objBody)).not.toMatch(/price|prix|49/);
        // Le panier reste intact jusqu'au retour de Stripe
        expect(localStorage.getItem('sera-cart')).not.toBeNull();
        expect(sessionStorage.getItem('sera-pending-order')).toBe('7');
    });

    it('enregistre un paiement Paysafecard simulé et mène à la confirmation', async () => {
        objApi.post.mockResolvedValue({ data: { orderId: 8, accessToken: 'abc', status: 'PAID', redirectUrl: null } });
        fRender(null, true);
        await screen.findByText(/Pull Noah — taille L × 2/);
        const objUserEvent = await fFillForm();

        await objUserEvent.click(screen.getByRole('radio', { name: /Paysafecard/ }));
        await objUserEvent.click(screen.getByRole('button', { name: 'Payer avec Paysafecard (simulé)' }));

        expect(await screen.findByText('Page de confirmation')).toBeInTheDocument();
        expect(objApi.post.mock.calls[0][1].paymentMethod).toBe('PAYSAFECARD');
        expect(fGoToExternal).not.toHaveBeenCalled();
    });

    it('affiche l\'erreur du serveur (stock) avec un lien vers le panier, sans perdre la saisie', async () => {
        objApi.post.mockRejectedValue({ response: { status: 409, data: { message: 'Stock insuffisant pour « Pull Noah ».', field: 'items' } } });
        fRender(null, true);
        await screen.findByText(/Pull Noah — taille L × 2/);
        const objUserEvent = await fFillForm();

        await objUserEvent.click(screen.getByRole('button', { name: 'Commander avec obligation de paiement' }));

        const objAlert = await screen.findByText(/Stock insuffisant pour « Pull Noah »/);
        expect(objAlert.closest('[role="alert"]')).toHaveFocus();
        expect(screen.getByRole('link', { name: 'Revenir au panier' })).toHaveAttribute('href', '/panier');
        expect(screen.getByLabelText('Ville')).toHaveValue('Bruxelles');
        expect(fGoToExternal).not.toHaveBeenCalled();
    });

    it('place le focus sur le champ désigné par le serveur', async () => {
        objApi.post.mockRejectedValue({ response: { status: 400, data: { message: "L'adresse e-mail n'est pas valide.", field: 'email' } } });
        fRender(null, true);
        await screen.findByText(/Pull Noah — taille L × 2/);
        const objUserEvent = await fFillForm();

        await objUserEvent.click(screen.getByRole('button', { name: 'Commander avec obligation de paiement' }));

        await screen.findByText("L'adresse e-mail n'est pas valide.");
        await waitFor(() => {
            expect(screen.getByLabelText('Adresse e-mail')).toHaveFocus();
        });
    });

    it('affiche un message clair quand le paiement est indisponible (clé Stripe absente)', async () => {
        objApi.post.mockRejectedValue({ response: { status: 503, data: { message: 'Le paiement en ligne est momentanément indisponible. Veuillez réessayer plus tard.' } } });
        fRender(null, true);
        await screen.findByText(/Pull Noah — taille L × 2/);
        const objUserEvent = await fFillForm();

        await objUserEvent.click(screen.getByRole('button', { name: 'Commander avec obligation de paiement' }));

        expect(await screen.findByText(/momentanément indisponible/)).toBeInTheDocument();
        expect(localStorage.getItem('sera-cart')).not.toBeNull();
    });
});
