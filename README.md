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

## Espaces par plateforme

Le menu **Plateformes** ouvre un répertoire distinct par canal. Un client peut être rattaché avant l’ajout de sa première annonce. Les listes regroupent, par artisan, les annonces du canal et les commandes saisies. Une commande ne contribue aux compteurs d’une annonce que si le champ **Annonce associée** est renseigné. Les anciennes commandes restent consultables dans l’espace Ventes.

La démo Etsy contient trois clients fictifs et cinq annonces, dont deux pour un même produit. Elles permettent de vérifier que les commandes ne sont pas attribuées à plusieurs annonces par erreur.

## Relier une boutique Etsy

Les scripts Python de l’archive complète permettent une consultation en lecture seule depuis cet ordinateur. GitHub Pages affiche la démo publique et ne stocke aucun identifiant ou jeton Etsy.

1. Créez une application autorisée sur le [portail développeur Etsy](https://developers.etsy.com/documentation/) avec son adresse de retour HTTPS enregistrée. Pour une boutique cliente, le niveau d’accès de l’application doit autoriser cette utilisation.
2. Configurez uniquement sur votre ordinateur les variables d’environnement `ATELIER_ETSY_KEY` et `ATELIER_ETSY_SECRET`. Conservez les secrets et le fichier des boutiques en dehors du projet. Le fichier n’est jamais servi par la console.
3. À la racine du ZIP extrait, exécutez la commande suivante avec l’identifiant numérique de la boutique et votre adresse de retour HTTPS. Son propriétaire ouvre le lien et autorise la lecture. L’adresse de retour se colle uniquement dans le champ masqué du script.

```sh
python3 server/authorize_etsy.py --callback https://votre-domaine/retour-etsy \
  --shop IDENTIFIANT_BOUTIQUE --shops ~/.config/atelier/etsy-shops.json
```

4. Démarrez cette version sur votre ordinateur :

```sh
python3 server/etsy.py --shops ~/.config/atelier/etsy-shops.json
```

Ouvrez http://127.0.0.1:8000/#market/etsy puis choisissez une **Boutique Etsy connectée**. L’autorisation peut être répétée pour chaque boutique. Pour voir les commandes privées depuis d’autres appareils, il faut un hébergement privé et une connexion utilisateur adaptés.

Le connecteur affiche les annonces par statut, le prix, la photo, les favoris et le nombre de commandes payées et non expédiées contenant cette annonce. Il relit la fiche une fois par minute tant qu’elle est visible. Etsy calcule les vues quotidiennement pour les annonces actives. Un compteur de vues nul ou indisponible est affiché sous forme de tiret, car Etsy ne garantit pas qu’un zéro représente un total confirmé. Les statistiques avancées de trafic restent accessibles dans le [Gestionnaire de boutique Etsy](https://help.etsy.com/hc/en-us/articles/115015774268-How-to-Use-Etsy-Stats-for-Your-Shop).
