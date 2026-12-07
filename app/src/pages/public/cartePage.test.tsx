// Page /carte (changement OpenSpec carte-des-appels, tâche 3.2) : lecture de la vitrine, liste des régions, détail
// d'une région, appels nationaux, lecture en échec. La carte Leaflet elle-même est remplacée par une doublure : jsdom
// ne dessine pas de carte (elle est contrôlée à l'écran sur les émulateurs, tâche 4.2).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const lecture = vi.hoisted(() => ({ enPanne: false, lectures: 0 }));

vi.mock('../../config/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...chemin: string[]) => chemin.join('/'),
  getDoc: (chemin: string) => {
    lecture.lectures += 1;
    if (lecture.enPanne) return Promise.reject(new Error('réseau coupé'));
    if (chemin !== 'statistiquesPubliques/vitrine') return Promise.reject(new Error(`lecture inattendue : ${chemin}`));
    const appel = (id: string, territoires: string[], cloture: string | null, financeur: string) => ({
      id, titre: `Appel ${id}`, financeur, cloture, montantMax: null, territoires,
      destinataires: [], objets: [], types: [], champ: 'sante',
    });
    return Promise.resolve({
      exists: () => true,
      data: () => ({
        publieLe: '2026-12-07T08:00:00Z',
        financeurs: 3,
        appels: [
          appel('b1', ['bretagne'], '2027-03-01', 'ARS Bretagne'),
          appel('b2', ['bretagne', 'normandie'], '2027-01-10', 'Fondation X'),
          appel('n1', ['france'], '2027-02-01', 'CNSA'),
        ],
      }),
    });
  },
}));
vi.mock('../../components/carte/CarteLeaflet', () => ({
  default: () => <div data-testid="carte-leaflet" />,
}));

import CartePage from './CartePage';

const ouvrir = () =>
  render(
    <MemoryRouter>
      <CartePage />
    </MemoryRouter>,
  );

describe('Carte des appels', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-07T10:00:00Z'));
    lecture.enPanne = false;
    lecture.lectures = 0;
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('sans compte : la carte et la liste des 18 régions avec leur nombre d’appels ; une seule lecture', async () => {
    ouvrir();
    expect(await screen.findByTestId('carte-leaflet')).toBeInTheDocument();
    const liste = screen.getByRole('list', { name: 'Régions' });
    expect(within(liste).getAllByRole('button')).toHaveLength(18);
    expect(within(liste).getByRole('button', { name: /Bretagne : 2 appels ouverts/ })).toBeInTheDocument();
    expect(within(liste).getByRole('button', { name: /Normandie : 1 appel ouvert/ })).toBeInTheDocument();
    expect(within(liste).getByRole('button', { name: /Mayotte : 0 appel ouvert/ })).toBeInTheDocument();
    expect(lecture.lectures).toBe(1);
  });

  it('clic sur une région : ses appels par clôture la plus proche, liés à leur fiche, et ses financeurs', async () => {
    ouvrir();
    fireEvent.click(await screen.findByRole('button', { name: /Bretagne : 2 appels ouverts/ }));
    const detail = screen.getByRole('region', { name: 'Bretagne' });
    const liens = within(detail).getAllByRole('link');
    expect(liens.map((l) => l.textContent)).toEqual(['Appel b2', 'Appel b1']);
    expect(liens[0]).toHaveAttribute('href', '/aap/b2');
    expect(within(detail).getByText('10/01/2027', { exact: false })).toBeInTheDocument();
    expect(within(detail).getByRole('list', { name: 'Financeurs de la région' })).toHaveTextContent('ARS Bretagne');
  });

  it('appels nationaux : comptés à part, sur aucune région, liste à la demande', async () => {
    ouvrir();
    fireEvent.click(await screen.findByRole('button', { name: /Appels nationaux : 1 appel ouvert/ }));
    const detail = screen.getByRole('region', { name: 'Appels nationaux' });
    expect(within(detail).getByRole('link', { name: 'Appel n1' })).toHaveAttribute('href', '/aap/n1');
  });

  it('lecture en échec : message et « Réessayer », aucune région à « 0 appel »', async () => {
    lecture.enPanne = true;
    ouvrir();
    expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeInTheDocument();
    expect(screen.queryByText(/0 appel/)).toBeNull();
    expect(screen.queryByTestId('carte-leaflet')).toBeNull();
    lecture.enPanne = false;
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByTestId('carte-leaflet')).toBeInTheDocument();
  });
});
