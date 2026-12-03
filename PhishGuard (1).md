# PhishGuard — Cahier des charges pour Codex

## 1. Objectif
Créer un site web statique de sensibilisation et de détection heuristique du phishing (hameçonnage). Le site simule une boîte mail sécurisée, analyse automatiquement les messages et permet d'inspecter chaque lien sans l'ouvrir.

## 2. Instructions pour Codex
Réaliser un prototype fonctionnel, responsive, en français, avec HTML5, CSS3 et JavaScript vanilla. Aucun backend, aucune clé API, aucune dépendance obligatoire ni connexion à une vraie messagerie. Créer tous les fichiers nécessaires, tester les fonctionnalités et documenter le lancement dans README.md.

## 3. Interface
- Nom : PhishGuard. Style moderne de cybersécurité, bleu nuit, avec indicateurs verts, orange et rouges accompagnés de texte.
- Barre latérale : boîte de réception, messages suspects, corbeille, scanner URL et tableau de bord.
- Liste des mails : expéditeur, objet, date, aperçu et niveau de risque.
- Panneau de lecture : contenu du message, adresse réelle de l'expéditeur, liens affichés comme texte non cliquable, bouton « Inspecter le lien », bouton « Signaler » et bouton « Supprimer ».
- Rapport d'analyse : domaine réel, score, règles déclenchées, conseils et limites de la détection.
- Scanner manuel : champ permettant de coller une URL et bouton « Analyser ».
- Tableau de bord : nombre de mails analysés, suspects, à risque élevé et signalés.

## 4. Moteur de détection
Analyser automatiquement les mails fictifs au chargement. Extraire les URL, examiner l'expéditeur et le contenu. Le bouton Inspecter affiche les détails du lien sélectionné, sans effectuer de requête réseau.

| Règle heuristique | Points |
|---|---:|
| Domaine imitant une marque connue (comparaison avec une liste locale de domaines officiels) | 30 |
| URL utilisant une adresse IP comme hôte | 20 |
| Demande de mot de passe ou de données sensibles | 25 |
| Expressions d'urgence ou de menace | 15 |
| URL HTTP sans HTTPS | 10 |

Additionner les règles distinctes, plafonner à 100. Pour plusieurs liens, utiliser le score URL maximal combiné aux signaux du message, sans compter deux fois la même règle. Le scanner manuel ne doit appliquer que les règles pertinentes pour une URL.

- 0–29 : risque faible détecté.
- 30–59 : suspect.
- 60–100 : risque élevé.

Afficher les raisons de chaque résultat. Ces seuils sont des choix pédagogiques non validés, pas des probabilités. Un score faible ne garantit jamais la sécurité. Une URL invalide ou un protocole non pris en charge doit être signalé comme non analysable, jamais comme sûr. HTTPS seul ne prouve pas la légitimité.

## 5. Sécurité du prototype
- Utiliser `new URL()` pour analyser les URL absolues HTTP/HTTPS et identifier le véritable hostname ; comparer les domaines avec des limites de labels correctes.
- Ne jamais visiter, prévisualiser, charger ou rediriger vers une URL analysée. Aucun fetch vers les liens soumis.
- Afficher les contenus non fiables avec `textContent`, jamais avec `innerHTML`. Ne pas charger d'images distantes ni exécuter de HTML provenant des mails.
- Utiliser uniquement des exemples fictifs, notamment des domaines réservés `.example`. Ne pas collecter de véritables identifiants.
- Conserver uniquement les états de lecture, signalement et suppression dans localStorage ; proposer une réinitialisation. Ne pas stocker les URL manuellement saisies par défaut.
- Conseiller de vérifier une demande sensible via un canal officiel indépendant.

## 6. Structure proposée
```text
phishguard/
├── index.html
├── css/style.css
├── js/app.js
├── js/detector.js
├── data/emails.json
└── README.md
```

Préparer au moins huit mails fictifs variés : newsletter, message universitaire, fausse banque, faux colis, fausse facture, demande urgente, message légitime contenant HTTPS et exemple avec plusieurs liens. Prévoir des cas ambigus et des messages sans lien.

## 7. Plan de réalisation
1. Créer l'interface de messagerie responsive.
2. Ajouter les données fictives et la navigation entre messages.
3. Implémenter le moteur de détection et les rapports explicables.
4. Ajouter le scanner manuel, le signalement, la corbeille et les statistiques.
5. Ajouter la persistance locale et les tests, puis finaliser le README.

## 8. Critères d'acceptation
- Les messages sont analysés automatiquement dès le chargement.
- Chaque lien peut être inspecté sans être ouvert.
- Les scores, raisons et statistiques sont cohérents et se mettent à jour.
- Les URL invalides, protocoles dangereux, domaines trompeurs et messages sans lien sont traités correctement.
- Une chaîne HTML malveillante est affichée comme texte inerte.
- Les boutons fonctionnent, les états persistent après actualisation et la réinitialisation fonctionne.
- L'interface fonctionne sur ordinateur et mobile, avec navigation clavier et libellés accessibles.
- Aucune erreur JavaScript dans la console, aucune requête vers les URL analysées.

## 9. Lancement
Depuis le dossier du projet, exécuter `python -m http.server 8000`, puis ouvrir `http://localhost:8000`. Le serveur sert uniquement les fichiers statiques et permet de charger le JSON local. Le site pourra être hébergé sur GitHub Pages.

## 10. Évolutions futures (hors MVP)
Vérification de réputation via Google Safe Browsing ou VirusTotal avec backend protégeant les clés et respectant la confidentialité des URL, intégration à une vraie messagerie, extension navigateur, analyse de QR codes, authentification des expéditeurs (SPF/DKIM/DMARC) et machine learning évalué sur des données représentatives.

Le MVP est un prototype éducatif, pas un filtre de sécurité de production.
