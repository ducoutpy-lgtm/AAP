// Configuration ESLint de l'application (gabarit Vite React TypeScript). Absente jusqu'au lot 0 du 2026-10-14 :
// « npm run lint » echouait faute de fichier de configuration. Les dossiers dist et functions ne sont pas lintes.
//
// Les modules geles par le lot 0 (2026-10-14) ont ete degeles le 2026-10-19 (changement degel-application-complete) :
// toute l'application est lintee.
module.exports = {
  root: true,
  env: { browser: true, es2020: true },
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
    'plugin:react-hooks/recommended',
  ],
  ignorePatterns: [
    'dist',
    'functions',
    '.eslintrc.cjs',
  ],
  parser: '@typescript-eslint/parser',
  plugins: ['react-refresh'],
  // react-hooks/exhaustive-deps (avertissement de plugin:react-hooks/recommended) s'applique a toute l'application
  // depuis le 2026-11-29 (point 16 du plan niveau A, tache 4.3) : elle etait coupee pour une vingtaine de pages d'avril
  // dont les fonctions de chargement etaient redefinies a chaque rendu. Ces fonctions passent desormais par useCallback,
  // les listes filtrees par useMemo ; une desactivation n'est gardee que pour un effet joue une seule fois au montage,
  // avec un commentaire qui dit pourquoi.
  rules: {
    'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
  },
};
