import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MyOrders from './MyOrders';
import objApi from '../services/api';

// Simulation d'axios : aucun appel réseau réel
vi.mock('../services/api', () => ({
    default: { get: vi.fn() },
}));

describe('Mes commandes (US11)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('liste la date, le total, le paiement, la livraison et le numéro de suivi', async () => {
        objApi.get.mockResolvedValue({ data: [
            { id: 12, createdAt: '2026-12-16T10:00:00', total: 24.95, status: 'PAID', paymentState: 'PAID', deliveryStatus: 'SHIPPED', trackingNumber: 'SERA-ABCDEFGH2345' },
            { id: 11, createdAt: '2026-12-10T09:30:00', total: 60, status: 'PENDING', paymentState: 'AWAITING_TRANSFER', deliveryStatus: null, trackingNumber: null },
        ] });
        render(<MyOrders />);

        expect(await screen.findByRole('heading', { name: 'Mes commandes' })).toBeInTheDocument();
        expect(objApi.get).toHaveBeenCalledWith('/orders/mine');
        const objFirst = screen.getByRole('row', { name: /n° 12/ });
        expect(objFirst).toHaveTextContent('16/12/2026');
        expect(objFirst).toHaveTextContent('24,95');
        expect(objFirst).toHaveTextContent('Payée');
        expect(objFirst).toHaveTextContent('Expédiée');
        expect(objFirst).toHaveTextContent('SERA-ABCDEFGH2345');
        const objSecond = screen.getByRole('row', { name: /n° 11/ });
        expect(objSecond).toHaveTextContent('Virement en attente');
        expect(objSecond).toHaveTextContent('Pas encore préparée');
        expect(screen.getAllByRole('columnheader')).toHaveLength(6);
    });

    it('indique qu\'aucune commande n\'existe encore', async () => {
        objApi.get.mockResolvedValue({ data: [] });
        render(<MyOrders />);
        expect(await screen.findByText(/pas encore passé de commande/)).toBeInTheDocument();
    });

    it('signale une erreur de lecture et permet de réessayer', async () => {
        objApi.get.mockRejectedValueOnce(new Error('réseau'));
        render(<MyOrders />);
        expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de charger vos commandes');
        objApi.get.mockResolvedValue({ data: [] });
        await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
        expect(await screen.findByText(/pas encore passé de commande/)).toBeInTheDocument();
    });
});
