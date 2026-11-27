// Configuration des tests de l'application (changement degel-application-complete, 2026-10-19).
// Deux familles : les tests unitaires et de rendu dans src/ (navigateur simulé jsdom, aucun appel Firebase) et les
// tests des règles Firestore dans tests/rules (environnement node, lancés par npm run test:rules dans l'émulateur).
//
// 2026-11-27 (troisième passe du plan niveau A, point 10) : passage de Vitest 2 à Vitest 4, dont les versions
// antérieures étaient signalées par npm audit. Vitest 4 a retiré l'option environmentMatchGlobs ; les deux familles
// deviennent deux « projets » (même découpage, même environnement chacune). extends: true leur fait hériter du
// greffon React et du fichier de préparation déclarés ici. Les commandes ne changent pas : « vitest run src » ne
// retient que les fichiers du projet application, « vitest run tests/rules » que ceux du projet règles.
// La surcharge « vite: $vite » de package.json impose à tout l'arbre la version de vite déclarée (6.4.6) : sans
// elle, npm 10.9 s'arrêtait sur « Cannot read properties of null (reading 'edgesOut') » en explorant les pairs
// facultatifs de vite 8 que propose @vitest/mocker (constaté le 2026-11-27, aussi dans une copie isolée).
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    setupFiles: ['src/test/setup.ts'],
    globals: false,
    projects: [
      { extends: true, test: { name: 'application', include: ['src/**/*.test.{ts,tsx}'], environment: 'jsdom' } },
      { extends: true, test: { name: 'regles', include: ['tests/rules/**/*.test.ts'], environment: 'node' } },
    ],
    // Mesure de couverture (point 18), lancée par « npm run test:couverture » sur les tests de src seulement.
    // include liste tout le code de src, y compris les fichiers qu'aucun test ne charge : sans lui, Vitest 4 ne
    // compte que les fichiers chargés et la part couverte paraîtrait meilleure qu'elle n'est. Pour la même raison,
    // le script écarte de cette mesure les tests qui lisent le code source comme du texte (src/test et
    // sansEmoji.test.ts, import « ?raw ») : constaté le 2026-11-27, Vitest compte alors chaque fichier lu comme
    // « chargé », avec zéro instruction, et la part des instructions couvertes passait de 52 % à 73,5 % sans
    // qu'un test de plus n'exécute ce code. Ces tests restent lancés par « npm test ». Rapport dans coverage/
    // (ignoré par Git) : résumé texte à l'écran, pages HTML pour le détail.
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/**/*.d.ts'],
      reporter: ['text-summary', 'html'],
      reportsDirectory: 'coverage',
    },
  },
});
