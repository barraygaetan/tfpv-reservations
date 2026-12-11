# DESIGN.md — Réservations TFPV, charte V2 « Origine »

Direction inspirée de compagniefruitiere.fr (site du groupe) et adaptée à un outil de saisie dense.
Ce qui est repris du site : Montserrat partout, fond blanc et gris clair, orange de marque `#EA5B0C`,
en-tête blanc au coin bas-gauche arrondi, libellés en capitales espacées, vignettes rondes,
illustrations au trait. Ce qui n'est pas repris : le logo (à déposer tel quel), les photos, les textes.

## Couleurs

| Jeton | Valeur | Rôle |
|---|---|---|
| `--brand` | `#EA5B0C` | Logo, onglet actif (filet 3 px), médaillons, jauges, focus. Jamais pour un texte de moins de 24 px. |
| `--action` | `#C44A08` | Fond des boutons principaux (texte blanc 4,85:1). Survol `#A63F07`. |
| `--action-text` | `#A63F07` | Liens, boutons secondaires (contour `--action`), texte sur `--brand-tint`. |
| `--brand-tint` | `#FDEEE6` (bord `#F3C3A6`) | Sélection, rappel du cut-off, pastilles d'icône. |
| `--ink` | `#333333` | Titres, chiffres, bandeau de totaux (texte secondaire dessus `#C9C9C9`). |
| `--text` | `#4D4D4D` | Texte courant dans les cartes. |
| `--muted` | `#5C5C5C` | Aides, méta-données ; `#6B6B6B` minimum sur fond blanc. |
| `--ground` | `#F7F7F5` | Fond de page. |
| `--band` | `#ECECE8` (bord `#DEDED9`) | Bandeau de titre sous l'en-tête. |
| `--panel` | `#FFFFFF` | Cartes. |
| `--line` | `#E3E3E0` / `#ECECE9` / `#F0F0EE` | Bords de carte / de tableau / séparateurs de lignes. |
| `--success` | `#2F6F3A` sur `#E6F2E7` | Disponible, OK. |
| `--warning` | `#8A5A00` sur `#FFF3D6` | Épuisé, attention. |
| `--danger` | `#B3261E` sur `#FCE8E6` | Surbooking, erreur, annulation, clôture. |
| `--neutral` | `#5C5C5C` sur `#F0F0EE` | Clos, en attente. |
| `--info` | `#2E5A88` sur `#E3EDF7` | Rôle utilisateur TF. |

Pas de mode sombre pour l'instant. Tous les couples texte/fond ci-dessus passent 4,5:1.

## Typographie

Montserrat (Google Fonts), 400 · 500 · 600 · 700. Chiffres en `tabular-nums`.

| Usage | Taille / graisse / interligne |
|---|---|
| Titre de page | 30 / 600 / 1.2 |
| Titre de section | 20 / 600 |
| Chiffre clé | 38 / 700 / 1.1 (28 dans les bandeaux) |
| Texte | 14 / 400 / 1.5 |
| Tableau | 13 / 400 |
| Libellé, onglet, bouton | 11–12 / 600–700, capitales, espacement 0.06–0.14em |

## Espacement et mise en page

Grille de 4 px : 4, 8, 12, 16, 20, 24, 32, 48. Contenu max 1 280 px, marges 32 px (16 px sur mobile).
Structure de page : en-tête blanc → bandeau de titre gris (sur-titre, titre, phrase, onglets) → contenu.

## Forme et profondeur

- Rayons : champs 8, blocs internes 12, cartes 16, boutons/étiquettes 999.
- Signature : en-tête `border-radius: 0 0 0 28px` (24 sur mobile), le bandeau passe dessous (`margin-top: -28px`).
- Une seule ombre : `0 1px 2px rgba(0,0,0,.05), 0 12px 28px rgba(0,0,0,.06)` (en-tête), et une ombre orange légère sur le navire sélectionné. Les cartes n'ont qu'un filet.

## Composants

- **Bouton principal** : pilule, fond `--action`, texte blanc 12/700 capitales. Désactivé : `#ECECE9` / `#6B6B6B` (sur bandeau sombre : `#4D4D4D` / `#C9C9C9`).
- **Bouton secondaire** : pilule, contour `--action`, texte `--action-text`.
- **Bouton discret / destructif** : pilule, contour `--line`, texte `--danger` pour Annuler/Supprimer.
- **Onglets** : texte 12/600 capitales, actif 700 + filet bas 3 px `--brand`.
- **Champs** : 42 px (48 sur mobile), bord `#CFCFCB`, focus contour 2 px `--brand`. Libellé au-dessus en capitales 11/600.
- **Étiquettes d'état** : pilule 12/600 avec les couples d'état ci-dessus.
- **Médaillon** : cercle 44–72 px. Navire (icône bateau, plein orange si sélectionné), date (jour + mois, contour orange 2 px), étape (numéro sur orange).
- **Bandeau de total** : fond `--ink`, filet gauche 4 px `--brand`, chiffre 28–30/700 blanc.
- **Tableaux** : en-têtes 11/600 capitales sur `#FAFAF8`, lignes 13 px, survol `#FBFAF7`, cadre arrondi 12 px.

## Images et icônes

- Logo : emplacement réservé dans l'en-tête (Transit Fruits ou groupe), fichier officiel à déposer.
- Illustrations : les dessins au trait de la Compagnie Fruitière (ananas, bananes, bananier, feuille de bananier, feuille de banane, feuille, fleur, conteneur, ancre, carton de bananes), repassés en gris `#333333` et allégés. En filigrane uniquement : opacité 8–14 % sur le bandeau gris ou un état vide, 20–25 % en blanc sur l'orange (`filter: brightness(0) invert(1)`). Une par zone, en bord de cadre, jamais derrière un tableau ni du texte courant.
- Icônes au trait 1,6–1,8 px, `currentColor`, jamais d'emoji.
