// Écran d'erreur passager (corrections-relecture 2.2, 2026-11-20) : après une erreur d'affichage, un clic dans le menu
// doit afficher la page demandée ; l'écran « Cette page a rencontré une erreur » restait sinon sur toutes les pages
// jusqu'au lien « Retour à l'accueil ».
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useSearchParams } from 'react-router-dom';

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ currentUser: null, userProfile: null, logout: vi.fn() }),
}));

import Gabarit from './Gabarit';

function PageCassee(): JSX.Element {
  throw new Error('panne de test');
}

describe('gabarit après une erreur d’affichage', () => {
  afterEach(cleanup);

  it('un lien du menu affiche la page demandée', () => {
    const silence = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <MemoryRouter initialEntries={['/casse']}>
        <Routes>
          <Route element={<Gabarit />}>
            <Route path="/casse" element={<PageCassee />} />
            <Route path="/faq" element={<p>Page des questions</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText('Cette page a rencontré une erreur')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('link', { name: 'FAQ' })[0]);
    expect(screen.getByText('Page des questions')).toBeInTheDocument();
    expect(screen.queryByText('Cette page a rencontré une erreur')).toBeNull();
    silence.mockRestore();
  });
});

// Changement de page annoncé (point 13 de la note du 2026-11-29) : le titre de l'onglet ne changeait pas et le focus
// restait sur le lien cliqué, une page déjà quittée ; un lecteur d'écran ne disait rien de la nouvelle page.
function PageFiltre() {
  const [params, setParams] = useSearchParams();
  return (
    <button type="button" onClick={() => setParams({ q: '2' })}>
      Filtrer {params.get('q')}
    </button>
  );
}

describe('gabarit : titre de page et focus au changement de page', () => {
  afterEach(cleanup);

  it('titre de l’adresse ; focus sur le contenu après un lien, pas au premier affichage ni sur un filtre', () => {
    render(
      <MemoryRouter initialEntries={['/faq']}>
        <Routes>
          <Route element={<Gabarit />}>
            <Route path="/faq" element={<p>Page des questions</p>} />
            <Route path="/contact" element={<PageFiltre />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    expect(document.title).toBe('Questions fréquentes - AAP Santé');
    expect(document.activeElement).toBe(document.body);

    const lien = screen.getAllByRole('link', { name: 'Contact' })[0];
    lien.focus();
    fireEvent.click(lien);
    expect(document.title).toBe('Nous contacter - AAP Santé');
    expect(document.activeElement).toBe(screen.getByRole('main'));

    // Même page, autres paramètres (filtres de la recherche) : le focus reste où il est
    const filtre = screen.getByRole('button', { name: /Filtrer/ });
    filtre.focus();
    fireEvent.click(filtre);
    expect(screen.getByRole('button', { name: 'Filtrer 2' })).toBe(document.activeElement);
  });
});

// Carte des appels (changement OpenSpec carte-des-appels, tâche 3.3) : lien dans le menu public, titre de l'onglet
describe('carte des appels dans le menu public', () => {
  afterEach(cleanup);

  it('le menu public propose « Carte des appels » vers /carte', () => {
    render(
      <MemoryRouter initialEntries={['/faq']}>
        <Routes>
          <Route element={<Gabarit />}>
            <Route path="/faq" element={<p>Page des questions</p>} />
            <Route path="/carte" element={<p>Page de la carte</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getAllByRole('link', { name: 'Carte des appels' })[0]);
    expect(screen.getByText('Page de la carte')).toBeInTheDocument();
    expect(document.title).toBe('Carte des appels - AAP Santé');
  });
});
