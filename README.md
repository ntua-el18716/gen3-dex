# Gen 3 Companion

An offline-first mobile companion app for the Generation 3 Pokémon games (**Ruby, Sapphire, Emerald, FireRed, and LeafGreen**) built with Expo, React Native, Expo Router, NativeWind, and SQLite + Drizzle. Every stat, learnset, trainer team, item location, and Battle Frontier rule is imported straight from the [pret](https://github.com/pret) decompilations.

## What the app does

Everything runs 100% offline. The active game (**R, S, E, FR, LG**) persists across launches and drives both the data and the app's accent colour.

- **Pokédex**: all 386 Pokémon with per-game Pokédex text, stats and Lv 50/100 ranges, full Type Defenses modal, moves per learn method (with inline breeding & TM/Tutor obtain hints), evolution families with tappable evolution-item links, wild locations + gifts/statics, Game & Living Dex caught/shiny tracking, and Gen 3 integer formulas for capture odds, gender ratio/256, and hatch steps. Sprites are generated straight from the games' own graphics and palettes (including FireRed/LeafGreen's redrawn sprites).
- **League**: Gym Leaders, Elite Four, Champions, Rivals (starter-aware), Evil Team Leaders & Admins (Maxie, Archie, Tabitha, Courtney, Matt, Shelly, Giovanni), and Emerald's post-game Steven battle — complete with held items, trainer bag items, and rematch teams.
- **Battle Frontier**: interactive Frontier map, symbol tracker, and facility predictors for all 7 Emerald facilities (Tower, Dome, Palace, Arena, Factory, Pike, Pyramid):
  - Opponent narrowing by seen Pokémon enforcing both no-repeated-species and no-repeated-held-item rules, with persisted session state.
  - Frontier Brains' Silver & Gold teams, Factory's Battle Tower IV bug, Pike & Pyramid wild Pokémon tables, and Team Threat assessment.
  - Pret-verified **Facility Guides**: Battle Pike hallway attendant hint translations, Battle Palace 25-nature Attack/Defense/Support tables (above & below 50% HP), and Battle Pyramid 20-round themes + floor pickup item tables.
  - **Frontier Matchup & Damage Calculator**: exact Gen 3 integer formula supporting Sun, Rain, Sandstorm, Hail, Singles & Doubles (½× `MOVE_TARGET_BOTH` spread penalty, ⅔× Doubles screens, Helping Hand), stat stages, screens, Intimidate, and end-of-turn recovery/chip (Leftovers, Sandstorm, Hail, Burn, Poison) in KO counts.
- **Teams**: save playthrough or Frontier teams, inspect type coverage & weaknesses, import/export Smogon Showdown format, and run matchups straight from Frontier sets.
- **Nuzlocke** _(optional tab in Settings)_: multi-run tracker with Region Map, route encounter picker, Dupes Clause, Hardcore level caps, team/box/graveyard status, and Hall of Fame.
- **Breeding** _(optional tab in Settings)_: Egg Move planner (direct fathers, Smeargle, and multi-step chains), 31-IV Breeder Box, Breeding Goals tracker, and Gen 3 Everstone/IV inheritance rules.
- **Reference & Tools**: searchable Moves, Abilities, and Items with Gen 3 Type / Physical–Special–Status / TM / Hold-item / Pocket filters; full overworld, shop, hidden, Game Corner, BP, and Move Tutor locations; interactive **Gen 3 Type Chart** (1–2 type Defending & Attacking), Physical/Special split, 25 Natures table; plus direct shortcuts to **Town Map**, **Wild Pokémon by place**, **EV training spots**, **IV & Hidden Power calculator**, and **Pickup tables**.
- **Shadow Pokémon** _(GameCube switch in Settings, off by default)_: the 48 Shadow Pokémon of Pokémon Colosseum and the 83 of Pokémon XD with their trainer, places, level (and level in battle), Heart Gauge, catch rate, held item, Shadow moves, usual moves and what changes in later battles. Track what you've snagged and purified, see the chance to snag each one by ball, HP and status, plan XD's nine Purify Chamber Sets (with a search for the fastest ring) and look up its Poké Spots. See the full teams of both games' bosses and of Mt. Battle's hundred trainers.
- **Settings**: Light/Dark/Auto theme, Pokédex sprite side layout, optional tab toggles, and portable JSON **Backup & Restore** with 1-tap Copy and `.json` file export/import.

## Why not PokeAPI?

Most Pokémon data sources describe modern games. Gen 3 differs in many important ways: no Fairy type, Steel resisting Ghost & Dark, type-based Physical/Special split, pre-Gen 6 base stats, different learnsets and abilities, and Gen 3's own friendship/capture/damage arithmetic. This project reads directly from the [pret](https://github.com/pret) decompilations so every number matches the cartridge.

## How the data is built

```
pret/pokeemerald ─┐
pret/pokefirered ─┼─▶ scripts/import ─▶ assets/db/gen3.db ─▶ app (expo-sqlite + Drizzle)
pret/pokeruby ────┘        │
                           └─ validated against known Gen 3 facts
```

- **Pinned sources.** The importer checks out fixed commits of the three repos (sparse and shallow), so the database is reproducible byte for byte.
- **A small C-data parser** reads the games' headers: constants, enums, designated initializers, string tables, `#ifdef` branches per game, and list macros.
- **Per-game accuracy.** Each game is read with its own build flags, so Ruby/Sapphire Pokédex text, FireRed/LeafGreen learnsets, item locations, move tutors, and Deoxys's form per game all come out right.
- **Event scripts, not just data tables.** Gifts, starters, legendaries, roamers, in-game trades, overworld/hidden item balls, Poké Marts, BP exchanges, and Move Tutors live in map scripts. The importer traces each script graph so unreachable scripts drop out automatically.
- **Battle Frontier rules as tested code.** Facility predictors, guides, and damage formulas are reimplemented as pure TypeScript functions (`src/lib/frontier.ts`, `src/lib/frontier-guides.ts`, `src/lib/damage.ts`) with automated tests cross-checked against `pokeemerald`.
- **Colosseum's and XD's Shadow Pokémon, bosses and Mt. Battle teams** have no decompilation, so `scripts/orre` decodes them from the games' own data files (FSYS archive, LZSS compression, then the tables inside). Only the resulting facts (`colosseum-us.json`, `xd-us.json` and their `-teams` files) are in the repository, never game files. They come from the US versions; the places and XD's trainer class names are from Bulbapedia.
- **One schema** (`src/db/schema.ts`) is shared by the importer and the app, so a schema change breaks both at compile time.

What's in `gen3.db`: 386 Pokémon, 354 moves, 77 abilities, 309 items, 2,859 item/TM/HM locations, 66 move tutor entries, 79k learnset entries, 9.3k wild encounter slots and 160 gifts/one-time encounters across 500 locations, 3,452 trainers, and the Battle Frontier (882 sets, 300 trainers, 7 Frontier Brains, Factory/Pike/Pyramid tables).

## What reading the game's code turned up

- **Battle Factory IVs come from the wrong streak.** Factory opponents' IVs are read from your _Battle Tower Level 50_ streak (`FillFactoryFrontierTrainerParty`). At a Tower streak of 56–62 the lookup reads past the end of its table, giving random IVs.
- **Battle Pike healing rooms disable at full health.** Exiting a room with full HP, PP, and no status removes both healing rooms from the next hallway — meaning "Wave of nostalgia" is 100% a Status room when healthy.
- **Battle Pyramid wild Pokémon cycle every 20 rounds.** The round is `(floors cleared / 7) % 20`, and Level 50 and Open Level share identical ground pickup item tables.
- **Gen 3 Doubles spread penalty only hits `MOVE_TARGET_BOTH`.** Rock Slide and Surf deal ½× to two targets, while Earthquake and Explosion (`MOVE_TARGET_FOES_AND_ALLY`) stay full power.
- **Capture odds aren't catch rate / 255.** The game uses integer arithmetic with two square roots and four shake checks (`Cmd_handleballthrow`).

## Getting started

```bash
npm install
npx expo start
```

Open the app on an Android emulator (`a`), web (`w`), or scan/open the URL in Expo Go on your phone (use `npx expo start --tunnel ngrok` when running inside WSL).

### Building the Android APK

```bash
npm run apk                          # → dist/gen3-companion-<version>.apk (arm64-v8a)
GEN3_APK_ARCHS=all npm run apk       # universal multi-ABI APK
```

This regenerates `android/` from `app.json` and the config plugins (`expo prebuild`; `android/` is never edited by hand) and runs Gradle's `assembleRelease`. Needs JDK 17 and the Android SDK; on Windows also CMake 3.30+ (`sdkmanager "cmake;3.31.6"`).

Release builds are signed with your upload keystore when `GEN3_UPLOAD_STORE_FILE`, `GEN3_UPLOAD_STORE_PASSWORD`, `GEN3_UPLOAD_KEY_ALIAS`, and `GEN3_UPLOAD_KEY_PASSWORD` are configured in `~/.gradle/gradle.properties` (or as `ORG_GRADLE_PROJECT_*` env vars in CI); otherwise they fall back to the debug key.

## Scripts

| Command                     | What it does                                                      |
| --------------------------- | ----------------------------------------------------------------- |
| `npm start`                 | Start the Expo dev server                                         |
| `npm run import`            | Fetch the pinned pret sources and rebuild `assets/db/gen3.db`     |
| `npm run sprites`           | Rebuild Pokémon sprites from pret's graphics                      |
| `npm run item-icons`        | Rebuild item icons from pret's graphics                           |
| `npm run trainer-pics`      | Rebuild League trainer pictures from pret's graphics              |
| `npm run icons`             | Rebuild the type-icon module from `assets/type-icons/`            |
| `npm run shadow-pokemon`    | Decode Colosseum's Shadow Pokémon from your own `common.fsys`     |
| `npm run xd-shadow-pokemon` | The same for XD, from a folder with its two `.fsys` files         |
| `npm run orre-teams`        | Decode every trainer's team in both games                         |
| `npm run apk`               | Build the release APK into `dist/` (`arm64-v8a` by default)       |
| `npm test`                  | Unit tests (parser, game rules, damage calc, Frontier, DB checks) |
| `npm run lint`              | ESLint (Expo config + Prettier)                                   |
| `npm run typecheck`         | TypeScript for the app and scripts                                |
| `npm run format`            | Format everything with Prettier                                   |
| `npm run db:generate`       | Regenerate the SQL migration after changing `src/db/schema.ts`    |

## Project structure

```
src/app/          screens and layouts (Expo Router: every file is a route; tabs in (tabs)/)
src/components/   UI components (Pokédex, League, Frontier, Teams, Nuzlocke, Breeding, Reference)
src/db/schema.ts  SQLite schema shared by the importer and the app
src/db/*queries.ts typed Drizzle queries tested against the real database
src/lib/          pure game logic (stats, damage calc, Frontier rules/guides, breeding, Nuzlocke, filters)
src/state/        persisted app state providers (current game, teams, dex tracker, symbols, runs, goals)
src/theme/        semantic palette, type colours, per-game accents
src/generated/    generated asset registries (sprites, item icons, trainer pics, maps, pickup); don't edit
scripts/import/   the pret → SQLite importer
scripts/orre/     the decoders for Colosseum's and XD's Shadow Pokémon and teams
scripts/apk/      the release APK build script
plugins/          Expo config plugins (release signing)
assets/           generated database, sprites, icons, maps, and trainer pics
drizzle/          SQL migration generated from the schema
```

## Disclaimer

Fan project for personal and educational use. Pokémon and all related names are trademarks of Nintendo, Game Freak and Creatures Inc. Game data and sprites come from the pret decompilation projects.
