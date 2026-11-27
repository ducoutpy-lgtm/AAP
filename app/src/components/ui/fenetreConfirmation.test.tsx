// Fenêtre de confirmation et de saisie (troisième passe du plan niveau A, point 12, 2026-11-27) : les pages appelaient
// les fenêtres confirm et prompt du navigateur (onze appels), hors de la charte de l'application, avec des boutons dont
// la langue dépend du navigateur, et que les tests ne savaient que remplacer par une doublure globale.
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useFenetreConfirmation } from '../../hooks/useFenetreConfirmation';

// Page d'essai : chaque bouton ouvre la fenêtre et affiche la réponse reçue (true / false, texte / null)
function Essai() {
  const { confirmer, saisir, fenetre } = useFenetreConfirmation();
  const [reponse, setReponse] = useState('aucune');
  return (
    <>
      <button type="button" onClick={async () => setReponse(String(await confirmer('Archiver cet appel ?')))}>
        Archiver
      </button>
      <button
        type="button"
        onClick={async () => setReponse(JSON.stringify(await saisir('Motif du rejet (facultatif) :')))}
      >
        Rejeter
      </button>
      <p data-testid="reponse">{reponse}</p>
      {fenetre}
    </>
  );
}

const reponse = () => screen.getByTestId('reponse');

describe('fenêtre de confirmation', () => {
  afterEach(cleanup);

  it('rôle dialog nommé « Confirmation », question annoncée, focus sur « Confirmer » ; « Confirmer » rend true', async () => {
    render(<Essai />);
    const declencheur = screen.getByRole('button', { name: 'Archiver' });
    declencheur.focus();
    fireEvent.click(declencheur);
    const fenetre = screen.getByRole('dialog', { name: 'Confirmation' });
    expect(fenetre).toHaveAttribute('aria-modal', 'true');
    expect(fenetre).toHaveAccessibleDescription('Archiver cet appel ?');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Confirmer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }));
    await waitFor(() => expect(reponse()).toHaveTextContent('true'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(declencheur);
  });

  it('« Annuler », Échap et la croix « Fermer » rendent false et ferment la fenêtre', async () => {
    render(<Essai />);
    const annulations = [
      () => fireEvent.click(screen.getByRole('button', { name: 'Annuler' })),
      () => fireEvent.keyDown(document, { key: 'Escape' }),
      () => fireEvent.click(screen.getByRole('button', { name: 'Fermer' })),
    ];
    for (const annuler of annulations) {
      fireEvent.click(screen.getByRole('button', { name: 'Archiver' }));
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      annuler();
      await waitFor(() => expect(reponse()).toHaveTextContent('false'));
      expect(screen.queryByRole('dialog')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Rejeter' }));
      fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }));
      await waitFor(() => expect(reponse()).toHaveTextContent('""'));
    }
  });

  it('Tab reste dans la fenêtre : du dernier bouton au premier', () => {
    render(<Essai />);
    fireEvent.click(screen.getByRole('button', { name: 'Archiver' }));
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Fermer' }));
  });
});

describe('fenêtre de saisie', () => {
  afterEach(cleanup);

  // jsdom n'envoie pas le formulaire sur Entrée : l'envoi du formulaire est simulé directement
  it('champ étiqueté par la question et focalisé ; l’envoi du formulaire (Entrée) rend le texte saisi', async () => {
    render(<Essai />);
    fireEvent.click(screen.getByRole('button', { name: 'Rejeter' }));
    expect(screen.getByRole('dialog', { name: 'Confirmation' })).toBeInTheDocument();
    const champ = screen.getByLabelText('Motif du rejet (facultatif) :');
    expect(document.activeElement).toBe(champ);
    fireEvent.change(champ, { target: { value: ' doublon ' } });
    fireEvent.submit(champ.closest('form')!);
    await waitFor(() => expect(reponse()).toHaveTextContent('" doublon "'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('« Annuler » ou Échap rendent null, même après une frappe', async () => {
    render(<Essai />);
    fireEvent.click(screen.getByRole('button', { name: 'Rejeter' }));
    fireEvent.change(screen.getByLabelText('Motif du rejet (facultatif) :'), { target: { value: 'doublon' } });
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    await waitFor(() => expect(reponse()).toHaveTextContent('null'));

    fireEvent.click(screen.getByRole('button', { name: 'Archiver' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }));
    await waitFor(() => expect(reponse()).toHaveTextContent('true'));
    fireEvent.click(screen.getByRole('button', { name: 'Rejeter' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(reponse()).toHaveTextContent('null'));
  });

  it('une nouvelle saisie repart d’un champ vide', async () => {
    render(<Essai />);
    fireEvent.click(screen.getByRole('button', { name: 'Rejeter' }));
    fireEvent.change(screen.getByLabelText('Motif du rejet (facultatif) :'), { target: { value: 'doublon' } });
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    await waitFor(() => expect(reponse()).toHaveTextContent('null'));
    fireEvent.click(screen.getByRole('button', { name: 'Rejeter' }));
    expect(screen.getByLabelText('Motif du rejet (facultatif) :')).toHaveValue('');
  });
});
