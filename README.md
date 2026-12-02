<div align="center">

# 🐟 Fish Evolution

**An aquarium in your browser. The fish in it evolve without help.**

[![Live demo](https://img.shields.io/badge/▶_Live_demo-open_the_aquarium-1f6feb?style=for-the-badge)](https://bellal89.github.io/fish-evolution/)

[![Deploy](https://github.com/bellal89/fish-evolution/actions/workflows/deploy.yml/badge.svg)](https://github.com/bellal89/fish-evolution/actions/workflows/deploy.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Vitest](https://img.shields.io/badge/tested_with-Vitest-6E9F18?logo=vitest&logoColor=white)
![NEAT](https://img.shields.io/badge/brains-NEAT-ff7b54)

<a href="https://bellal89.github.io/fish-evolution/">
  <img src="docs/screenshot.png" alt="The aquarium. Algae on the left, open water in the middle, bubbles on the right. Deep predators lie on the sand." width="100%">
</a>

</div>

## 🌊 The tank

Each fish has a NEAT brain and genes for its body and color. There is no fitness function and there are no generations. Fish eat algae, plankton and eggs, mate, and two scripted predators eat them. The fish that live and breed are the fish that you see.

Nutrients move in a closed cycle, so the tank can hold only as many fish as the nutrients allow.

```mermaid
flowchart LR
    F(["Fish"]) -->|waste| W["Waste"] --> FE["Fertilizer"]
    F -->|"death from hunger<br/>or old age"| B["Dead body<br/>on the sand"] -->|dissolves| FE
    FE --> P["Algae and plankton"] -->|food| F
    F -->|lays| E["Eggs"] -->|hatch| F
    E -.->|food| F
```

Light decreases with depth and toward the left wall. Thus most plankton grows near the surface on the right. In the dark, plankton dies.

If all the fish die, click **⟲ Restart**.

> [!TIP]
> The simulation runs in your browser, and each visitor has a separate world. The browser saves the world every 30 seconds (IndexedDB), and the next visit continues it.

## 🧬 The fish

- **Body genes:** size, speed, vision, lifespan, mating threshold.
- **Color genes:** hue, brightness, pattern. Males and females have separate sets.
- A large fish uses more energy, but its energy store increases with the square of its size. Thus it can live longer without food. But it becomes adult later. A fish with more neurons also becomes adult later.
- A full fish does not eat.
- Fish smell waste and dead bodies. A fish that touches waste ages faster. A dead body has three times that effect.
- Fish mate with partners whose color they like. Females also like large males.

The first brain connects the senses directly to the moves. Mutations add and remove neurons and add connections. A fish senses on every second tick. On the other ticks, its brain uses the last inputs.

```mermaid
flowchart LR
    subgraph IN["29 inputs"]
        direction TB
        R["5 vision rays:<br/>food, fish, predator"]
        L["Lateral line:<br/>front, back, left, right"]
        S["Smell, waste smell, alarm, wall"]
        I["Mate appeal, ready, energy, age"]
        MI["Memory 1, memory 2"]
    end
    N(("NEAT<br/>network"))
    subgraph OUT["5 outputs"]
        direction TB
        T["Turn, thrust, mate"]
        MO["Memory 1, memory 2"]
    end
    IN --> N --> OUT
    MO -.->|input on the next tick| MI
```

## 🎨 Zones and coats

A fish is hard to see when its coat matches the background where it swims. Thus each zone gives an advantage to a different coat.

| Zone | Background | Best coat |
|---|---|---|
| Thicket, left third | green algae, stripes of light and shade | green stripes |
| Open water, middle third | plain blue | plain blue body |
| Bubbles, right third | rising pale blue bubbles | pale blue spots |
| Sand, bottom | brown sand | brown spots |

The bubbles add noise to the lateral line of the fish and of the deep predator.

Bands are a costly signal. No background has bands, thus a fish with bands is always easy to see. But all mates like it more.

## 🦈 Two predators

<table>
<tr>
<th width="50%">Shallow predator: hunts by sight</th>
<th width="50%">Deep predator: attacks from the bottom</th>
</tr>
<tr>
<td valign="top">

- It sees a fish more easily in the light and when the fish color is different from the background.
- It moves slowly toward a fish, then attacks with a fast dash.
- It selects a fish that looks different from its neighbors or swims alone. In a dense group, it often misses.
- After a small meal, it soon becomes hungry again.

</td>
<td valign="top">

- It lies on the bottom in a spotted sand coat. Fish almost cannot see it until it moves.
- It feels fast fish with its lateral line and attacks upward.
- It also sees a fish near and above it. A still or slow fish in a bottom-colored coat is safe.
- Its mouth is larger, so it can eat fish with deeper bodies.

</td>
</tr>
</table>

## ⚡ God mode

Use the **God mode** tab to change the tank while the simulation runs. The log and the charts show each change.

| Control | Values |
|---|---|
| Shallow predators, deep predators | − and +, maximum 6 of each kind |
| Predator size | ×1, ×1.5, ×2 |
| Food, Mutations, Pollution | ×0.5, ×1, ×2, ×4 |
| Habitat preset | Default, Red bottom, Dark water, Striped bottom, Blue algae |

## 🥊 Brain arena

Click **Arena** to compare two brains on two copies of the tank with the same start. Each side has 5 fish with one shared brain, 1 shallow predator and 1 deep predator. You can change these numbers. All arena fish have the same standard body, so only the brains are different. Fish do not mate in the arena.

<details>
<summary><b>Brains and controls</b></summary>
<br>

The brain for each side can be:

- **Random**: a new brain with random colors.
- **Leader**: the current leader.
- **Selected fish**: the fish that you selected in the aquarium.
- **Leader history**: the leader of each 5 sim minutes, with its living descendants at that time and its brain size.

Below each side, you see the live fish, the food they ate, the time and the live brain of one fish. **Same start again** runs the two sides again. **New start** makes a new start and new random brains. The arena has its own speed (⏸, x1, x10). The main world stops until you click **← Back**.

</details>

## 📊 The panels

<details>
<summary><b>Charts and tabs</b></summary>
<br>

Most charts show what their names say. These need an explanation:

| Chart | Value |
|---|---|
| Avg lifespan | average age of the fish that died between samples |
| Deaths per minute | by cause: shallow predator, deep predator, hunger, old age |
| Offspring per fish | average number of children of live fish |
| Escapes | percentage of predator attacks without a kill |
| Food per fish, Matings per fish | per fish, between samples |
| Most common male hue, Most common female hue | the most common hue over time, in 15° steps |
| Top pattern | the most common pattern now, for each sex |

- **♂ Stats** and **♀ Stats**: the brain of the leader, then the charts. The leader is the ancestor with the most living descendants.
- **Fish**: opens when you click a fish. It shows the state, genes and both color variants of the fish, and its brain with live activations. To close it, click the empty water or push Esc.

</details>

## 💾 Export and Import

**Export** downloads the world, its charts and the leader history as `fish-evolution-<time>.json.gz`. The "Population extinct" screen also has an Export button. **Import** replaces the current world with a world from such a file, after you confirm. A file from a different version of the app does not open.

```sh
npx tsx scripts/inspect.ts <file>   # print a summary of an exported world
```

To continue an exported world in a script, use `loadSave(path)` from `scripts/saveTools.ts`. It returns the save and a `World` that you can step.

## 🔧 Run locally

```sh
npm ci
npm run dev      # open the printed URL
npm test
npm run build    # static site in dist/
npx tsx scripts/headless.ts [seed] [ticks]   # no UI; defaults: seed 1, 500 000 ticks
```

Each push to `master` runs the tests and deploys the site to GitHub Pages.

<details>
<summary><b>Compare CONFIG variants over many seeds</b></summary>
<br>

Each variant has a name and JSON overrides of `CONFIG`. Nested objects merge. Runs go in parallel: one process for each run, up to the number of CPUs.

```sh
npx tsx scripts/compare.ts --variant base --variant noBands='{"BANDS_APPEAL":0}' --seeds 1-4 --hours 3
```

Every 30 sim minutes, the script prints the means over the seeds for each variant:

- fish alive, population, age of the dead, escapes, food per fish, brain size, deaths by cause
- the percentage of fish in the left third, the top third and the bottom third
- `yBimod`: more than 0.555 means that swim height splits into two groups
- the spread of coat hues, and `hueSplit` (0..1): the hue difference between the top and the bottom

</details>
