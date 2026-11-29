// Accessibilité du profil de structure (point 13 de la note du 2026-11-29) : l'étiquette « Type d'établissement »
// n'était pas reliée à sa liste, annoncée sans nom par un lecteur d'écran. Firestore et le compte sont remplacés par
// des doublures.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../config/firebase', () => ({ db: {} }));
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ currentUser: { uid: 'p1' }, refreshUserProfile: () => Promise.resolve() }),
}));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), setDoc: vi.fn(), Timestamp: { now: () => ({}) } }));

import CompletePorteurProfile from './CompletePorteurProfile';

describe('profil de structure : champs nommés', () => {
  afterEach(cleanup);

  it('le type d’établissement est trouvé par son étiquette', () => {
    render(
      <MemoryRouter>
        <CompletePorteurProfile />
      </MemoryRouter>,
    );
    expect(screen.getByLabelText("Type d'établissement").tagName).toBe('SELECT');
  });
});
