// Étiquettes reliées à leur champ (2026-11-20) : un lecteur d'écran annonce le nom du champ, et un clic sur
// l'étiquette place le curseur dans le champ. Sans ce lien, getByLabelText ne trouve pas le champ.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Input } from './Input';
import { Select } from './Select';
import { Textarea } from './Textarea';

afterEach(() => cleanup());

describe('étiquettes des champs', () => {
  it('Input : le champ se trouve par son étiquette, même obligatoire', () => {
    render(<Input label="Email" required />);
    expect(screen.getByLabelText(/Email/)).toBeInstanceOf(HTMLInputElement);
  });

  it('Select et Textarea : idem', () => {
    render(
      <>
        <Select label="Région" options={[{ value: 'idf', label: 'Île-de-France' }]} />
        <Textarea label="Résumé" />
      </>,
    );
    expect(screen.getByLabelText('Région')).toBeInstanceOf(HTMLSelectElement);
    expect(screen.getByLabelText('Résumé')).toBeInstanceOf(HTMLTextAreaElement);
  });

  it('deux champs de même étiquette restent distincts', () => {
    render(
      <>
        <Input label="Nom" />
        <Input label="Nom" />
      </>,
    );
    const [a, b] = screen.getAllByLabelText('Nom');
    expect(a.id).not.toBe(b.id);
  });

  it('un identifiant donné par la page est conservé', () => {
    render(<Input label="Courriel" id="courriel" />);
    expect(screen.getByLabelText('Courriel').id).toBe('courriel');
  });
});

// Erreurs et aides reliées au champ (note du 2026-11-29, application, constat 8) : le message d'erreur s'affichait dans
// un paragraphe non relié, qu'un lecteur d'écran n'annonce pas en arrivant sur le champ.
describe('erreurs et aides des champs', () => {
  it('Input en erreur : invalide, et l’erreur en est la description', () => {
    render(<Input label="Email" error="Adresse invalide" />);
    const champ = screen.getByLabelText('Email');
    expect(champ).toHaveAttribute('aria-invalid', 'true');
    expect(champ).toHaveAccessibleDescription('Adresse invalide');
  });

  it('Input sans erreur : l’aide en est la description, et le champ n’est pas invalide', () => {
    render(<Input label="Email" helperText="Adresse professionnelle" />);
    const champ = screen.getByLabelText('Email');
    expect(champ).not.toHaveAttribute('aria-invalid', 'true');
    expect(champ).toHaveAccessibleDescription('Adresse professionnelle');
  });

  it('Select et Textarea en erreur : idem', () => {
    render(
      <>
        <Select label="Région" error="Choisissez une région" options={[{ value: 'idf', label: 'Île-de-France' }]} />
        <Textarea label="Résumé" error="Résumé trop court" />
      </>,
    );
    expect(screen.getByLabelText('Région')).toHaveAccessibleDescription('Choisissez une région');
    expect(screen.getByLabelText('Région')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Résumé')).toHaveAccessibleDescription('Résumé trop court');
    expect(screen.getByLabelText('Résumé')).toHaveAttribute('aria-invalid', 'true');
  });
});
