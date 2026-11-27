// Constat C10 de la relecture du diagnostic public (2026-11-27) : un candidat déjà connecté qui fait le diagnostic de
// l'accueil était envoyé sur /aap/search sans filtre, que la page réduit à la seule région du profil ; il voyait alors
// plus d'appels que le diagnostic n'en annonçait. Il arrive désormais sur le filtre « Adaptés à votre structure »,
// même règle que le diagnostic. Compte, compteur et lecture de la vitrine remplacés par des doublures.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import type { AppelVitrine } from '../../utils/diagnostic';

const compte = vi.hoisted(() => ({ userType: 'porteur' }));
vi.mock('../../services/compteurDiagnostics', () => ({ compterDiagnostic: vi.fn(() => Promise.resolve()) }));
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ currentUser: { uid: 'u1' }, userProfile: { uid: 'u1', userType: compte.userType } }),
}));

import { DiagnosticAccueil } from './DiagnosticAccueil';

const appel: AppelVitrine = {
  id: 'a',
  titre: 'Appel a',
  financeur: 'ARS Île-de-France',
  cloture: null,
  montantMax: null,
  territoires: ['ile-de-france'],
  destinataires: ['public'],
  objets: [],
  types: [],
  champ: 'medico-social',
};

function Arrivee() {
  const { pathname, search } = useLocation();
  return <p data-testid="arrivee">{`${pathname}${search}`}</p>;
}

const diagnosticPuisRecherche = () => {
  render(
    <MemoryRouter>
      <Routes>
        <Route
          path="/"
          element={
            <DiagnosticAccueil
              lecture={{ etat: 'lue', vitrine: { publieLe: new Date().toISOString(), financeurs: 1, appels: [appel] } }}
            />
          }
        />
        <Route path="/aap/search" element={<Arrivee />} />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByLabelText(/Type d'établissement/), { target: { value: 'ehpad' } });
  fireEvent.change(screen.getByLabelText(/Statut de la structure/), { target: { value: 'etablissement-public' } });
  fireEvent.change(screen.getByLabelText(/Code postal de l'établissement/), { target: { value: '91000' } });
  fireEvent.click(screen.getByRole('button', { name: 'Voir mes appels' }));
  fireEvent.click(screen.getByRole('button', { name: 'Voir mes appels dans la recherche' }));
};

afterEach(() => cleanup());

describe('DiagnosticAccueil : visiteur déjà connecté', () => {
  it('candidat : arrivée sur la recherche filtrée « Adaptés à votre structure »', () => {
    compte.userType = 'porteur';
    diagnosticPuisRecherche();
    expect(screen.getByTestId('arrivee')).toHaveTextContent('/aap/search?pourMaStructure=1');
  });

  it('autre compte (financeur) : la recherche sans ce filtre, qui demande un profil de candidat', () => {
    compte.userType = 'financeur';
    diagnosticPuisRecherche();
    expect(screen.getByTestId('arrivee').textContent).toBe('/aap/search');
  });
});
