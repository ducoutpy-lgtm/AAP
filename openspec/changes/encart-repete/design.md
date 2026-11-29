# Design

## Context

Mesure du 2026-11-29 sur tous les fichiers de résultats locaux : un seul groupe d'au moins trois pages d'un même site
au même titre et à la même date, celui de promotion-sante-occitanie.org (31 fiches). Dans la base : 14 rejetées, 16
« à corriger », 3 « proposées », aucune publiée. La vraie page de l'appel
(`.../appel-a-projet-prevention-des-violences-des-le-plus-jeune...`) fait partie du groupe.

## Decisions

### D1. Groupe = même site, même titre normalisé, même date de clôture, au moins trois adresses distinctes

Site : nom d'hôte de l'adresse. Titre : `filtres_pages.normaliser` (minuscules sans accents). Date : jour de clôture, ou
absence de date. Pourquoi trois : deux pages d'un même site peuvent légitimement porter le même appel (page de l'appel
et page d'actualité) ; la mesure ne trouve aucun groupe de trois hors de l'encart.

### D2. La page dont l'adresse reprend le titre est gardée

Score d'une adresse : nombre de mots du titre (quatre lettres au moins) présents dans son chemin normalisé. La page au
meilleur score est gardée si elle reprend au moins la moitié de ces mots ; sinon tout le groupe est écarté. Pourquoi :
la vraie page de l'appel reprend son titre dans son adresse ; une page où l'encart a été recopié ne le reprend pas.

### D3. Import et nettoyage appellent la même fonction pure

`encarts_repetes(fiches)` rend les adresses à écarter. L'import l'applique au lot lu (avant l'écriture) ; le nettoyage
l'applique à toute la collection lue (fiches déjà archivées comprises, pour que le groupe reste reconnu).

### D4. Par version de fiche, et rejet levé quand la page relue change (relecture approfondie du 2026-11-29)

Une même adresse peut avoir deux versions (extraction locale et extraction par l'API) : seule la version qui porte le
titre et la date de l'encart est écartée, l'autre (« Mécénat pour le handicap 2027 ») reste (`versions_d_encart`,
commit `339623e`). Un rejet « encart répété » posé par le nettoyage est levé à l'import quand la version relue de la
page n'a plus la clé (site, titre, date) de l'encart ; il reste si la relecture reprend le même encart (commit
`a61e0ec`, même principe que le rejet « page bloquée »).

## Risks / Trade-offs

- [Un site publie vraiment trois appels au même titre et à la même date sur trois pages] → ils seraient écartés sauf un ;
  la mesure n'en trouve aucun ; le compteur « encart-repete » de l'import le montrerait.
- [Groupe formé d'un lot à l'autre] → l'import ne voit que le lot lu ; le nettoyage, lancé à la main, voit toute la base.

## Migration Plan

Nettoyage de la base : essai à blanc, puis `--reel` sur accord direct de Monsieur DUCOUT (sauvegarde avant écriture).
