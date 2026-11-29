// Modification d'un appel (point 7 de la note du 2026-11-29) : une lecture de l'appel en échec (réseau coupé, quota
// épuisé) laissait l'appel vide et la page affichait « Appel introuvable », comme si l'appel n'existait pas, sans
// proposer de réessayer. Le formulaire lui-même (CreateAapPage) est remplacé par une doublure.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const etat = vi.hoisted(() => ({
  appel: null as null | { title: string; financeurId: string },
  enPanne: false,
  // Lecture refusée par les règles (appel non publié d'un autre financeur, fiche importée non visible, appel supprimé) :
  // Firestore rejette avec le code permission-denied, il ne rend jamais null à un financeur
  refuse: false,
}));
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ currentUser: { uid: 'f1' }, userProfile: { userType: 'financeur' } }),
}));
vi.mock('../../services/aapService', () => ({
  aapService: {
    getAapById: () =>
      etat.refuse
        ? Promise.reject(
            Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' }),
          )
        : etat.enPanne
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
    etat.refuse = false;
  });
  afterEach(cleanup);

  // Relecture du 2026-11-29, constat 4 : l'appel d'un autre financeur (non publié) est refusé par les règles ; ce refus
  // s'affichait comme une panne, avec un « Réessayer » qui échouait toujours, au lieu de « Cet appel n'est pas le vôtre »
  // (spec profil-et-edition-aap, scénario « Appel d'un autre financeur »)
  it('lecture refusée par les règles : « Cet appel n’est pas le vôtre », sans message de panne ni formulaire', async () => {
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    etat.refuse = true;
    ouvrir();
    expect(await screen.findByText("Cet appel n'est pas le vôtre")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Retour à mes appels' })).toHaveAttribute('href', '/mes-aap');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/Formulaire de/)).toBeNull();
    erreur.mockRestore();
  });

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
