// Formulaire de retour des testeurs (relecture critique finale du 2026-12-01, sécurité, constat 1) : la règle n'accepte
// plus qu'un retour daté par le serveur (le == request.time) ; une date du poste ferait refuser l'envoi.
// Firestore et le compte sont remplacés par des doublures.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const firestore = vi.hoisted(() => ({ addDoc: vi.fn(() => Promise.resolve()) }));
vi.mock('../../config/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  addDoc: firestore.addDoc,
  collection: (_db: unknown, nom: string) => nom,
  serverTimestamp: () => 'date-du-serveur',
  Timestamp: { now: () => 'horloge-du-poste' },
}));
const compte = vi.hoisted(() => ({
  currentUser: { uid: 'u1', email: 'u1@exemple.fr' },
  userProfile: { userType: 'porteur' },
}));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => compte }));

import RetourPage from './RetourPage';

afterEach(cleanup);

describe('RetourPage', () => {
  it('envoie le retour avec la date du serveur', async () => {
    render(
      <MemoryRouter>
        <RetourPage />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText('Votre message'), {
      target: { value: 'La date de clôture manque sur cette fiche' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer' }));
    expect(await screen.findByText('Merci, votre retour est bien arrivé.')).toBeInTheDocument();
    expect(firestore.addDoc).toHaveBeenCalledWith(
      'retours',
      expect.objectContaining({ userId: 'u1', le: 'date-du-serveur' }),
    );
  });
});
