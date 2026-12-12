import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Header from './Header';
import CartLayer from './CartLayer';
import ProductModal from './ProductModal';
import { AuthProvider } from '../context/AuthContext';
import { CartProvider } from '../context/CartContext';
import objApi from '../services/api';

// Simulation d'axios : aucun appel réseau réel
vi.mock('../services/api', () => ({
    default: { get: vi.fn(), post: vi.fn() },
}));

const objPolo = {
    id: 10,
    name: 'Polo bleu',
    description: 'Un polo en coton.',
    price: 64.9,
    stock: 4,
    imageUrl: '/polo.jpg',
    brand: { id: 1, name: 'Marque A' },
    sizes: [{ id: 1, label: 'M' }, { id: 2, label: 'L' }],
};

const objCap = {
    id: 11,
    name: 'Casquette',
    description: 'Taille unique.',
    price: 25,
    stock: 3,
    imageUrl: '/casquette.jpg',
    brand: { id: 2, name: 'Marque B' },
    sizes: [],
};

const objSoldOut = {
    id: 12,
    name: 'Veste épuisée',
    description: 'Plus disponible.',
    price: 120,
    stock: 0,
    imageUrl: '/veste.jpg',
    brand: { id: 1, name: 'Marque A' },
    sizes: [{ id: 1, label: 'M' }],
};

// fMockApi : simule les réponses de l'API (visiteur non connecté, catalogue de trois produits)
// Reçoit : rien
// Renvoie : rien
// Pourquoi : chaque test part du même catalogue
const fMockApi = () => {
    objApi.get.mockImplementation((strUrl) => {
        if (strUrl === '/auth/me') {
            return Promise.reject({ response: { status: 401 } });
        }
        if (strUrl === '/products/10') {
            return Promise.resolve({ data: objPolo });
        }
        if (strUrl === '/products/11') {
            return Promise.resolve({ data: objCap });
        }
        if (strUrl === '/products/12') {
            return Promise.resolve({ data: objSoldOut });
        }
        return Promise.resolve({ data: [] });
    });
};

// ProductOpener : boutons qui ouvrent la fiche d'un produit, comme la liste des produits de l'accueil
// Reçoit : rien
// Renvoie : le JSX des boutons et de la fiche ouverte
// Pourquoi : reproduire le parcours réel « fiche produit → Ajouter au panier »
const ProductOpener = () => {
    const [intProductId, fSetIntProductId] = useState(null);

    return (
        <>
            <button type="button" onClick={() => fSetIntProductId(10)}>Voir le polo</button>
            <button type="button" onClick={() => fSetIntProductId(11)}>Voir la casquette</button>
            <button type="button" onClick={() => fSetIntProductId(12)}>Voir la veste</button>
            {intProductId !== null && (
                <ProductModal intProductId={intProductId} fOnClose={() => fSetIntProductId(null)} />
            )}
        </>
    );
};

// fRenderShop : affiche l'en-tête, la couche du panier et les boutons d'ouverture des fiches
// Reçoit : rien
// Renvoie : rien
// Pourquoi : tester le panier comme dans l'application, avec tous ses fournisseurs de contexte
const fRenderShop = () => {
    render(
        <MemoryRouter>
            <AuthProvider>
                <CartProvider>
                    <Header objSelectedCategory={null} fOnSelectCategory={vi.fn()} />
                    <ProductOpener />
                    <CartLayer />
                </CartProvider>
            </AuthProvider>
        </MemoryRouter>
    );
};

// fAddToCart : ouvre une fiche, choisit une taille si demandé et clique sur « Ajouter au panier »
// Reçoit : strOpenLabel (texte du bouton d'ouverture), strSize (taille à choisir, ou '' pour aucune)
// Renvoie : une promesse terminée quand le panier est affiché
// Pourquoi : éviter de répéter le parcours d'ajout dans chaque test
const fAddToCart = async (strOpenLabel, strSize) => {
    await userEvent.click(screen.getByRole('button', { name: strOpenLabel }));
    const objProductDialog = await screen.findByRole('dialog');
    await within(objProductDialog).findByRole('heading', { level: 2 });
    if (strSize !== '') {
        await userEvent.click(within(objProductDialog).getByRole('button', { name: strSize }));
    }
    await userEvent.click(within(objProductDialog).getByRole('button', { name: 'Ajouter au panier' }));
    await screen.findByRole('dialog', { name: 'Mon panier' });
};

// fGetFact : lit une valeur d'une ligne du panier (Taille, Quantité, Prix unitaire, Total)
// Reçoit : objItem (l'élément <li> de la ligne), strLabel (l'intitulé cherché)
// Renvoie : le texte de la valeur
// Pourquoi : vérifier chaque information affichée pour un produit du panier
const fGetFact = (objItem, strLabel) => {
    const objTerm = within(objItem).getByText(strLabel, { selector: 'dt' });
    return objTerm.nextElementSibling.textContent;
};

describe('Panier — US9 : ajouter un produit au panier', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
        fMockApi();
    });

    it('grise « Ajouter au panier » tant qu\'aucune taille n\'est choisie, puis l\'active', async () => {
        fRenderShop();

        await userEvent.click(screen.getByRole('button', { name: 'Voir le polo' }));
        await screen.findByRole('heading', { name: 'Polo bleu' });

        expect(screen.getByRole('button', { name: 'Ajouter au panier' })).toBeDisabled();
        expect(screen.getByText('Choisissez une taille pour ajouter cet article au panier.')).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'M' }));

        expect(screen.getByRole('button', { name: 'Ajouter au panier' })).toBeEnabled();
        expect(screen.queryByText('Choisissez une taille pour ajouter cet article au panier.')).not.toBeInTheDocument();
    });

    it('grise le bouton pour un article en rupture de stock', async () => {
        fRenderShop();

        await userEvent.click(screen.getByRole('button', { name: 'Voir la veste' }));
        await screen.findByRole('heading', { name: 'Veste épuisée' });
        await userEvent.click(screen.getByRole('button', { name: 'M' }));

        expect(screen.getByRole('button', { name: 'Ajouter au panier' })).toBeDisabled();
        expect(screen.getByText('Cet article est en rupture de stock.')).toBeInTheDocument();
    });

    it('ajoute le produit, ferme la fiche et affiche le contenu du panier', async () => {
        fRenderShop();

        await fAddToCart('Voir le polo', 'L');

        expect(screen.queryByRole('heading', { name: 'Polo bleu' })).not.toBeInTheDocument();
        const tbItems = within(screen.getByRole('dialog', { name: 'Mon panier' })).getAllByRole('listitem');
        expect(tbItems).toHaveLength(1);
        expect(within(tbItems[0]).getByRole('button', { name: 'Polo bleu' })).toBeInTheDocument();
        expect(fGetFact(tbItems[0], 'Taille')).toBe('L');
        expect(fGetFact(tbItems[0], 'Quantité')).toBe('1');
    });

    it('augmente la quantité de 1 si le produit est déjà dans le panier (même taille)', async () => {
        fRenderShop();

        await fAddToCart('Voir le polo', 'M');
        await userEvent.keyboard('{Escape}');
        await fAddToCart('Voir le polo', 'M');

        const tbItems = within(screen.getByRole('dialog', { name: 'Mon panier' })).getAllByRole('listitem');
        expect(tbItems).toHaveLength(1);
        expect(fGetFact(tbItems[0], 'Quantité')).toBe('2');
        expect(fGetFact(tbItems[0], 'Total')).toMatch(/129,80/);
    });

    it('crée une ligne séparée pour une autre taille du même produit', async () => {
        fRenderShop();

        await fAddToCart('Voir le polo', 'M');
        await userEvent.keyboard('{Escape}');
        await fAddToCart('Voir le polo', 'L');

        const tbItems = within(screen.getByRole('dialog', { name: 'Mon panier' })).getAllByRole('listitem');
        expect(tbItems).toHaveLength(2);
        expect(fGetFact(tbItems[0], 'Taille')).toBe('M');
        expect(fGetFact(tbItems[1], 'Taille')).toBe('L');
    });

    it('ajoute directement un produit sans taille', async () => {
        fRenderShop();

        await fAddToCart('Voir la casquette', '');

        const tbItems = within(screen.getByRole('dialog', { name: 'Mon panier' })).getAllByRole('listitem');
        expect(tbItems).toHaveLength(1);
        expect(within(tbItems[0]).queryByText('Taille')).not.toBeInTheDocument();
    });
});

describe('Panier — US8 : afficher le contenu du panier', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
        fMockApi();
    });

    it('ouvre le panier depuis l\'icône de l\'en-tête et signale un panier vide', async () => {
        fRenderShop();

        await userEvent.click(screen.getByRole('button', { name: 'Panier' }));

        const objCart = screen.getByRole('dialog', { name: 'Mon panier' });
        expect(within(objCart).getByText('Votre panier est vide.')).toBeInTheDocument();
        expect(within(objCart).queryByText('Total du panier')).not.toBeInTheDocument();
    });

    it('affiche pour chaque produit le nom, la quantité, le prix unitaire et le total de la ligne', async () => {
        fRenderShop();

        await fAddToCart('Voir le polo', 'M');
        await userEvent.keyboard('{Escape}');
        await fAddToCart('Voir le polo', 'M');

        const objItem = within(screen.getByRole('dialog', { name: 'Mon panier' })).getByRole('listitem');
        expect(within(objItem).getByRole('button', { name: 'Polo bleu' })).toBeInTheDocument();
        expect(fGetFact(objItem, 'Quantité')).toBe('2');
        expect(fGetFact(objItem, 'Prix unitaire')).toMatch(/64,90/);
        expect(fGetFact(objItem, 'Total')).toMatch(/129,80/);
    });

    it('affiche le prix total du panier', async () => {
        fRenderShop();

        await fAddToCart('Voir le polo', 'M');
        await userEvent.keyboard('{Escape}');
        await fAddToCart('Voir la casquette', '');

        const objTotal = screen.getByText('Total du panier').parentElement;
        // 64,90 + 25,00
        expect(objTotal).toHaveTextContent(/89,90/);
    });

    it('annonce le nombre d\'articles sur l\'icône du panier', async () => {
        fRenderShop();

        await fAddToCart('Voir le polo', 'M');
        await userEvent.keyboard('{Escape}');
        expect(screen.getByRole('button', { name: 'Panier, 1 article' })).toBeInTheDocument();

        await fAddToCart('Voir le polo', 'M');
        await userEvent.keyboard('{Escape}');
        expect(screen.getByRole('button', { name: 'Panier, 2 articles' })).toBeInTheDocument();
    });

    it('ouvre la fiche du produit au clic sur son nom dans le panier', async () => {
        fRenderShop();

        await fAddToCart('Voir le polo', 'M');
        await userEvent.click(screen.getByRole('button', { name: 'Polo bleu' }));

        expect(screen.queryByRole('dialog', { name: 'Mon panier' })).not.toBeInTheDocument();
        expect(await screen.findByRole('heading', { name: 'Polo bleu' })).toBeInTheDocument();
        expect(screen.getByText('Marque A')).toBeInTheDocument();
    });

    it('se ferme avec Échap et rend le focus à l\'icône du panier', async () => {
        fRenderShop();

        await userEvent.click(screen.getByRole('button', { name: 'Panier' }));
        await userEvent.keyboard('{Escape}');

        expect(screen.queryByRole('dialog', { name: 'Mon panier' })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Panier' })).toHaveFocus();
    });

    it('se ferme avec le bouton Fermer', async () => {
        fRenderShop();

        await userEvent.click(screen.getByRole('button', { name: 'Panier' }));
        await userEvent.click(screen.getByRole('button', { name: 'Fermer' }));

        expect(screen.queryByRole('dialog', { name: 'Mon panier' })).not.toBeInTheDocument();
    });

    it('retrouve le panier enregistré dans le navigateur après un rechargement', async () => {
        localStorage.setItem('sera-panier', JSON.stringify([
            {
                intProductId: 11,
                strName: 'Casquette',
                strImageUrl: '/casquette.jpg',
                flUnitPrice: 25,
                intSizeId: null,
                strSizeLabel: '',
                intQuantity: 3,
            },
        ]));

        fRenderShop();
        await userEvent.click(screen.getByRole('button', { name: 'Panier, 3 articles' }));

        const objItem = within(screen.getByRole('dialog', { name: 'Mon panier' })).getByRole('listitem');
        expect(fGetFact(objItem, 'Quantité')).toBe('3');
        expect(fGetFact(objItem, 'Total')).toMatch(/75,00/);
    });

    it('repart d\'un panier vide si la donnée enregistrée est illisible', async () => {
        localStorage.setItem('sera-panier', '{pas du json');

        fRenderShop();
        await userEvent.click(screen.getByRole('button', { name: 'Panier' }));

        expect(screen.getByText('Votre panier est vide.')).toBeInTheDocument();
    });
});
