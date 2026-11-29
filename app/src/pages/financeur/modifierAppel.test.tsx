// Modification d'un appel (point 7 de la note du 2026-11-29) : une lecture de l'appel en échec (réseau coupé, quota
// épuisé) laissait l'appel vide et la page affichait « Appel introuvable », comme si l'appel n'existait pas, sans
// proposer de réessayer. Le formulaire lui-même (CreateAapPage) est remplacé par une doublure.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const etat = vi.hoisted(() => ({
  appel: null as null | { title: string; financeurId: string },
  enPanne: false,
}));
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ currentUser: { uid: 'f1' }, userProfile: { userType: 'financeur' } }),
}));
vi.mock('../../services/aapService', () => ({
  aapService: {
    getAapById: () =>
      etat.enPanne
        ? Promise.reject(Object.assign(new Error('Lecture impossible'), { code: 'unavailable' }))
        : Promise.resolve(etat.appel),
  },
}));
vi.mock('./CreateAapPage', () => ({
  default: ({ aapExistant }: { aapExistant: { title: string } }) => <p>Formulaire de {aapExistant.title}</p>,
}));

import EditAapPage from './EditAapPage';

const ouvrir = () =>
  render(
    <MemoryRouter initialEntries={['/aap/a1/edit']}>
      <Routes>
        <Route path="/aap/:aapId/edit" element={<EditAapPage />} />
      </Routes>
    </MemoryRouter>,
  );

describe('modification d’un appel : lecture', () => {
  beforeEach(() => {
    etat.appel = { title: 'Prévention des chutes', financeurId: 'f1' };
    etat.enPanne = false;
  });
  afterEach(cleanup);

  it('appel du compte : le formulaire s’ouvre', async () => {
    ouvrir();
    expect(await screen.findByText('Formulaire de Prévention des chutes')).toBeInTheDocument();
  });

  it('appel absent : « Appel introuvable », sans message d’erreur', async () => {
    etat.appel = null;
    ouvrir();
    expect(await screen.findByText('Appel introuvable')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('lecture en échec : un message d’erreur avec « Réessayer », pas « Appel introuvable » ; « Réessayer » relit', async () => {
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    etat.enPanne = true;
    ouvrir();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('Appel introuvable')).toBeNull();
    etat.enPanne = false;
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByText('Formulaire de Prévention des chutes')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    erreur.mockRestore();
  });
});
