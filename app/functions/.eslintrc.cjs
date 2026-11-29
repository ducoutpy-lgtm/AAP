// Configuration ESLint des fonctions serveur (point 16 de la troisieme passe niveau A, tache 4.3, 2026-11-29).
// Pourquoi ce fichier : « npm run lint » echouait (« No files matching the pattern "." ») car, faute de configuration
// propre, ESLint remontait jusqu'a app/.eslintrc.cjs, qui ignore le dossier functions.
// « root: true » arrete cette remontee : les fonctions ont leur propre configuration, sans l'ignorance du dossier parent.
// Regles : les memes recommandations que l'application (eslint:recommended et @typescript-eslint/recommended), sans
// les regles React, avec l'environnement Node du serveur. Le style Google du gabarit Firebase (paquet
// eslint-config-google present dans les dependances) n'est pas retenu : il imposerait de reecrire tout le code
// (guillemets, longueur des lignes, commentaires JSDoc) sans gain pour des fonctions non deployees.
// Le script « lint » de package.json ajoute --max-warnings 0 et --report-unused-disable-directives, comme celui de
// l'application : un avertissement fait echouer le lint au lieu de s'accumuler en silence.
module.exports = {
  root: true,
  env: { node: true, es2020: true },
  extends: ['eslint:recommended', 'plugin:@typescript-eslint/recommended'],
  parser: '@typescript-eslint/parser',
  ignorePatterns: ['lib', '.eslintrc.cjs'],
};
