# Tado-Automatic

[Français](#français) · [English](#english)

## Français

Workflow n8n pour adapter une zone de chauffage Tado à la température intérieure, à la météo, aux horaires et à la saison, avec alertes Telegram d'humidité et de fenêtre ouverte.

### Fichier

[Tado.json](Tado.json) contient 32 éléments : 30 nœuds de workflow et 2 notes explicatives. L'export est désactivé et anonymisé : aucune donnée épinglée, aucun identifiant de credential, token de session ou état d'exécution n'est inclus.

### Nouveautés du 15/12/2026 — Nuit adaptative et planification précise

La consigne de nuit n'est plus fixe : elle s'adapte à la saison et au froid actuel ou prévu lorsque le logement est occupé. Les températures du tableau sont des **consignes de confort**, pas des températures intérieures garanties.

| Température extérieure de référence | Hiver (déc.–fév.) | Printemps (mars–mai) | Été (juin–août) | Automne (sept.–nov.) |
|---:|---:|---:|---:|---:|
| ≥ 10 °C | 19,5 °C | 18,5 °C | 18 °C | 19 °C |
| 5 °C | 20 °C | 19 °C | 18,5 °C | 19,5 °C |
| 0 °C | 20,5 °C | 19,5 °C | 19 °C | 20 °C |
| ≤ −5 °C | 21 °C | 20 °C | 19,5 °C | 20,5 °C |
| Météo indisponible | 20 °C | 19 °C | 18,5 °C | 19,5 °C |

Ce tableau donne le plancher nocturne à partir de 23 h, avec les paramètres par défaut, avant toute anticipation du réveil. Entre 22 h et 23 h, la base augmente de 0,5 °C. La phase nocturne se poursuit jusqu'à 6 h en semaine et 8 h le week-end (heures configurables).

1. Le code retient la plus basse des températures disponibles : température extérieure valide et minimum des prévisions proches suffisamment complètes et fraîches (6 heures par défaut, 6 à 12 heures configurables).
2. La correction est `clamp((10 - température_de_référence) / 10, 0, 1.5)`. Elle progresse de 0,1 °C par degré extérieur en dessous de 10 °C, jusqu'à +1,5 °C. Sans aucune météo exploitable, elle vaut +0,5 °C.
3. Le code ajoute cette correction et `COMFORT_OFFSET_C` à la base saisonnière. L'offset ne peut pas faire descendre la cible sous cette base. La consigne est bornée par les limites Tado et le plafond logiciel de 22 °C, puis arrondie au palier autorisé le plus proche (0,5 °C dans la plage de confort).
4. Le plancher dynamique empêche les réductions solaire, météo et tendance ou les modes éco de faire descendre la consigne nocturne en dessous de la cible occupée. Le retour depuis une ancienne consigne trop basse peut passer outre le délai minimum et le seuil d'écart. Le préchauffage du matin peut, lui, dépasser ce plancher.
5. Les exceptions restent prioritaires : fenêtre ouverte (réduction temporaire à `Min_thérmostat`), absence (règles d'absence conservées), arrêt manuel lorsque `RESPECT_MANUAL_OFF` s'applique et absence de données Tado valides (aucune commande). En journée, les règles habituelles restent en vigueur.

Exemple : en hiver, il fait 6 °C dehors et −3 °C est prévu dans les six prochaines heures. La référence est −3 °C, la base après 23 h est 19,5 °C et la correction +1,3 °C. Après arrondi au demi-degré, la consigne est 21 °C.

**Planificateur :** le déclencheur utilise désormais le cron n8n `0 0,30 * * * *` (seconde 0, minutes 0 et 30). Il est aligné sur l'heure et la demi-heure selon le fuseau de planification de n8n, plutôt que sur l'instant d'activation. Les horaires de confort utilisent séparément `TIMEZONE` (Europe/Paris par défaut).

**Diagnostic nocturne :** dans la sortie du nœud Décision chauffage, `debug_thermique` indique notamment `nuit_dynamique`, `base_nocturne_c`, `temperature_reference_nocturne_c`, `minimum_prevu_nocturne_c`, `correction_froid_nocturne_c`, `secours_meteo_nocturne`, `plancher_nocturne_c`, `plancher_nocturne_applique` et `exception_fenetre_nocturne`. Le champ `cible` est la consigne calculée finale ; `action` indique si une commande est requise.

**Migration :** le dépôt conserve le diagnostic manuel, les notes explicatives et les champs météo en °C. L'export est anonymisé : aucun compte, mot de passe, ID logement/zone/chat, jeton Browserless, référence de credential, mesure personnelle ou état d'exécution n'est repris de l'installation. La ville et les coordonnées sont à configurer ; l'azimut de 180° est un exemple générique, pas l'orientation d'un logement réel. Ne pas publier les identifiants après configuration. Renouveler les secrets s'ils ont déjà été partagés et les stocker dans un mécanisme sécurisé de votre installation.

**Tests :** exécuter `node test-decision.cjs` (Node.js, sans dépendance). Les 22 scénarios de décision hors ligne vérifient les saisons, les prévisions froides, la météo absente/périmée/désactivée, l'absence, la fenêtre, l'arrêt manuel, les limites de délai et les données Tado indisponibles. Le test vérifie aussi la syntaxe des nœuds Code, les connexions et l'état désactivé de l'export. Aucun appel réel à Tado, Telegram, OpenWeatherMap ou Browserless n'est effectué.

### À quoi servent les nœuds ?

| Nœud(s) | Rôle |
|---|---|
| Schedule Trigger1 | Lance le contrôle à HH:00 et HH:30. |
| Diagnostic Tado (manuel), Activer diagnostic | Lance le mode diagnostic sans piloter le chauffage. |
| Configuration Tado | Identifiants et zone cible ; expression qui sélectionne le mode diagnostic. |
| Configuration Logement | Géolocalisation météo/solaire, horaires, seuils et paramètres de confort et d'alerte. |
| Tado Refresh Token, Vérification Token | Réutilise ou renouvelle le token de session ; choisit le parcours de réautorisation si nécessaire. |
| Demander nouveau device code, HTTP Request, Code in JavaScript | Demande un device code, passe par Browserless puis récupère le token et revient à la vérification. |
| Session Tado, Mode diagnostic ? | Fournit la session commune et oriente l'exécution vers le diagnostic ou le chauffage. |
| Lire compte Tado, Lister zones Tado, Résultat diagnostic Tado | Vérifie les logements accessibles et les zones HEATING, signale les erreurs de configuration. |
| Lire état zone Tado | Récupère les mesures intérieures, le signal fenêtre, la consigne et l'état du thermostat. |
| Lire météo | Récupère les prévisions OpenWeatherMap sur cinq jours, en unités métriques. |
| Fusionner données | Normalise et contrôle la fraîcheur des données, prépare les mesures et les prévisions ; utilise le cache météo si valide. |
| Décision chauffage | Calcule la consigne, applique les règles de confort et de sécurité, évalue l'humidité, détermine les actions et messages. |
| Action = UPDATE ? | Sépare une consigne à appliquer d'une décision sans modification. |
| Appliquer overlay Tado | Envoie la nouvelle consigne en mode ON via l'API Tado. |
| Mémoriser update, Aucune modification nécessaire, Journal décision | Enregistre l'ajustement réussi ou l'absence de changement et expose le résultat. |
| Humiditer, Send a text message, Mémoriser alerte humidité | Filtre les alertes, envoie le message Telegram et mémorise l'envoi réussi. |
| Fenêtre ouverte à signaler ?, Telegram fenêtre ouverte, Mémoriser alerte fenêtre | Gère la notification d'ouverture et les rappels anti-spam. |
| Mode d’emploi, Comprendre les alertes | Notes explicatives dans l'éditeur n8n, sans exécution. |

### Fonctionnalités conservées

- Diagnostic manuel du compte et des zones Tado, avec vérification du couple `HOME_ID` / `ZONE_ID` et du type `HEATING`.
- Erreurs HTTP et absence de notification expliquées dans la sortie : `tado_error_code`, `tado_error_message` et `humidity_alert_blocked_reason`.
- Session d'authentification commune aux requêtes, y compris après une réautorisation par device code.
- Décision de chauffage enrichie : présence lorsqu'elle est disponible, tendance sur des mesures distinctes, anticipation horaire, estimation solaire et inertie thermique.
- Prévisions météo sur cinq jours : anticipation limitée des redoux et refroidissements, avec priorité au confort mesuré.
- Contrôle de la fraîcheur des mesures Tado et de la météo, avec cache temporaire des prévisions.
- Consignes de 6 à 25 °C : pas de 1 °C entre 6 et 14 °C, puis de 0,5 °C à partir de 15 °C. Le code demande une consigne en mode ON et respecte l'arrêt manuel selon `RESPECT_MANUAL_OFF`.
- Humidité : seuils normal/critique, hystérésis, confirmation sur plusieurs mesures, estimation du point de rosée et comparaison avec l'air extérieur.
- Fenêtre ouverte : signal natif Tado, passage à la consigne éco, temporisation et alerte Telegram avec rappel configurable.
- Les délais entre alertes ne sont mémorisés qu'après confirmation de l'envoi Telegram.

### Configuration

1. Importer `Tado.json` et laisser le workflow désactivé pendant la configuration.
2. Dans **Configuration Tado**, remplacer `YOUR_TADO_EMAIL`, `YOUR_TADO_PASSWORD`, `YOUR_CLIENT_ID` et `YOUR_ID_TELEGRAM`. Voir [Identifiants Tado](#identifiants-tado) pour le `CLIENT_ID` public et la récupération de `HOME_ID` et `ZONE_ID` ; laisser ces deux valeurs en attente si elles sont encore inconnues.
3. Dans **Configuration Logement**, renseigner `Lat` et `Lon` (valeurs neutres `0`), l'orientation des fenêtres, le fuseau horaire et les paramètres de confort.
4. Dans **Lire météo**, remplacer `YOUR_CITY,COUNTRY_CODE`, sélectionner les credentials OpenWeatherMap et conserver **5 Day Forecast** avec le format **Metric** (°C).
5. Sélectionner les credentials du bot dans les deux nœuds Telegram.
6. Dans **HTTP Request**, configurer Browserless et remplacer `YOUR_BROWSERLESS_TOKEN`. Ce nœud sert à la récupération de l'authentification Tado par device code.
7. Exécuter **Diagnostic Tado (manuel)**, puis ouvrir **Résultat diagnostic Tado**. Si `HOME_ID` est inconnu, commencer par relever le bon `id` dans `logements_accessibles`, le renseigner et relancer le diagnostic. Choisir ensuite l'`id` de la pièce de type `HEATING` dans `zones_disponibles` et le reporter dans `ZONE_ID`. Ne pas utiliser le rang de la pièce dans la liste.
8. Relancer le diagnostic jusqu'à obtenir `ZONE_CONFIGUREE_TROUVEE`. Ce résultat confirme l'existence et le type de la pièce, pas encore la disponibilité de ses mesures. La branche de diagnostic n'applique aucune consigne et n'envoie aucun message Telegram. Conserver l'expression du champ `DIAGNOSTIC_TADO` : le déclencheur manuel l'active, le planificateur utilise la branche de chauffage.
9. Publier/activer le workflow une fois les réglages vérifiés. Le planificateur fonctionne à chaque heure et demi-heure et peut appliquer une consigne réelle. Consulter sa première exécution : `tado_api_ok` doit être `true`, `quality.humidity_valid` doit être `true` et les mesures doivent être présentes. Lors d'une migration, désactiver l'ancien workflow pour ne garder qu'un contrôleur de la zone.

Les données statiques conservent les tokens et l'historique dans votre instance lors des exécutions réussies du workflow publié. Les tests manuels ne sauvegardent pas cette mémoire : ils ne permettent pas de confirmer à eux seuls une humidité persistante entre plusieurs exécutions. Après un nouvel import, le parcours device code initialise l'authentification ; une exécution manuelle ne garantit pas que les nouveaux tokens seront conservés pour la prochaine exécution planifiée.

Avec des prévisions fraîches et suffisamment complètes, `debug_previsions.utilisables` doit être `true` ; `quality.weather_is_forecast_estimate` indique si la température extérieure est estimée.

### Identifiants Tado

Les trois identifiants sont différents :

| Champ dans Configuration Tado | Valeur à renseigner | Comment l’obtenir |
|---|---|---|
| `CLIENT_ID` | `1bb50063-6b0c-4d11-bd99-387f4a91cc46` | Identifiant OAuth **public** indiqué par [Tado dans son guide d’authentification](https://support.tado.com/en/articles/8565472-how-do-i-authenticate-to-access-the-rest-api). Il n’est pas propre à votre compte et aucun `client_secret` n’est nécessaire pour ce flux. |
| `HOME_ID` | ID du logement | Champ `id` de l’entrée souhaitée dans `homes`, obtenu par `GET /me`. |
| `ZONE_ID` | ID de la pièce | Champ `id` de la zone de type `HEATING`, obtenu par `GET /homes/{HOME_ID}/zones`. |

#### Méthode recommandée : diagnostic n8n

1. Importer le workflow désactivé. Dans **Configuration Tado**, renseigner l’adresse e-mail du compte Tado, le mot de passe et le `CLIENT_ID` public du tableau. Laisser `HOME_ID` et `ZONE_ID` avec leurs valeurs `YOUR_*` si les identifiants sont inconnus.
2. Vérifier la connexion à Browserless dans **HTTP Request**. Le workflow utilise ce service pour le parcours de connexion au compte Tado si aucun jeton de renouvellement valide n’est disponible. Ne publier ni mot de passe, ni jeton Browserless, ni résultat d’exécution contenant des jetons OAuth.
3. Ouvrir et exécuter le déclencheur **Diagnostic Tado (manuel)**. Dans l’exécution terminée, ouvrir **Résultat diagnostic Tado** → Output → JSON.
4. Dans `logements_accessibles`, repérer le logement voulu par son `name` et copier son `id` dans `HOME_ID` (le conserver comme chaîne de caractères dans le nœud de configuration). Au premier passage, l’appel aux zones peut échouer si `HOME_ID` vaut encore `YOUR_HOME_ID` ; le résultat de `/me` permet néanmoins de le corriger.
5. Relancer le diagnostic. Dans `zones_disponibles`, repérer le `name` de la pièce voulue et vérifier `type: HEATING`. Copier son champ `id` dans `ZONE_ID` (et non sa position dans le tableau ni le numéro de série du thermostat).
6. Relancer le diagnostic : `statut: ZONE_CONFIGUREE_TROUVEE` et `zone_selectionnee` doivent confirmer la pièce. Si le compte contient plusieurs logements ou pièces, la sélection reste manuelle. Vérifier ensuite les mesures lors de la lecture de la zone.

Exemple fictif d’une sortie de diagnostic :

```json
{
  "logements_accessibles": [{"id": 123456, "name": "Logement exemple"}],
  "zones_disponibles": [{"id": 3, "name": "Salon exemple", "type": "HEATING"}]
}
```

Dans cet exemple uniquement : `HOME_ID = 123456`, `ZONE_ID = 3`. Ne pas recopier ces deux valeurs fictives dans une installation réelle. Le diagnostic n’applique aucune consigne et n’envoie pas d’alerte ; l’authentification peut devoir être renouvelée après des tests manuels car n8n ne persiste pas leur mémoire statique.

### API REST Tado

L’adresse de base est [https://my.tado.com/api/v2](https://my.tado.com/api/v2). Il s’agit du préfixe des endpoints, pas d’une page de documentation interactive. Les identifiants et jetons sont distincts : `login.tado.com` sert à s’authentifier, `my.tado.com` à interroger ou piloter le logement. Les appels REST ci-dessous nécessitent l’en-tête HTTP `Authorization: Bearer <ACCESS_TOKEN>` ; les appels OAuth utilisent des paramètres encodés en formulaire.

#### Authentification OAuth 2.0 : Device Code

Le flux password grant n’est plus celui à utiliser. Tado documente le Device Code Flow pour les intégrations tierces. Procédure :

1. `POST https://login.tado.com/oauth2/device_authorize` avec `client_id` et `scope=offline_access` pour obtenir `device_code`, `user_code`, l’URL de validation et les délais `interval` / `expires_in`.
2. Ouvrir l’URL `verification_uri_complete` dans un navigateur et se connecter au compte Tado pour autoriser l’accès. Confirmer le code au besoin. Le nœud **HTTP Request** de ce projet tente cette étape via Browserless ; un échec peut imposer une validation manuelle ou une adaptation de l’automatisation.
3. Demander les jetons sur `POST https://login.tado.com/oauth2/token` avec `client_id`, `device_code` et `grant_type=urn:ietf:params:oauth:grant-type:device_code`. Attendre la confirmation et respecter l’intervalle retourné en cas de réponse `authorization_pending`, sans dépasser l’expiration du code.
4. Utiliser l’`access_token` comme jeton Bearer. Tado indique une courte durée de vie (10 minutes) : réutiliser le même jeton pendant une exécution et respecter l’expiration. Le `refresh_token` permet de demander un nouveau jeton d’accès sans refaire l’autorisation. Le jeton de renouvellement est rotatif : conserver le nouveau après chaque renouvellement ; ne pas réutiliser l’ancien. Le guide indique une validité maximale de 30 jours pour un jeton de renouvellement inutilisé.

| Endpoint OAuth | Nœud du workflow | Utilité |
|---|---|---|
| `POST /oauth2/device_authorize` | Demander nouveau device code | Initier l’autorisation utilisateur. |
| `POST /oauth2/token` (device code) | Code in JavaScript | Échanger un code autorisé contre les jetons. |
| `POST /oauth2/token` (`grant_type=refresh_token`) | Tado Refresh Token | Renouveler l’accès : envoyer `client_id` et `refresh_token`, puis conserver les nouveaux jetons. |

L’exécution actuelle tente un échange après Browserless, plutôt qu’une boucle de polling OAuth complète. En cas d’autorisation en attente ou d’expiration, vérifier que la validation a réussi avant de relancer. Consulter le [guide officiel OAuth](https://support.tado.com/en/articles/8565472-how-do-i-authenticate-to-access-the-rest-api).

#### Méthode alternative : tester l’API soi-même avec curl

Les commandes suivantes illustrent le flux manuel dans un terminal Bash avec `curl`. Exécuter localement, seul, sans partager les réponses OAuth. Le code d’appareil et le jeton d’accès sont à renseigner à partir des réponses obtenues ; jamais dans le dépôt. Ne pas renouveler manuellement le même refresh token que celui d’un n8n actif, car sa rotation l’invaliderait.

```bash
CLIENT_ID='1bb50063-6b0c-4d11-bd99-387f4a91cc46'
curl -sS -X POST 'https://login.tado.com/oauth2/device_authorize' \
  --data-urlencode "client_id=$CLIENT_ID" \
  --data-urlencode 'scope=offline_access'
```

Ouvrir `verification_uri_complete`, se connecter et autoriser. Saisir ensuite le `device_code` de la première réponse (pas le `user_code` affiché à l’utilisateur).

```bash
read -rsp 'Device code : ' DEVICE_CODE; echo
curl -sS -X POST 'https://login.tado.com/oauth2/token' \
  --data-urlencode "client_id=$CLIENT_ID" \
  --data-urlencode "device_code=$DEVICE_CODE" \
  --data-urlencode 'grant_type=urn:ietf:params:oauth:grant-type:device_code'
unset DEVICE_CODE
```

Lorsque l’autorisation est accordée et la réponse réussie, reprendre l’`access_token` de cette réponse en privé. Les requêtes suivantes lisent uniquement des données ; elles n’envoient aucune consigne.

```bash
read -rsp 'Access token : ' ACCESS_TOKEN; echo
API='https://my.tado.com/api/v2'
curl -sS -H "Authorization: Bearer $ACCESS_TOKEN" "$API/me"
# Dans homes, relever l'id du logement souhaité.
read -rp 'HOME_ID : ' HOME_ID
curl -sS -H "Authorization: Bearer $ACCESS_TOKEN" "$API/homes/$HOME_ID/zones"
# Dans la liste, relever l'id de la pièce HEATING.
read -rp 'ZONE_ID : ' ZONE_ID
curl -sS -i -H "Authorization: Bearer $ACCESS_TOKEN" \
  "$API/homes/$HOME_ID/zones/$ZONE_ID/state"
unset ACCESS_TOKEN
```

`-i` affiche notamment les en-têtes HTTP et le quota restant. Si le jeton expire, reprendre le parcours OAuth ou utiliser le renouvellement documenté par Tado. Fermer le terminal et ne pas conserver de captures contenant le jeton.

#### Endpoints REST consommés par le workflow

| Méthode et chemin relatif à `/api/v2` | Nœud | Description |
|---|---|---|
| `GET /me` | Lire compte Tado | Liste notamment les logements accessibles. Diagnostic uniquement. |
| `GET /homes/{HOME_ID}/zones` | Lister zones Tado | Renvoie les zones et leurs identifiants, noms et types. Diagnostic uniquement. |
| `GET /homes/{HOME_ID}/zones/{ZONE_ID}/state` | Lire état zone Tado | Lit l’état de la zone : mesures, consigne, chauffage et éventuel signal fenêtre. À chaque contrôle planifié. |
| `PUT /homes/{HOME_ID}/zones/{ZONE_ID}/overlay` | Appliquer overlay Tado | Écrit une nouvelle consigne en mode `HEATING`, `ON`, seulement quand la décision est `UPDATE`. |

Exemple de corps JSON d’un overlay (illustration de l’écriture effectuée par n8n, pas une requête à lancer pendant le diagnostic) :

```json
{
  "setting": {"type": "HEATING", "power": "ON", "temperature": {"celsius": 20.5}},
  "termination": {"type": "TADO_MODE"}
}
```

Le workflow pilote uniquement une zone compatible `HEATING`. Il ne prend pas en charge automatiquement tous les types d’appareils Tado, et l’API REST n’est pas officiellement prise en charge pour les intégrations tierces : les comportements peuvent évoluer. Tado indique HomeKit pour V3/V3+ et Matter pour Tado X comme alternatives locales ; ce projet n’implémente pas ces API locales.

#### Quotas, fréquence et erreurs HTTP

Limites annoncées par Tado dans sa [documentation française sur l’API REST](https://support.tado.com/fr/articles/12165739-limitation-de-l-utilisation-de-l-api-rest) (consultée le 15/12/2026) :

| Compte | Limite quotidienne REST |
|---|---:|
| Sans Auto-Assist / AI Assist | 100 requêtes |
| Avec Auto-Assist ou AI Assist | 20 000 requêtes |

Le quota s’apprécie au niveau du compte, pas par nœud ni par zone. Pour une zone et une journée normale de 24 heures :

| Fréquence | Lectures d’état | Écritures au maximum | Total REST du contrôle planifié |
|---|---:|---:|---:|
| 30 min (défaut) | 48 | 48 | 48 à 96 |
| 60 min | 24 | 24 | 24 à 48 |

Ces chiffres supposent un appel de lecture par cycle et au plus un appel d’écriture. Ils n’incluent ni les diagnostics (2 appels REST par diagnostic complet), ni les autres intégrations du compte, ni les réessais. Les requêtes OAuth et les appels OpenWeatherMap, Browserless ou Telegram ne figurent pas dans ce calcul des endpoints `/api/v2` ; les services d’authentification ont aussi leurs propres limites. Une journée de changement d’heure peut comporter un nombre différent de déclenchements.

Sans abonnement, le réglage de 30 min peut donc approcher la limite. Pour économiser les appels, employer une fréquence d’une heure si nécessaire (`0 0 * * * *` dans **Schedule Trigger1**), éviter les diagnostics répétés et ne pas dupliquer le workflow pour plusieurs zones sans recalculer la consommation. La fréquence affecte aussi le délai de détection de fenêtre et de confirmation d’humidité. Le code évite déjà les écritures inutiles, mais il n’intègre pas de pause adaptative globale jusqu’au renouvellement du quota.

Examiner le header `ratelimit` renvoyé par Tado. Exemple fictif : `"perday";r=12` signifie qu’il reste 12 appels. `"perday";r=0;t=600` indique un quota épuisé et une réinitialisation attendue après 600 secondes. Dans n8n, regarder `ratelimit` (diagnostic) ou `quality.tado_rate_limit` (lecture fusionnée).

| Code HTTP | Signification et action |
|---|---|
| `200` / autres `2xx` | Appel réussi ; vérifier les données retournées. |
| `400` | Paramètre, corps ou requête invalide ; vérifier le format et les valeurs. |
| `401` | Accès non autorisé (souvent jeton invalide/expiré) ; renouveler l’authentification. |
| `403` | Accès refusé ; vérifier les droits du compte. |
| `404` | Ressource introuvable ; vérifier notamment le logement et la zone via le diagnostic. |
| `429` | Limite de requêtes dépassée ; consulter `ratelimit`, arrêter les appels répétés et attendre le délai de réinitialisation. Si nécessaire, désactiver temporairement le workflow. |

Si la lecture Tado échoue avec `429`, **Fusionner données** signale `TADO_QUOTA_ATTEINT` et **Décision chauffage** ignore l’ajustement, faute de mesures fiables. La branche de diagnostic affiche `QUOTA_TADO_ATTEINT`. Le chauffage continue selon son propre fonctionnement Tado ; n8n ne garantit pas une nouvelle consigne pendant cette indisponibilité.

### Réglages principaux

| Réglage | Valeur | Usage |
|---|---:|---|
| `Min_thérmostat` / `Max_thérmostat` | 6 / 25 | Bornes de consigne |
| `MIN_DELAY_MINUTES` | 25 | Délai entre ajustements, sauf urgence |
| `SENSOR_MAX_AGE_MINUTES` | 90 | Fraîcheur maximale des mesures |
| `WEATHER_MAX_AGE_MINUTES` | 120 | Fraîcheur maximale de la météo observée |
| `FORECAST_ENABLED` | `true` | Activer l'anticipation météo |
| `FORECAST_MAX_AGE_MINUTES` | 180 | Âge maximal du cache depuis sa récupération |
| `FORECAST_HORIZON_HOURS` | 6 | Horizon des décisions proches, réglable de 6 à 12 heures |
| `FORECAST_MAX_REDUCTION_C` / `FORECAST_MAX_BOOST_C` | 0,5 / 0,5 | Corrections maximales par défaut liées aux prévisions |
| `FORECAST_MILD_MIN_C` / `FORECAST_ECO_MIN_C` | 16 / 18 | Seuils de douceur à court terme / sur 24 heures |
| `HUMIDITY_LOW_PERCENT` / `HUMIDITY_HIGH_PERCENT` | 30 / 60 | Seuils d'humidité |
| `HUMIDITY_CRITICAL_LOW_PERCENT` / `HUMIDITY_CRITICAL_HIGH_PERCENT` | 25 / 70 | Seuils critiques |
| `HUMIDITY_CONFIRM_MINUTES` | 30 | Confirmation de l'anomalie |
| `HUMIDITY_REMINDER_HOURS` | 12 | Rappel standard |
| `WINDOW_HOLD_MINUTES` | 15 | Temporisation du signal d'ouverture |
| `WINDOW_REMINDER_MINUTES` | 60 | Rappel fenêtre ouverte |

Les paramètres `FORECAST_*` utilisent ces valeurs par défaut dans le code. Ajouter les champs souhaités dans **Configuration Logement** pour les personnaliser.

La fréquence des alertes dépend du planificateur : une confirmation réglée à 5 minutes ne déclenche pas un contrôle toutes les 5 minutes si le workflow tourne toutes les 30 minutes.

### Limites et validation

Le signal d'ouverture est déduit par Tado ; il ne remplace pas un capteur de contact. L'apport solaire et la température de paroi sont estimés. La présence utilise la configuration si aucune donnée exploitable n'est disponible.

JSON, connexions, syntaxe JavaScript et décisions simulées ont été contrôlés localement. Les services Tado, météo, Browserless et Telegram doivent être vérifiés sur l'installation cible.

## English

n8n workflow that adjusts a Tado heating zone based on indoor temperature, weather, schedules and the season, with Telegram alerts for humidity and open windows.

### File

[Tado.json](Tado.json) contains 32 elements: 30 workflow nodes and 2 explanatory sticky notes. The export is inactive and anonymized: it includes no pinned data, credential identifiers, session tokens or execution state.

### Update 2026-12-15 — Adaptive night setpoints and aligned scheduling

Occupied night targets now depend on the season and the coldest current or upcoming outdoor temperature rather than a fixed threshold. These are **comfort setpoints**, not guaranteed indoor temperatures.

| Reference outdoor temperature | Winter (Dec–Feb) | Spring (Mar–May) | Summer (Jun–Aug) | Autumn (Sep–Nov) |
|---:|---:|---:|---:|---:|
| ≥ 10 °C | 19.5 °C | 18.5 °C | 18 °C | 19 °C |
| 5 °C | 20 °C | 19 °C | 18.5 °C | 19.5 °C |
| 0 °C | 20.5 °C | 19.5 °C | 19 °C | 20 °C |
| ≤ −5 °C | 21 °C | 20 °C | 19.5 °C | 20.5 °C |
| Weather unavailable | 20 °C | 19 °C | 18.5 °C | 19.5 °C |

This table shows the default occupied night floor from 23:00, before morning preheating. Between 22:00 and 23:00, add 0.5 °C to the base. Late-night hours end at 06:00 on weekdays and 08:00 on weekends by default.

- The reference is the colder of the valid outdoor temperature and the minimum of sufficiently complete, fresh near-term forecasts (6 hours by default, configurable up to 12).
- The cold adjustment is `clamp((10 - reference) / 10, 0, 1.5)`, or +0.5 °C when neither source is available. The seasonal base and `COMFORT_OFFSET_C` are combined with this adjustment. A negative offset cannot lower the target below the seasonal base. The result is bounded by the thermostat limits and the 22 °C software cap, then rounded to the nearest supported step.
- During occupied nights, solar, trend and forecast reductions and ECO modes cannot go below the dynamic floor. A target below that floor can bypass the minimum update delay and delta. Morning preheating can exceed the floor.
- Open-window protection, absence rules, applicable manual OFF protection and invalid Tado data remain exceptions. Daytime rules are unchanged.

Example: winter, 6 °C outside and −3 °C forecast within the next six hours. The reference is −3 °C, the seasonal late-night base is 19.5 °C, the boost is 1.3 °C and the rounded setpoint is 21 °C.

**Schedule:** n8n cron expression `0 0,30 * * * *` runs at minute 00 and 30 of each hour according to the n8n scheduling timezone instead of counting from the activation time. Comfort calculations separately use `TIMEZONE` (Europe/Paris by default).

**Troubleshooting:** inspect `debug_thermique` for `nuit_dynamique`, `base_nocturne_c`, `temperature_reference_nocturne_c`, `minimum_prevu_nocturne_c`, `correction_froid_nocturne_c`, `secours_meteo_nocturne`, `plancher_nocturne_c`, `plancher_nocturne_applique` and `exception_fenetre_nocturne`. The output fields `cible` and `action` contain the final requested target and whether an update is needed.

**Migration and privacy:** the public workflow retains manual diagnostics, sticky notes and metric weather settings. No real account, password, home/zone/chat IDs, Browserless token, credential reference, personal sensor reading or runtime state is included. Configure the city and coordinates locally; the 180° azimuth is a generic example, not a real home's orientation. Never publish configured credentials; rotate previously exposed secrets and use secure secret storage.

**Tests:** run `node test-decision.cjs` (Node.js, no dependencies). The 22 offline decision scenarios cover all seasons, cold forecasts, missing/stale/disabled forecasts, occupancy, windows, manual OFF, update cooldown and invalid Tado data. Code node syntax, connections and inactive export status are also checked. No live service requests are made.

### What each node does

| Node(s) | Purpose |
|---|---|
| Schedule Trigger1 | Starts the control process at HH:00 and HH:30. |
| Diagnostic Tado (manuel), Activer diagnostic | Starts diagnostics without controlling heating. |
| Configuration Tado, Configuration Logement | Account and target zone settings; location, schedules, comfort and alert settings. |
| Tado Refresh Token, Vérification Token | Refreshes/checks the token and branches to reauthorization if necessary. |
| Demander nouveau device code, HTTP Request, Code in JavaScript | Requests a device code, uses Browserless, then acquires a session token and returns to token verification. |
| Session Tado, Mode diagnostic ? | Shares the session and routes to diagnostics or heating. |
| Lire compte Tado, Lister zones Tado, Résultat diagnostic Tado | Checks homes and HEATING zones; reports configuration problems. |
| Lire état zone Tado, Lire météo | Reads room state and five-day metric forecasts. |
| Fusionner données | Normalizes inputs, checks freshness and reuses a valid forecast cache. |
| Décision chauffage | Calculates comfort target, protections, humidity status, actions and messages. |
| Action = UPDATE ?, Appliquer overlay Tado | Determines if a change is needed; applies the new ON setpoint via the API. |
| Mémoriser update, Aucune modification nécessaire, Journal décision | Records a successful update or no change and exposes the decision. |
| Humiditer, Send a text message, Mémoriser alerte humidité | Filters, sends and records humidity notifications. |
| Fenêtre ouverte à signaler ?, Telegram fenêtre ouverte, Mémoriser alerte fenêtre | Filters, sends and records open-window alerts and reminders. |
| Mode d’emploi, Comprendre les alertes | Explanatory n8n sticky notes; not executable. |

### Existing features retained

- Manual Tado account and zone diagnostics, checking `HOME_ID`, `ZONE_ID` and the `HEATING` zone type.
- Explicit HTTP errors and notification-blocking reasons: `tado_error_code`, `tado_error_message` and `humidity_alert_blocked_reason`.
- A shared authenticated session for API requests, including after device-code reauthorization.
- Enhanced heating decisions: occupancy when available, trends based on distinct measurements, schedule anticipation, estimated solar gain and thermal inertia.
- Five-day weather forecasts: limited anticipation of warming and cooling, with priority given to measured indoor comfort.
- Freshness checks for Tado measurements and weather data, with a temporary forecast cache.
- Setpoints from 6 to 25 °C: 1 °C increments between 6 and 14 °C, then 0.5 °C increments from 15 °C. The code requests a setpoint in ON mode and respects manual OFF according to `RESPECT_MANUAL_OFF`.
- Humidity: normal and critical thresholds, hysteresis, confirmation over multiple measurements, estimated dew point and comparison with outdoor air.
- Open windows: native Tado signal, switch to the eco setpoint, a hold period and a Telegram alert with a configurable reminder.
- Alert cooldowns are recorded only after Telegram confirms delivery.

### Configuration

1. Import `Tado.json` and leave the workflow inactive during configuration.
2. In **Configuration Tado**, replace `YOUR_TADO_EMAIL`, `YOUR_TADO_PASSWORD`, `YOUR_CLIENT_ID` and `YOUR_ID_TELEGRAM`. See [Tado identifiers](#tado-identifiers) for the public client ID and how to obtain `HOME_ID` and `ZONE_ID`.
3. In **Configuration Logement**, enter `Lat` and `Lon` (neutral default values: `0`), window orientation, time zone and comfort settings.
4. In **Lire météo**, replace `YOUR_CITY,COUNTRY_CODE`, select your OpenWeatherMap credentials and keep **5 Day Forecast** with the **Metric** format (°C).
5. Select your bot credentials in both Telegram nodes.
6. In **HTTP Request**, configure Browserless and replace `YOUR_BROWSERLESS_TOKEN`. This node handles Tado authentication through the device code flow.
7. Run **Diagnostic Tado (manuel)** and open **Résultat diagnostic Tado**. If `HOME_ID` is unknown, first find the correct `id` in `logements_accessibles`, configure it and run the diagnostic again. Then select the `id` of the intended `HEATING` room in `zones_disponibles` and enter it as `ZONE_ID`. Do not use the room's position in the list.
8. Run the diagnostic again until it returns `ZONE_CONFIGUREE_TROUVEE`. This confirms that the room exists and has the correct type, not yet that its measurements are available. The diagnostic branch applies no heating setpoint and sends no Telegram message. Keep the `DIAGNOSTIC_TADO` expression: the manual trigger enables diagnostics, while the scheduler uses the heating branch.
9. Publish/activate the workflow once the settings are verified. The scheduler runs on the hour and half-hour and can apply a real setpoint. Inspect its first execution: `tado_api_ok` and `quality.humidity_valid` should be `true`, with actual measurements present. When migrating, deactivate the old workflow so only one controller manages the zone.

Static data stores tokens and history in your instance after successful executions of the published workflow. Manual tests do not persist this memory: they cannot by themselves confirm sustained humidity across executions. After a fresh import, the device code flow initializes authentication; a manual execution does not guarantee that newly obtained tokens will be retained for the next scheduled execution.

With fresh forecasts and sufficient time-slot coverage, `debug_previsions.utilisables` should be `true`; `quality.weather_is_forecast_estimate` indicates whether outdoor temperature is estimated.

### Tado identifiers

| Configuration Tado field | Value / how to get it |
|---|---|
| `CLIENT_ID` | `1bb50063-6b0c-4d11-bd99-387f4a91cc46` — the **public** OAuth client identifier published in [Tado's authentication guide](https://support.tado.com/en/articles/8565472-how-do-i-authenticate-to-access-the-rest-api). It is not a personal account ID or a password. No `client_secret` is needed for this flow. |
| `HOME_ID` | Choose the actual home’s `id` from `homes` in `GET /me`. |
| `ZONE_ID` | Choose the actual `HEATING` room’s `id` from `GET /homes/{HOME_ID}/zones`. |

#### Recommended: n8n diagnostics

1. Import the inactive workflow. Set the Tado email, password and public client ID in **Configuration Tado**. Leave unknown home and zone IDs as placeholders initially; configure Browserless in **HTTP Request**.
2. Run **Diagnostic Tado (manuel)** and inspect **Résultat diagnostic Tado**, Output → JSON. Select the home from `logements_accessibles` by name and copy its `id` into `HOME_ID`. The zone request may fail on the first attempt because the home is still a placeholder; the account response can still identify it.
3. Run the diagnostic again. Choose the intended room in `zones_disponibles`, check `type: HEATING`, then copy its `id` into `ZONE_ID`. Neither the room’s array position nor its thermostat serial number is a zone ID.
4. Repeat until `statut` is `ZONE_CONFIGUREE_TROUVEE` and `zone_selectionnee` confirms your choice. Diagnostics are read-only with respect to heating and do not send alerts. They do not prove that the room measurements are available. Manual tests may not persist the authentication state.

The [French API section](#api-rest-tado) includes runnable curl examples using generic values and secrets supplied privately at runtime. Never publish actual home or zone IDs, OAuth tokens, account credentials or configured workflow exports.

### Tado REST API

Base URL: [https://my.tado.com/api/v2](https://my.tado.com/api/v2), the endpoint prefix rather than an interactive API documentation page. OAuth uses `login.tado.com`; authenticated REST requests use `my.tado.com` with `Authorization: Bearer <ACCESS_TOKEN>`.

#### OAuth device authorization

Tado has moved from the password grant to Device Code Flow. Follow the [official guide](https://support.tado.com/en/articles/8565472-how-do-i-authenticate-to-access-the-rest-api):

- `POST https://login.tado.com/oauth2/device_authorize` with `client_id` and `scope=offline_access` obtains device/user codes, browser verification URL and timing information.
- Open `verification_uri_complete`, sign in to Tado and approve the request. This workflow attempts browser authorization via Browserless. If it fails, manual approval or changes to the browser automation may be needed.
- Exchange the `device_code` using `POST https://login.tado.com/oauth2/token` with `client_id` and `grant_type=urn:ietf:params:oauth:grant-type:device_code`. Respect `interval`/`expires_in` if approval is pending. The current workflow attempts this exchange after Browserless; it does not implement a full OAuth polling loop.
- Use the short-lived access token for multiple REST calls within a run (Tado documents 10 minutes). Renew through the same token endpoint with `client_id`, `grant_type=refresh_token` and `refresh_token`. The returned refresh token replaces the old one immediately; unused refresh tokens are valid for up to 30 days according to the guide. Never reuse a refresh token already rotated by an active n8n workflow.

#### Endpoint reference

| Method and path relative to `/api/v2` | Node | Purpose |
|---|---|---|
| `GET /me` | Lire compte Tado | Read available homes (diagnostics only). |
| `GET /homes/{HOME_ID}/zones` | Lister zones Tado | List available zones, their IDs, names and types (diagnostics only). |
| `GET /homes/{HOME_ID}/zones/{ZONE_ID}/state` | Lire état zone Tado | Read zone measurements, target and heating/window state on each scheduled run. |
| `PUT /homes/{HOME_ID}/zones/{ZONE_ID}/overlay` | Appliquer overlay Tado | Write a `HEATING` / `ON` setpoint when the decision is `UPDATE`, with `TADO_MODE` termination. |

The project targets compatible `HEATING` zones, not all Tado devices. The cloud REST API is not officially supported for third-party integrations; local alternatives mentioned by Tado are HomeKit for V3/V3+ and Matter for Tado X, neither implemented here.

#### Rate limits and troubleshooting

As documented by [Tado’s REST API usage policy](https://help.tado.com/en/articles/12165739-limitation-for-rest-api-usage), checked December 15, 2026: 100 REST requests per day without an Auto-Assist or AI Assist subscription, and 20,000 per day with either subscription.

| Schedule, single zone | Reads / normal 24-hour day | Maximum writes | Planned REST call range |
|---|---:|---:|---:|
| Every 30 minutes (default) | 48 | 48 | 48–96 |
| Every 60 minutes | 24 | 24 | 24–48 |

These estimates exclude diagnostics (2 REST calls each), other integrations on the account and retries. The OAuth, weather, Browserless and Telegram endpoints are outside this calculation of `/api/v2` calls; authentication also has its own limits. DST days may have a different run count. Without a subscription, consider changing **Schedule Trigger1** to `0 0 * * * *` to leave more quota, while noting that alert and response timing will become slower. Avoid repeated diagnostic runs and duplicate controllers. This workflow avoids unnecessary writes but does not implement a global adaptive quota pause.

Check `ratelimit` in the diagnostic output or `quality.tado_rate_limit` in merged zone data: `r` is the remaining request count; `t` indicates seconds until replenishment when supplied. For HTTP `401`, renew authentication; `403`, check access permissions; `404`, verify home/zone IDs; `400`, check request parameters; `429`, stop repeated calls and wait for renewal (temporarily deactivate the workflow if needed). A failed zone read caused by `429` produces `TADO_QUOTA_ATTEINT` and prevents new setpoints based on invalid data; diagnostics use `QUOTA_TADO_ATTEINT`.

### Main settings

| Setting | Value | Purpose |
|---|---:|---|
| `Min_thérmostat` / `Max_thérmostat` | 6 / 25 | Setpoint limits |
| `MIN_DELAY_MINUTES` | 25 | Delay between adjustments, except in emergencies |
| `SENSOR_MAX_AGE_MINUTES` | 90 | Maximum age of sensor measurements |
| `WEATHER_MAX_AGE_MINUTES` | 120 | Maximum age of observed weather data |
| `FORECAST_ENABLED` | `true` | Enable forecast-based anticipation |
| `FORECAST_MAX_AGE_MINUTES` | 180 | Maximum cache age since retrieval |
| `FORECAST_HORIZON_HOURS` | 6 | Near-term decision horizon, configurable from 6 to 12 hours |
| `FORECAST_MAX_REDUCTION_C` / `FORECAST_MAX_BOOST_C` | 0.5 / 0.5 | Default maximum forecast corrections |
| `FORECAST_MILD_MIN_C` / `FORECAST_ECO_MIN_C` | 16 / 18 | Mild-weather thresholds for near-term / 24-hour decisions |
| `HUMIDITY_LOW_PERCENT` / `HUMIDITY_HIGH_PERCENT` | 30 / 60 | Humidity thresholds |
| `HUMIDITY_CRITICAL_LOW_PERCENT` / `HUMIDITY_CRITICAL_HIGH_PERCENT` | 25 / 70 | Critical thresholds |
| `HUMIDITY_CONFIRM_MINUTES` | 30 | Anomaly confirmation period |
| `HUMIDITY_REMINDER_HOURS` | 12 | Standard reminder interval |
| `WINDOW_HOLD_MINUTES` | 15 | Hold period for the open-window signal |
| `WINDOW_REMINDER_MINUTES` | 60 | Open-window reminder interval |

The code uses these default values for `FORECAST_*` settings. Add the desired fields in **Configuration Logement** to override them.

Alert frequency depends on the scheduler: a confirmation period set to 5 minutes does not trigger a check every 5 minutes when the workflow runs every 30 minutes.

### Limitations and validation

Tado infers whether a window is open; its signal does not replace a contact sensor. Solar gain and wall temperature are estimates. Occupancy falls back to the configuration when no usable data is available.

JSON, connections, JavaScript syntax and simulated decisions have been checked locally. Tado, weather, Browserless and Telegram services must be verified on the target installation.

---

## MAJ du 02/10/2026 : Anticipation du chauffage avec les prévisions météo sur cinq jours

### Français

Cette entrée historique décrit les évolutions du workflow **Chauffage** fourni le 02/10/2026. Le workflow complet est intégré à `Tado.json`, avec **Lire météo**, **Fusionner données** et **Décision chauffage** compatibles entre eux. L'export reste anonymisé et désactivé à l'import.

- **Prévisions météo sur cinq jours** : **Lire météo** passe à l'opération OpenWeatherMap `5DayForecast`. Le nouveau code de **Décision chauffage** prévoit d'analyser jusqu'à 120 heures, réparties en cinq périodes glissantes de 24 heures, avec une importance décroissante pour les jours les plus éloignés.
- **Anticipation à court terme** : les six prochaines heures pilotent les ajustements, avec un horizon configurable de 6 à 12 heures. Les jours suivants peuvent renforcer un signal proche, mais ne déclenchent pas seuls une modification.
- **Redoux annoncé** : réduction limitée de la consigne (`FORECAST_REDUCED`, jusqu'à 0,5 °C par défaut) si la pièce est suffisamment chaude et ne se refroidit pas trop vite. Un besoin de confort ou un préchauffage horaire empêche cette réduction.
- **Refroidissement annoncé** : hausse limitée (`FORECAST_COLD`) uniquement si la température intérieure ou sa tendance indique un besoin, en présence et hors des phases de nuit. Le cumul des corrections pour le froid actuel et prévu est plafonné à +0,5 °C.
- **Temps doux durable** : passage possible à la consigne éco (`FORECAST_MILD_ECO`) si les prévisions couvrent les prochaines 24 heures, avec un minimum de 18 °C par défaut, et si la pièce est déjà chaude avec une tendance mesurée stable ou montante. Le chauffage reste en mode ON à la consigne minimale configurée ; aucune commande OFF n'est ajoutée. Sinon, les règles habituelles restent applicables et peuvent conserver la consigne.
- **Contrôle des données** : fraîcheur maximale des prévisions de 180 minutes par défaut, filtrage des dates et températures invalides, suppression des doublons et vérification de la continuité des créneaux. Les prévisions absentes, périmées ou insuffisantes ne servent pas à anticiper le chauffage. Les réductions solaire, tendance et prévisions ne sont pas additionnées : seule la plus forte est retenue.
- **Diagnostic enrichi** : ajout de `debug_previsions` avec les températures moyennes/minimales, le résumé des cinq jours, les corrections et le motif de décision. Le message d'humidité peut aussi préciser quand la météo extérieure est estimée à partir des prévisions.

**Complément du 03/10/2026 — Fusion des prévisions intégrée :** **Fusionner données** traite désormais la liste de prévisions OpenWeatherMap et transmet `previsions_meteo` ainsi que `quality.forecast_fetched_at` à **Décision chauffage**. Il accepte aussi les réponses encapsulées dans `body` et les créneaux répartis sur plusieurs items n8n. Les dates sont normalisées en millisecondes, les créneaux triés et les doublons supprimés.

Le cache des prévisions peut être réutilisé pendant une panne météo tant qu'il reste frais, sans prolonger artificiellement sa date de récupération. En l'absence d'observation météo récente, le créneau le plus proche à moins de trois heures fournit une estimation extérieure, signalée par `quality.weather_is_forecast_estimate`. Si aucune donnée exploitable n'est disponible, l'anticipation météo est désactivée et le contrôle intérieur reste utilisable.

**Validation :** 18 simulations locales de la chaîne **Fusionner données → Décision chauffage** ont réussi : formats de réponse, dates UTC, redoux, refroidissement, maintien, mode éco, priorité au confort, météo indisponible, cache frais/périmé, créneaux incomplets, valeurs invalides, arrêt manuel, fenêtre ouverte et capteur périmé. Le JSON, les connexions et la syntaxe des nœuds JavaScript ont également été vérifiés. Ces contrôles n'ont effectué aucun appel aux services ni modifié une consigne réelle.

### English — Update 2026-10-02: Heating anticipation using five-day weather forecasts

This entry describes the changes in the **Chauffage** workflow supplied on 2026-10-02. The complete workflow is integrated into `Tado.json`, with compatible **Lire météo**, **Fusionner données** and **Décision chauffage** nodes. The export remains anonymized and inactive on import.

- **Five-day forecasts**: **Lire météo** switches to OpenWeatherMap's `5DayForecast` operation. The new **Décision chauffage** code is designed to analyse up to 120 hours in five rolling 24-hour periods, with decreasing weight for more distant days.
- **Short-term anticipation**: the next six hours drive adjustments, with a configurable horizon of 6 to 12 hours. Later days can strengthen a near-term signal but cannot trigger a change on their own.
- **Expected warming**: a limited setpoint reduction (`FORECAST_REDUCED`, up to 0.5 °C by default) is possible when the room is warm enough and is not cooling too quickly. A comfort deficit or scheduled preheating prevents this reduction.
- **Expected cooling**: a limited increase (`FORECAST_COLD`) is allowed only when indoor temperature or its trend indicates a need, with occupancy and outside night phases. The combined correction for current and forecast cold weather is capped at +0.5 °C.
- **Sustained mild weather**: the eco setpoint (`FORECAST_MILD_ECO`) can be selected when forecasts cover the next 24 hours with a minimum of 18 °C by default, and the room is already warm with a measured stable or rising trend. Heating stays in ON mode at the configured minimum setpoint; no OFF command is added. Otherwise, the usual rules apply and may keep the existing setpoint.
- **Data checks**: forecasts must be no older than 180 minutes by default. Invalid timestamps and temperatures are filtered, duplicates removed and time-slot coverage checked. Missing, stale or insufficient forecasts do not drive heating anticipation. Solar, trend and forecast reductions are not added together: only the largest is used.
- **Additional diagnostics**: `debug_previsions` reports mean/minimum temperatures, a five-day summary, corrections and the decision reason. Humidity messages can also indicate when outdoor weather is estimated from forecasts.

**Follow-up on 2026-10-03 — Forecast merging integrated:** **Fusionner données** now processes the OpenWeatherMap forecast list and passes `previsions_meteo` and `quality.forecast_fetched_at` to **Décision chauffage**. It also accepts responses wrapped in `body` and time slots returned as separate n8n items. Timestamps are normalized to milliseconds, time slots sorted and duplicates removed.

The forecast cache can be reused during a weather outage while it remains fresh, without artificially extending its retrieval time. When no recent weather observation is available, the nearest slot within three hours provides an outdoor estimate, flagged by `quality.weather_is_forecast_estimate`. If no usable data is available, forecast-based anticipation is disabled while indoor control remains available.

**Validation:** 18 local simulations of **Fusionner données → Décision chauffage** passed, covering response formats, UTC dates, warming, cooling, unchanged setpoints, eco mode, comfort priority, unavailable weather, fresh/expired caches, incomplete time slots, invalid values, manual OFF, open windows and stale sensors. JSON, connections and JavaScript node syntax were also checked. These checks made no service calls and did not change a real heating setpoint.

---

## MAJ du 07/10/2026 : Diagnostic des zones Tado et suivi des alertes d'humidité

### Français

Cette mise à jour intègre les corrections vérifiées les 05 et 07 octobre. Une zone devenue introuvable renvoyait une erreur HTTP `404` : la température et l'humidité intérieures restaient absentes, ce qui empêchait les alertes. Renouveler le token ne pouvait pas corriger le couple `HOME_ID` / `ZONE_ID`. Le diagnostic permet désormais de retrouver les identifiants accessibles et de choisir explicitement la pièce à piloter.

**Diagnostic manuel.** Les nœuds **Diagnostic Tado (manuel)**, **Activer diagnostic** et **Mode diagnostic ?** séparent la vérification initiale des contrôles planifiés. **Lire compte Tado** appelle `GET /api/v2/me`, puis **Lister zones Tado** appelle `GET /api/v2/homes/{HOME_ID}/zones`. **Résultat diagnostic Tado** présente les logements accessibles, les zones avec leur nom et leur type, les codes HTTP, le quota restant lorsqu'il est fourni et les instructions de correction. Il signale aussi un type de zone incompatible avec `HEATING`. Ces deux appels de diagnostic ne sont pas ajoutés à chaque contrôle planifié et aucune autre pièce n'est sélectionnée automatiquement.

**Authentification.** Le nouveau nœud **Session Tado** fournit le token aux lectures du compte, des zones et de l'état ainsi qu'à l'application de la consigne. Après une réautorisation réussie, **Code in JavaScript** rejoint **Vérification Token** puis **Session Tado**, sans rafraîchir immédiatement le token qui vient d'être obtenu. Toutes ces requêtes utilisent ainsi la session validée pour cette exécution.

**Erreurs explicites.** Les requêtes d'état et d'overlay conservent le corps, les en-têtes et le code HTTP, même en cas d'erreur HTTP. Les exceptions réseau continuent d'être transmises comme erreurs. **Fusionner données** renseigne `tado_http_status`, `tado_error_code`, `tado_error_message` et `tado_error_detail` ; **Décision chauffage** et le journal rendent la cause visible. Un échec de lecture laisse les mesures inconnues et n'envoie aucune nouvelle consigne.

| Situation lors de la lecture d'état | Diagnostic |
|---|---|
| HTTP `404` | `TADO_ZONE_INTROUVABLE` : vérifier le logement et la zone |
| HTTP `401` | `TADO_AUTHENTIFICATION_REFUSEE` |
| HTTP `403` | `TADO_ACCES_REFUSE` |
| HTTP `429` | `TADO_QUOTA_ATTEINT` : consulter `quality.tado_rate_limit` |
| Autre erreur HTTP ou réseau | `TADO_REQUETE_EN_ECHEC` |
| Appareil hors ligne | `TADO_APPAREIL_HORS_LIGNE` |
| Réponse sans données de capteur | `TADO_MESURES_ABSENTES` |

**Pourquoi une alerte n'est pas encore envoyée.** Le nouveau champ `humidity_alert_blocked_reason` précise si la mesure manque, si l'humidité est dans les seuils, si la confirmation est en attente (`CONFIRMATION_EN_ATTENTE`) ou si le délai entre alertes s'applique (`DELAI_ENTRE_ALERTES`). Le texte `alertMessage` peut être préparé alors que `sendHumAlert` vaut encore `false` : seul ce booléen autorise le passage vers Telegram.

Les seuils existants sont conservés : ≤30 % ou ≥60 %, avec au moins deux mesures distinctes couvrant 30 minutes pour un avertissement. Les seuils critiques sont ≤25 % ou ≥70 %, avec deux mesures couvrant 5 minutes. Les valeurs extrêmes ≤15 % ou ≥85 % peuvent contourner cette confirmation, mais respectent toujours le délai entre alertes. Un changement de catégorie ou de sévérité recommence la confirmation ; l'hystérésis évite les oscillations près des seuils. Les rappels restent à 12 heures pour un avertissement et 6 heures pour une alerte critique persistante, avec les règles existantes de nouvel épisode et d'aggravation. Un contrôle toutes les 30 minutes ne produit pas d'alerte intermédiaire au bout de 5 minutes.

La confirmation utilise les horodatages des mesures du capteur : répéter la même mesure n'augmente pas le compteur. Le workflow doit être publié et exécuté automatiquement pour conserver son historique. L'horodatage d'une alerte reste mémorisé uniquement après confirmation de son envoi par Telegram.

**Export public.** Les identifiants de compte, mot de passe, logement, zone, chat Telegram et token Browserless sont remplacés par des champs `YOUR_*`. Les coordonnées sont neutres, la ville météo est à renseigner, les références de credentials sont retirées et aucun token, état d'exécution ou donnée épinglée n'est publié. Les prévisions sur cinq jours, les règles de confort et les alertes de fenêtre ouverte restent en place.

**Validation.** Les 32 vérifications et simulations locales ont réussi : structure, syntaxe, diagnostics de zone, erreurs HTTP, mesures absentes ou périmées, confirmation d'humidité et rappels. Elles ne constituent pas un test réel de l'envoi Telegram ou d'une commande de chauffage. Le diagnostic de zone et la reprise des mesures ont été confirmés sur l'installation cible ; l'absence d'alerte sur la première mesure anormale correspondait à l'attente de confirmation.

### English — Update 2026-10-07: Tado zone diagnostics and humidity alert status

This update integrates the fixes checked on October 5 and 7. An unavailable zone returned HTTP `404`, leaving indoor temperature and humidity unavailable and preventing alerts. Refreshing a token could not repair an invalid `HOME_ID` / `ZONE_ID` pair. The diagnostic now lists accessible identifiers so the intended room can be selected explicitly.

**Manual diagnostics.** **Diagnostic Tado (manuel)**, **Activer diagnostic** and **Mode diagnostic ?** separate initial verification from scheduled control. **Lire compte Tado** calls `GET /api/v2/me`, then **Lister zones Tado** calls `GET /api/v2/homes/{HOME_ID}/zones`. **Résultat diagnostic Tado** reports accessible homes, zone names and types, HTTP status codes, remaining quota when available and corrective instructions. It also flags zone types incompatible with `HEATING`. These two diagnostic calls are not added to each scheduled check, and the workflow never automatically switches to another room.

**Authentication.** The new **Session Tado** node supplies the token for account, zone and state reads and for applying a setpoint. After successful reauthorization, **Code in JavaScript** connects to **Vérification Token** and then **Session Tado**, without immediately refreshing the newly issued token. All these requests use the session validated for the current execution.

**Explicit errors.** State and overlay requests retain their response body, headers and HTTP status even on HTTP errors. Network exceptions are still forwarded as errors. **Fusionner données** exposes `tado_http_status`, `tado_error_code`, `tado_error_message` and `tado_error_detail`; **Décision chauffage** and the log make the cause visible. Failed state reads leave measurements unknown and do not send a new heating setpoint.

| State-read condition | Diagnostic |
|---|---|
| HTTP `404` | `TADO_ZONE_INTROUVABLE`: check home and zone identifiers |
| HTTP `401` | `TADO_AUTHENTIFICATION_REFUSEE` |
| HTTP `403` | `TADO_ACCES_REFUSE` |
| HTTP `429` | `TADO_QUOTA_ATTEINT`: inspect `quality.tado_rate_limit` |
| Other HTTP or network errors | `TADO_REQUETE_EN_ECHEC` |
| Offline device | `TADO_APPAREIL_HORS_LIGNE` |
| Response without sensor data | `TADO_MESURES_ABSENTES` |

**Why an alert has not been sent yet.** `humidity_alert_blocked_reason` identifies missing measurements, humidity within thresholds, pending confirmation (`CONFIRMATION_EN_ATTENTE`) or an active cooldown (`DELAI_ENTRE_ALERTES`). `alertMessage` may already contain prepared text while `sendHumAlert` is still `false`; only this boolean allows the Telegram branch to run.

Existing thresholds are retained: ≤30% or ≥60%, with at least two distinct measurements spanning 30 minutes for a warning. Critical thresholds are ≤25% or ≥70%, with two measurements spanning 5 minutes. Extreme values ≤15% or ≥85% can bypass confirmation, but still respect alert cooldowns. Changing category or severity restarts confirmation; hysteresis avoids oscillation near thresholds. Reminders remain 12 hours for warnings and 6 hours for persistent critical alerts, with the existing new-episode and escalation rules. A 30-minute polling schedule cannot deliver an intermediate check after just 5 minutes.

Confirmation uses sensor measurement timestamps: reading the same sample repeatedly does not increment the counter. Publish the workflow and let it run automatically to retain its history. Alert timestamps are still recorded only after Telegram confirms delivery.

**Public export.** Account, password, home, zone, Telegram chat and Browserless token values are replaced with `YOUR_*` placeholders. Coordinates are neutral, the weather city must be configured, credential references are removed and no token, execution state or pinned data is published. Five-day forecasts, comfort rules and open-window alerts remain available.

**Validation.** All 32 local checks and simulations passed, covering structure, syntax, zone diagnostics, HTTP errors, missing or stale measurements, humidity confirmation and reminders. They are not live tests of Telegram delivery or heating commands. Zone diagnostics and restored sensor readings were confirmed on the target installation; no alert on the first abnormal sample was the expected confirmation delay.

## MAJ du 15/12/2026 / Update 2026-12-15

- [Nuit adaptative et planification précise](#nouveautés-du-15122026--nuit-adaptative-et-planification-précise) — consigne de nuit dynamique, cron aligné, export public anonymisé, 22 scénarios hors ligne.
- [Adaptive night setpoints and aligned scheduling](#update-2026-12-15--adaptive-night-setpoints-and-aligned-scheduling) — dynamic night target, aligned cron, anonymized export, 22 offline scenarios.

### Références / References

- [Tado — Adresse de base API REST / REST API base URL](https://my.tado.com/api/v2)
- [Tado — Limitation de l’utilisation de l’API REST](https://support.tado.com/fr/articles/12165739-limitation-de-l-utilisation-de-l-api-rest)
- [Tado — REST API usage limits (English)](https://help.tado.com/en/articles/12165739-limitation-for-rest-api-usage)

- [Tado — REST API](https://help.tado.com/en/collections/15124268-rest-api)
- [Tado — Device code authentication and refresh tokens](https://help.tado.com/en/articles/8565472-how-do-i-authenticate-to-access-the-rest-api)
- [n8n — getWorkflowStaticData](https://docs.n8n.io/build/code-in-n8n/cookbook/built-in-methods-and-variables-examples/getworkflowstaticdata)

