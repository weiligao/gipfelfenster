# Glossary

One name per thing, on the pages, in the docs and in the code. Look here before you write a text or name something. It holds only terms that are easily confused; for any other, the dictionaries in `src/lib/i18n/` count.

- **A new name** goes in here when somebody could choose another word for the same thing. A term that changes here changes in the dictionaries too.
- **"In the code"** is given where it differs from the English name. Those names stay until the code around them is rewritten anyway; new code uses the English name.
- **"Not"** lists words for the same thing that the texts don't use. `npm run lint:wording` catches those marked with *.

## Tours

| Term | What it means | German | French | Italian | In the code | Not |
|---|---|---|---|---|---|---|
| Tour | One suggestion, whatever its type | Tour | Course | Gita | | Trip |
| Tour type | Hike, ski tour and so on, as a group of tours | Tourenart | Type de course | Tipo di gita | `activity` | Tourentyp* |
| Activity | The same, as what somebody wants to do: the filter | Aktivität | Activité | Attività | `activity` | |
| Target | The summit, hut or place a tour leads to | Ziel | But | Meta | | Destination |
| Grade | How hard a tour is, on the scale of its type | Schwierigkeit | Difficulté | Difficoltà | | Difficulty |
| Variant | Another way to the same target | Variante | Variante | Variante | | Alternative |
| Stage | One day of a longer tour | Etappe | Étape | Tappa | | |
| Waypoint | A named place on the way | Wegpunkt | Point de passage | Punto di passaggio | | |
| Ascent, descent | Meters up and down | Aufstieg, Abstieg | Montée, descente | Salita, discesa | | |
| Approach | The way to the start of a climb | Zustieg | Approche | Avvicinamento | | |
| Tour report | What somebody wrote after a tour | Tourenbericht | Compte rendu | Resoconto | `outing` | Trip report |
| Tour description | A source's text on a tour | Tourenbeschreibung | Description de course | Descrizione della gita | | |
| Obstacle-free | Fit for a wheelchair | Hindernisfrei | Sans obstacles | Senza barriere | `barrierFree` | |

## Getting there

| Term | What it means | German | French | Italian | In the code | Not |
|---|---|---|---|---|---|---|
| Start | The stop somebody travels from | Start | Départ | Partenza | `station` | |
| Stop | Any train, bus, boat or cable car stop | Haltestelle | Arrêt | Fermata | | Station |
| Travel time | From stop to stop, without the walk | Reisezeit | Temps de trajet | Tempo di viaggio | | Fahrzeit* |
| Journey there, journey back | One connection in the timetable | Hinfahrt, Rückfahrt | Aller, retour | Andata, ritorno | `journey` | |

## The day

| Term | What it means | German | French | Italian | In the code | Not |
|---|---|---|---|---|---|---|
| Conditions | Snow, avalanche danger, wet ground and the like | Verhältnisse | Conditions | Condizioni | | |
| Good, fair, poor | How weather and conditions fit a type. Never "safe" | Gut, mittel, schlecht | Bon, moyen, mauvais | Buono, medio, cattivo | `rating` | Safe |
| Avalanche danger | The level of the SLF's bulletin | Lawinengefahr | Danger d'avalanches | Pericolo di valanghe | | Avalanche risk*, Lawinenrisiko* |
| Closure | A trail closed by the authorities | Sperrung | Fermeture | Chiusura | | |
| Military firing | Firing on a range near the tour | Militärisches Schiessen | Tirs militaires | Tiri militari | `firing` | |
| Wildlife rest zone | Where animals must not be disturbed | Wildruhezone | Zone de tranquillité | Zona di tranquillità | `wildlife` | |

## Account

| Term | What it means | German | French | Italian | In the code | Not |
|---|---|---|---|---|---|---|
| Account | What stores favorites, without a name or an email address | Konto | Compte | Account | `user` | Profile |
| Passkey | The way to sign in, with the device's lock | Passkey | Clé d'accès | Passkey | | |
| Sign in, sign out | | Anmelden, abmelden | Se connecter, se déconnecter | Accedi, esci | | Log in* |
| Favorite | A tour somebody marked | Favorit | Favori | Preferito | | Bookmark |
| Remove | It is no longer listed or linked here | Entfernen | Supprimer, for a filter Retirer | Rimuovi | | |
| Delete | It is gone | Löschen | Supprimer | Elimina | | |
| Hide | Leave a tour out of the list | Ausblenden | Masquer | Nascondi | | Remove |
