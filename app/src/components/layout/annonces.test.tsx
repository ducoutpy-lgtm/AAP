// Annonces (plan niveau A, lot 3.1, 2026-11-25) : les retours « AAP publié avec succès », « Erreur lors de la
// suppression »... passaient par alert(), une fenêtre du navigateur qui bloque la page et n'est pas lue de la même façon
// par les lecteurs d'écran. Ils s'affichent maintenant dans un bandeau, qui se ferme au clic ou après huit secondes.
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Annonces } from './Annonces';
import { annoncer, lireAnnonces, retirerAnnonce } from '../../utils/annonces';

describe('annonces', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    lireAnnonces().forEach((a) => retirerAnnonce(a.id));
  });

  it('succès en « status », erreur en « alert », fermeture au clic', () => {
    render(<Annonces />);
    act(() => annoncer('Appel publié'));
    expect(screen.getByRole('status')).toHaveTextContent('Appel publié');
    act(() => annoncer('Erreur lors de la suppression', 'erreur'));
    expect(screen.getByRole('alert')).toHaveTextContent('Erreur lors de la suppression');
    fireEvent.click(screen.getAllByRole('button', { name: 'Fermer le message' })[0]);
    expect(screen.queryByText('Appel publié')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Fermer le message' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('le bandeau disparaît seul après huit secondes', () => {
    vi.useFakeTimers();
    render(<Annonces />);
    act(() => annoncer('Évaluation sauvegardée'));
    expect(screen.getByText('Évaluation sauvegardée')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(8000);
    });
    expect(screen.queryByText('Évaluation sauvegardée')).toBeNull();
  });

  // Note du 2026-11-29, application, constat 11 : une erreur disparaissait seule après huit secondes, parfois avant
  // d'avoir été lue (lecteur d'écran occupé, utilisateur qui lit lentement). Elle reste jusqu'au clic sur sa croix.
  it('une erreur reste affichée au-delà de huit secondes, jusqu’à sa fermeture', () => {
    vi.useFakeTimers();
    render(<Annonces />);
    act(() => annoncer('Enregistrement impossible', 'erreur'));
    act(() => {
      vi.advanceTimersByTime(9000);
    });
    expect(lireAnnonces().map((a) => a.texte)).toContain('Enregistrement impossible');
    expect(screen.getByRole('alert')).toHaveTextContent('Enregistrement impossible');
    fireEvent.click(screen.getByRole('button', { name: 'Fermer le message' }));
    expect(lireAnnonces()).toEqual([]);
  });

  // Relecture du 2026-11-29, constat 9 : une erreur restant affichée, trois appuis sur « Envoyer » avec un message trop
  // long empilaient trois alertes identiques, permanentes, à fermer une à une (sur téléphone, elles couvrent la barre
  // haute). Une annonce identique déjà affichée est remplacée par la nouvelle (relue par les lecteurs d'écran), pas
  // répétée ; un autre texte ou un autre type s'ajoute.
  it('une annonce identique déjà affichée n’est pas répétée ; un autre texte s’ajoute', () => {
    render(<Annonces />);
    act(() => annoncer('Le message dépasse 5 000 caractères : raccourcissez-le.', 'erreur'));
    act(() => annoncer('Le message dépasse 5 000 caractères : raccourcissez-le.', 'erreur'));
    act(() => annoncer('Le message dépasse 5 000 caractères : raccourcissez-le.', 'erreur'));
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(lireAnnonces()).toHaveLength(1);
    act(() => annoncer("Le message n'a pas pu être envoyé.", 'erreur'));
    expect(screen.getAllByRole('alert')).toHaveLength(2);
    act(() => annoncer('Le message dépasse 5 000 caractères : raccourcissez-le.', 'info'));
    expect(lireAnnonces()).toHaveLength(3);
  });

  it('succès répété : une seule annonce, qui part huit secondes après la dernière', () => {
    vi.useFakeTimers();
    render(<Annonces />);
    act(() => annoncer('Évaluation sauvegardée'));
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    act(() => annoncer('Évaluation sauvegardée'));
    expect(screen.getAllByRole('status')).toHaveLength(1);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByText('Évaluation sauvegardée')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.queryByText('Évaluation sauvegardée')).toBeNull();
  });
});
