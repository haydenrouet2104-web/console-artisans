# Atelier, console de distribution artisanale

Console statique en français. La démo publiée sur GitHub Pages ouvre directement des exemples fictifs. Elle ne conserve pas les modifications au rechargement.

## Lancement local

Depuis le dossier qui contient `index.html` (`console/` dans le ZIP, la racine du dépôt sur GitHub), lancez :

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Ouvrez http://127.0.0.1:8000/ pour une session vide, ou http://127.0.0.1:8000/?demo=1 pour la démo. Aucun build ni paquet à installer.

## Parcours

- **Vue d’ensemble** : file de priorités et accès direct à la commande, à l’artisan, au produit ou au ticket concerné.
- **Ventes** : liste et fiche côte à côte sur ordinateur. Sur mobile, le choix ouvre une vue dédiée. Préparation du message, confirmation manuelle de transmission, transporteur, suivi, livraison, coûts, preuves d’envoi et SAV.
- **Artisans** : pipeline, agenda des relances et répertoire. Les fiches relient les échanges, les produits et les ventes.
- **Catalogue** : fiches de sélection, filtres par étape, prix, critères et marge. Les annonces ont une liste et une vue de couverture par canal.
- **Pilotage** : rapports sur 7, 30 ou 90 jours, résultat estimé, panier moyen, répartition par canal, cible mensuelle et simulateur de marge.
- **Organisation** : plan de lancement, journal interne, messagerie, comptes, réglages et apparence.
- **Recherche** : bouton Rechercher ou Cmd/Ctrl + K. Recherche dans les fiches et accès aux écrans.

## Données et intégrations

L’application hors de Claude ne contient aucune base distante. Les saisies restent en mémoire, les marchés et transporteurs ne se synchronisent pas et la console n’envoie pas de messages. Les fonctions conditionnelles de la version source (photos, Gmail et IA) requièrent leurs capacités hôtes. Le téléchargement CSV fonctionne dans le navigateur. Seule la préférence d’apparence est enregistrée localement.

La console distingue le chiffre d’affaires enregistré du résultat estimé. Les montants du rapport proviennent des commandes saisies, après exclusion des statuts « Annulée » et « Remboursée ».

## Références de conception

- [Linear, file de tri](https://linear.app/docs/triage) pour l’accueil orienté vers les actions à traiter.
- [Shopify, vues de commandes](https://help.shopify.com/en/manual/fulfillment/managing-orders/viewing-orders/filtering-orders) pour les filtres par état d’exécution.
- [Pipedrive, pipeline](https://support.pipedrive.com/en/article/pipeline-view) pour le suivi de la prochaine activité.
- [Faire, portail des marques](https://www.faire.com/support/articles/360058339091) pour la séparation entre commandes, catalogue et analyse.
