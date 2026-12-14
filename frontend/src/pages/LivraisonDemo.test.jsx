import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LivraisonDemo from './LivraisonDemo';
import { fCalculerFraisLivraison, fValiderAdresseLivraison } from './livraisonDemo';

describe('Règles de livraison US11', () => {
    it.each([[0, 495], [4999, 495], [5000, 0], [5001, 0]])('sous-total de %s centimes : %s centimes de frais', (intSousTotal, intFrais) => {
        expect(fCalculerFraisLivraison(intSousTotal)).toBe(intFrais);
    });

    it('accepte un tarif de démonstration configurable', () => {
        expect(fCalculerFraisLivraison(4999, { intSeuilGratuit: 5000, intFraisStandard: 650 })).toBe(650);
    });

    it('détecte les valeurs blanches et les codes postaux mal formés', () => {
        expect(fValiderAdresseLivraison({ strRue: ' ', strNumero: '', strCodePostal: '0123', strVille: ' ' })).toEqual({
            strRue: 'Indiquez la rue.', strNumero: 'Indiquez le numéro.', strCodePostal: 'Saisissez un code postal belge à quatre chiffres.', strVille: 'Indiquez la commune.',
        });
        expect(Object.values(fValiderAdresseLivraison({ strRue: 'Rue Fictive', strNumero: '12 B', strCodePostal: '1000', strVille: 'Bruxelles' }))).toEqual(['', '', '', '']);
    });
});

describe('Page LivraisonDemo', () => {
    it('affiche les frais de test, puis la gratuité et le numéro fictif pour la commande de 50 €', async () => {
        const objUser = userEvent.setup();
        render(<LivraisonDemo />);
        expect(screen.getByText(/39,85/)).toBeInTheDocument();
        expect(screen.getByText('En préparation')).toBeInTheDocument();
        expect(screen.getByText('Aucun numéro de suivi pour le moment.')).toBeInTheDocument();
        await objUser.selectOptions(screen.getByLabelText('Commande fictive'), 'DEMO-002');
        expect(screen.getByText('Offerte')).toBeInTheDocument();
        expect(screen.getByText('Expédiée')).toBeInTheDocument();
        expect(screen.getByText('SERA-DEMO-002')).toBeInTheDocument();
    });

    it('affiche et corrige les erreurs sans envoyer ni conserver l’adresse', async () => {
        const objUser = userEvent.setup();
        render(<LivraisonDemo />);
        const objBouton = screen.getByRole('button', { name: /Vérifier le format/ });
        await objUser.click(objBouton);
        expect(screen.getByLabelText('Code postal')).toHaveAttribute('aria-invalid', 'true');
        expect(screen.getByRole('status')).toHaveTextContent('Vérifiez les champs signalés.');
        await objUser.type(screen.getByLabelText('Rue', { exact: true }), 'Rue Fictive');
        await objUser.type(screen.getByLabelText(/Numéro et boîte/), '12 B');
        await objUser.type(screen.getByLabelText('Code postal'), '1000');
        await objUser.type(screen.getByLabelText('Commune'), 'Bruxelles');
        await objUser.click(objBouton);
        expect(screen.getByRole('status')).toHaveTextContent('Aucune adresse transmise.');
        await objUser.clear(screen.getByLabelText('Commune'));
        expect(screen.getByRole('status')).not.toHaveTextContent('Format de l’adresse accepté.');
    });
});
