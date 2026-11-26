# Le Classeur

L'app d'organisation du jour J : le déroulé heure par heure, le matériel, les cartons, les kits, qui fait quoi, les prestataires, et le classeur à imprimer pour la wedding planner et les témoins.

L'app a sa propre base de données : tout est enregistré dans le dossier `data/`, sur l'ordinateur qui la fait tourner. Elle ne dépend d'aucun service extérieur.

## Ce qu'il faut

- **Node.js**, version LTS : à télécharger sur https://nodejs.org, puis installer normalement. C'est la seule chose à installer.

## Lancer l'app sur votre ordinateur

1. Récupérez le code : sur la page GitHub du dépôt, bouton vert **Code → Download ZIP**, puis décompressez. Vous pouvez aussi utiliser GitHub Desktop.
2. Ouvrez un terminal dans le dossier :
   - **Mac** : clic droit sur le dossier → *Services* → *Nouveau terminal au dossier*.
   - **Windows** : ouvrez le dossier, tapez `cmd` dans la barre d'adresse, puis Entrée.
3. Tapez :

   ```
   npm start
   ```

4. Ouvrez **http://localhost:3000** dans votre navigateur.

Pour arrêter l'app : `Ctrl + C` dans le terminal. Les données restent enregistrées.

## Utiliser l'app à deux sans la mettre en ligne

Au lancement, le terminal affiche aussi une adresse du type `http://192.168.1.12:3000`. Depuis un téléphone ou un autre ordinateur **connecté au même wifi**, ouvrez cette adresse : vous travaillez sur la même base, et les modifications apparaissent en direct chez l'autre.

- Sur Mac, si une fenêtre demande d'« accepter les connexions entrantes » pour `node`, cliquez sur **Autoriser**.
- Ça ne marche que si l'ordinateur qui fait tourner l'app est allumé, que l'app est lancée et que vous êtes sur le même wifi.

## Premiers pas

- Au premier lancement, choisissez qui vous êtes (Yous ou Dany). Chaque modification est signée de ce prénom.
- Pour découvrir l'app : **Réglages → Charger les données d'exemple**. Les prénoms des témoins dans l'exemple sont fictifs.
- Pour commencer pour de vrai : **Réglages → Repartir de zéro**. Les zones, les rôles et les kits types sont conservés.

## Ce que fait l'app

| Écran | Rôle |
| --- | --- |
| Accueil | Compte à rebours, avancement, points à régler détectés automatiquement |
| À traiter | Conflits (personne à deux endroits, prestataire pas encore arrivé, battement serré, élément orphelin, prestataire non confirmé) et modifications à valider par l'autre |
| Déroulé | Veille, jour J et lendemain ; vues Mariés, Invités, Équipe, Prestataires ; pour chaque moment, les **cartons à apporter** et le matériel |
| Matériel & déco | Quantités, carton ou lieu de rangement, zone, qui apporte, installe et récupère |
| Kits & boîte à outils | Listes à cocher, avec la personne qui garde chaque kit |
| Qui fait quoi | Missions par personne et charge sur la journée (chevauchements en rouge, suggestion de rééquilibrage) |
| Prestataires | Horaires, besoins sur place, repas, enveloppes de solde |
| Le classeur | PDF à imprimer pour la wedding planner, les témoins ou les prestataires |
| Historique | Toutes les modifications, annulables une par une, et des points de sauvegarde à restaurer |
| Étiquettes | Planche A4 d'étiquettes de cartons avec QR code ; le QR ouvre la fiche du carton sur le téléphone |

**Validation par l'autre** : par défaut, supprimer quelque chose, changer un horaire ou ajouter un moment ou un prestataire part en validation chez l'autre personne. Ça se règle dans *À traiter*.

## Vos données

- Tout est dans `data/db.json`. Ce dossier n'est **jamais** envoyé sur GitHub (voir `.gitignore`).
- Une sauvegarde automatique est faite chaque jour dans `data/snapshots/`, gardée 60 jours. Une autre est faite avant chaque restauration ou remise à zéro.
- Pour une copie de sécurité, copiez le dossier `data/`, ou utilisez **Réglages → Télécharger une copie**.

## Mettre l'app en ligne sur Netlify (avec mot de passe)

L'app est prête pour Netlify : le site est servi depuis `public/`, les données sont stockées dans **Netlify Blobs** (le stockage intégré à Netlify), et tout accès aux données demande le mot de passe. Sans mot de passe configuré, la version en ligne refuse de servir les données.

1. Sur https://app.netlify.com : **Add new project → Import an existing project → GitHub**, puis choisissez `classeur-mariage`. Autorisez Netlify à voir ce dépôt privé s'il le demande.
2. Netlify lit `netlify.toml` tout seul : ne changez rien aux réglages de build.
3. Avant de lancer le déploiement, ou juste après : **Project configuration → Environment variables → Add a variable**.
   - Key : `APP_PASSWORD`
   - Value : votre mot de passe
   - Scopes : laissez « All scopes », ou au minimum **Functions**.
4. Lancez le déploiement. Si vous avez ajouté la variable après, faites **Deploys → Trigger deploy → Deploy project**.
5. Vous pouvez changer l'adresse dans **Project configuration → Change project name** (par exemple `classeur-yd`, qui donne `classeur-yd.netlify.app`).

Sur chaque appareil, le mot de passe est demandé une seule fois, puis retenu. Le lien « Se déconnecter » en bas du menu l'efface.

**À savoir :**
- La synchro en ligne se fait toutes les 10 secondes, et immédiatement quand on revient sur l'app. En local, elle est instantanée.
- La base en ligne est séparée de celle de votre ordinateur. Pour reprendre ce que vous avez saisi en local : **Réglages → Télécharger une copie** en local, puis **Réglages → Importer une copie** en ligne.
- Chaque envoi de code sur GitHub déclenche un nouveau déploiement Netlify, qui consomme des crédits sur les offres à crédits. Mieux vaut regrouper les modifications.
- Les données ne sont jamais dans le dépôt GitHub. Le mot de passe non plus : il vit uniquement dans la variable `APP_PASSWORD` de Netlify.

## Pour les curieux : le code

- `lib/core.js` : la logique de la base (historique, validations, sauvegardes), commune aux deux versions.
- `server.js` : version locale, données dans `data/` (aucune dépendance à installer).
- `netlify/functions/api.mjs` + `lib/blobs-adapter.js` : version en ligne, données dans Netlify Blobs.
- `seed.js` : structure de départ et données d'exemple.
- `public/` : l'interface (HTML, CSS, JavaScript sans étape de compilation).
- `public/js/vendor/qrcode.js` : générateur de QR codes (Kazuhiko Arase, licence MIT).

Variables possibles : `PORT` (3000 par défaut), `DATA_DIR`, `APP_PASSWORD` (facultatif en local, obligatoire en ligne).
