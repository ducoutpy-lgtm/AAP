// Barre des filtres de /admin/aaps : chaque champ a un nom accessible (remarque du parcours à l'écran du 2026-11-30,
// docs/PARCOURS_2026-11-30.md : la recherche et les trois listes n'avaient aucune étiquette, un lecteur d'écran les
// annonçait sans dire ce qu'elles filtrent)
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { BarreFiltres } from './BarreFiltres';

describe('BarreFiltres : champs nommés', () => {
  afterEach(cleanup);

  it('la recherche et les filtres de statut, de validation et de financeur ont un nom', () => {
    render(
      <BarreFiltres
        recherche=""
        setRecherche={vi.fn()}
        statut="all"
        setStatut={vi.fn()}
        validation="all"
        setValidation={vi.fn()}
        financeur="all"
        setFinanceur={vi.fn()}
        financeurs={[['ARS Bretagne', 2]]}
      />,
    );
    expect(screen.getByRole('textbox', { name: 'Rechercher un appel par titre ou financeur' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Filtrer par statut' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Filtrer par validation' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Filtrer par financeur' })).toBeInTheDocument();
  });
});
