import type { Background, Zone } from './habitat';

/** All simulation tuning lives here. */
export const CONFIG = {
  TANK_W: 1600,
  TANK_H: 900,
  TICKS_PER_SEC: 60,

  /** Sand layer height. */
  SAND_H: 70,
  /** Share of the tank width, from the left, that is the algae column. */
  ALGAE_ZONE_FRAC: 0.3,
  /** Share of the tank width, from the right, that is the bubbles column. */
  BUBBLE_ZONE_FRAC: 0.3,
  /** Height of the bottom zone above the floor, in px. */
  BOTTOM_ZONE_H: 60,
  /** Lateral-line noise of the bubbles column, 0..1. */
  BUBBLE_NOISE: 0.6,
  /** Look of each habitat zone: the colors and the pattern that hides there. */
  HABITATS: {
    water: { hue: 0.55, hue2: 0.55, brightness: 0.5, texture: 'solid' },
    algae: { hue: 0.33, hue2: 0.25, brightness: 0.45, texture: 'stripes' },
    bubbles: { hue: 0.55, hue2: 0.52, brightness: 0.6, texture: 'spots' },
    bottom: { hue: 0.11, hue2: 0.08, brightness: 0.6, texture: 'spots' },
  } as Record<Zone, Omit<Background, 'noise'>>,

  // NEAT
  /** Chance that one connection of a child changes its weight; each connection draws on its own. */
  P_WEIGHT_MUTATE: 0.1,
  /** Std dev of the weight perturbation. */
  WEIGHT_PERTURB_SD: 0.3,
  /** Among changed connections, chance of a full reset to range(-1, 1) instead of a perturbation. */
  P_WEIGHT_RESET: 0.1,
  WEIGHT_MAX: 4,
  P_ADD_CONN: 0.08,
  P_ADD_NODE: 0.03,
  /** Chance to delete a random hidden node with its connections: as often as one is added, so only selection grows a brain. */
  P_DEL_NODE: 0.03,
  P_TOGGLE: 0.02,
  /** Crossover: a gene disabled in either parent stays disabled with this chance. */
  P_INHERIT_DISABLED: 0.75,

  // Traits
  /** [min, max] per numeric trait. Speeds are px/tick. */
  TRAIT_RANGES: {
    size: [6, 20],
    maxSpeed: [1, 4],
    viewAngle: [0.8, 3],
    viewRange: [80, 400],
    mateThreshold: [30, 100],
    investFraction: [0.1, 0.6],
    lifespanTicks: [9000, 24000],
    choosiness: [0, 1],
    brightness: [0, 1],
    patternCount: [1, 6],
    /** Body half-height / half-length. */
    depth: [0.3, 0.9],
    /** Male fin length, 0 = short, 1 = long. */
    finLength: [0, 1],
  },
  /** The deepest body loses this share of its top speed; the slimmest loses none. */
  DEPTH_DRAG: 0.2,
  /** A male with the longest fins loses this share of his top speed. */
  FIN_DRAG: 0.15,
  /** Mutation noise std dev, as a fraction of the trait range. */
  TRAIT_MUT_SD: 0.05,
  /** Chance that a pattern gene switches to a random pattern. */
  P_PATTERN_MUT: 0.03,
  /** A chooser with choosiness 1 demands this attraction. */
  CHOOSY_MAX: 0.5,
  /** A female finds the smallest male this fraction less attractive than the largest. */
  SIZE_APPEAL: 0.4,
  /** Every chooser finds a banded coat this much more attractive, added to the match before capping at 1. */
  BANDS_APPEAL: 0.4,
  /** A female finds a male with the shortest fins this fraction less attractive than one with the longest. */
  FIN_APPEAL: 0.4,
  /** Visibility floor: even perfect camouflage is not invisible. */
  MIN_VISIBILITY: 0.25,
  /** Visibility weights: hue contrast and brightness contrast with the background. */
  VIS_HUE_W: 0.5,
  VIS_BRIGHT_W: 0.5,
  /** Visibility added by a pattern that does not match the background texture (a plain fish pays nothing). */
  VIS_PATTERN_MISMATCH: 0.15,
  /** Visibility removed by a pattern matching the background texture, scaled by how close the second tone is. */
  VIS_PATTERN_MATCH: 0.25,

  // Nutrients and food
  ALGAE_CELLS: 80,
  ROCK_COUNT: 4,
  /** Algae cells that sit on each rock top (the rest lie along the bottom). */
  ALGAE_PER_ROCK: 5,
  /** Rock height range (ry). */
  ROCK_MIN_H: 60,
  ROCK_MAX_H: 160,
  /** Rock half-width range (rx). */
  ROCK_MIN_RX: 40,
  ROCK_MAX_RX: 90,
  /** Rocks stay this fraction of the tank width away from each side wall. */
  ROCK_MARGIN_FRAC: 0.1,
  /** Algae on a rock spread within this fraction of the rock half-width. */
  ALGAE_ROCK_SPREAD: 0.6,
  ALGAE_INIT: 1,
  ALGAE_MAX: 10,
  /** Share of the dissolved fertilizer that each algae cell takes per tick. */
  ALGAE_GROWTH: 8.7e-7,
  PLANKTON_TRIES: 110,
  /** Fraction of the light lost from the surface to the sand. */
  LIGHT_DEPTH_FADE: 0.7,
  /** Fraction of the light lost from the right wall (the bubbles) to the left wall. */
  LIGHT_SIDE_FADE: 0.4,
  PLANKTON_AMOUNT: 2,
  /** Spawn chance is the light raised to this power, so plankton crowds the surface. */
  PLANKTON_LIGHT_POWER: 3,
  PLANKTON_MAX: 400,
  /** Chance per tick that plankton in full darkness dies and dissolves. */
  PLANKTON_DARK_DEATH: 0.0008,
  /** Std dev of the random velocity kick per tick. */
  PLANKTON_DRIFT: 0.02,
  PLANKTON_DAMPING: 0.98,
  WASTE_SINK_SPEED: 0.5,
  /** Fraction of a waste particle that dissolves into the water per tick. */
  WASTE_DISSOLVE_RATE: 0.002,
  /** Ticks a waste particle lies on the bottom before dissolving fully. */
  WASTE_BOTTOM_TICKS: 120,
  /** A dead fish's body sinks this fast, px/tick (3 times the waste). */
  BODY_SINK_SPEED: 1.5,
  /** A body rests this far below the floor line, as a fraction of its size. */
  BODY_REST_DEPTH: 1.5,
  /** Ticks a body lies on the bottom while it dissolves into the water. */
  BODY_DISSOLVE_TICKS: 3000,

  // Senses
  /** A fish senses once per this many ticks, spread by id; between those ticks its brain gets the last inputs. */
  SENSE_EVERY: 2,
  /** Vision rays per fish, spread evenly across the view angle. */
  RAY_COUNT: 5,
  /** Radius of the lateral line. */
  LATERAL_RADIUS: 120,
  /** The lateral line does not feel movers at or below this speed. */
  LATERAL_MIN_SPEED: 1.5,
  /** Half-width of the front and back lateral quadrants, radians. */
  LATERAL_FRONT_HALF_ANGLE: Math.PI / 4,
  SMELL_RADIUS: 250,
  /** Smell sample points sit this far to the left and right of the fish. */
  SMELL_SIDE_OFFSET: 8,
  /** Distances below this are clamped when computing smell (avoids 1/0). */
  SMELL_MIN_DIST: 5,
  /** Keeps the smell gradient finite when there is no smell. */
  SMELL_EPS: 1e-6,
  ALARM_RADIUS: 200,
  ALARM_TICKS: 180,
  /** Radius at which a ray hits a food particle. */
  SENSE_FOOD_RADIUS: 6,

  // Fish
  /**
   * Most energy a fish can hold, per squared unit of size. A full fish does not eat.
   * The cost grows with size and the store with its square, so a big fish lasts longer without food.
   */
  ENERGY_CAP_PER_SIZE2: 1.2,
  /** Energy per tick per unit of size, just for being alive. */
  BASE_COST: 0.0008,
  /** Energy per tick per unit of size and squared speed. */
  MOVE_COST: 0.0002,
  /** Energy per tick per unit of size and squared turn output; spinning in place is not free. */
  TURN_COST: 0.0002,
  /** Energy per tick per hidden node. */
  BRAIN_NODE_COST: 0.0005,
  /** Energy per tick per enabled connection. */
  BRAIN_CONN_COST: 0.00004,
  /** Max heading change per tick at full turn output, radians. */
  TURN_RATE: 0.15,
  /** Gut contents at which a fish or predator excretes them as waste. */
  EXCRETE_AMOUNT: 2,
  /** Ticks to maturity per unit of size: a bigger fish matures later. */
  MATURITY_TICKS_PER_SIZE: 150,
  /** Extra ticks to maturity per hidden node: a bigger brain matures later. */
  MATURITY_TICKS_PER_NODE: 100,
  /** Extra age per tick while a fish touches waste (N). */
  WASTE_AGE_TICKS: 0.7,
  /** A dead body ages a fish this many times faster than waste (K). */
  BODY_AGE_MULT: 3,

  // Predator, reproduction, lineage
  /** Body radius. */
  PRED_SIZE: 20,
  /** Its body height is PRED_SIZE × PRED_DEPTH, on the scale of a fish's size × depth; the shallow one swallows only lower fish. */
  PRED_DEPTH: 0.5,
  /** The deep predator's mouth is this many times its body height, so it swallows deeper fish. */
  DEEP_MOUTH_MULT: 1.5,
  /** Cruise speed while patrolling, per tick. */
  PRED_PATROL_SPEED: 1.2,
  /** Strike speed, per tick; above the fastest fish. */
  PRED_DASH_SPEED: 4.2,
  /** Max heading change per tick at full turn, radians. */
  PRED_TURN_RATE: 0.05,
  /** Field of view, radians. */
  PRED_VIEW_ANGLE: 1.6,
  /** Spotting range for a fully visible fish. */
  PRED_VIEW_RANGE: 350,
  PRED_STAMINA_MAX: 25,
  /** Stamina lost per striking tick. */
  PRED_STAMINA_DRAIN: 1,
  /** Stamina gained per tick when not striking. */
  PRED_STAMINA_REFILL: 0.5,
  /** Max random turn per tick while patrolling, as a share of full turn. */
  PRED_WANDER_TURN: 0.3,
  /** Shallow predator's approach speed while stalking; below LATERAL_MIN_SPEED, so fish do not feel it. */
  STALK_SPEED: 0.8,
  /** A stalk that has not reached strike range by then is given up. */
  STALK_TICKS: 240,
  /** The shallow predator strikes from this distance to its target. */
  STRIKE_RANGE: 80,
  /** Share of the shallow predator's spotting range left in full shade. */
  LIGHT_VIS_MIN: 0.35,
  /** The predator steers toward an egg this close to its edge. */
  PRED_EGG_REACH: 15,
  /** Hunger gained per tick, per predator kind. */
  HUNGER_RATE: { shallow: 1 / 4800, deep: 1 / 12000 },
  /** Hunger removed by a meal, per squared prey size. */
  MEAL_PER_SIZE2: 0.0025,
  /** A predator hunts only at or above this hunger. */
  HUNT_HUNGER: 0.3,
  /** Fish within this of a candidate count as its neighbours when judging oddity and isolation. */
  ODDITY_RADIUS: 80,
  /** Weight of oddity in target choice. */
  ODD_W: 1.5,
  /** Weight of isolation in target choice. */
  ISO_W: 1,
  /** Fish within this of a striking predator's target can confuse it. */
  CONFUSION_RADIUS: 60,
  /** Chance per tick of losing the target, per fish around it. */
  CONFUSION_PER_FISH: 0.04,
  /** Cap on the per-tick confusion chance. */
  CONFUSION_MAX: 0.5,
  /** The deep predator feels a fish moving at speed 4 or more this far, with no noise. */
  DEEP_SENSE_RADIUS: 220,
  /** The deep predator strikes a picked fish this close. */
  DEEP_STRIKE_RANGE: 110,
  /** The deep predator sees a fully visible fish this far, still or not; a camouflaged one only closer. */
  DEEP_SIGHT_RANGE: 110,
  /** Deep predator's strike speed, per tick. */
  DEEP_DASH_SPEED: 4.6,
  /** Deep predator's max heading change per tick, radians; fast enough to strike a fish right above it. */
  DEEP_TURN_RATE: 0.25,
  /** Longest deep strike, in ticks. */
  DEEP_STRIKE_TICKS: 20,
  /** Deep predator's speed swimming back down to the bottom, per tick. */
  DEEP_RETURN_SPEED: 1.0,
  /** Deep predator's speed moving along the bottom; below LATERAL_MIN_SPEED, so fish do not feel it. */
  DEEP_RELOCATE_SPEED: 1.0,
  /** Above this hunger a deep predator that waited too long moves to another spot. */
  RELOCATE_HUNGER: 0.6,
  /** Ticks a deep predator lurks without a strike before it may relocate. */
  LURK_PATIENCE: 1200,
  /** Deep predator's coat: sand colors with spots; it hides while lurking. */
  DEEP_COAT: { hue: 0.11, hue2: 0.08, brightness: 0.6, pattern: 'spots', patternCount: 4 },
  /** Least energy an egg should hold; a clutch is sized by this. */
  EGG_MIN_ENERGY: 10,
  MAX_CLUTCH: 4,
  /** Ticks after mating before a fish can mate again. */
  MATE_COOLDOWN: 300,
  /** Ticks from laying to hatching. */
  HATCH_TICKS: 100,
  /** Generations of descendants an ancestor's living count covers. */
  LINEAGE_DEPTH: 10,
  /** Ticks between two snapshots of the leader (5 sim minutes). */
  LEADER_SNAPSHOT_TICKS: 18_000,

  // World
  INITIAL_FISH: 150,
  /** Fish per arena side at first; the user can change it. */
  ARENA_FISH: 5,
  /** Shallow predators per arena side at first; the user can change it. */
  ARENA_SHALLOW: 1,
  /** Deep predators per arena side at first; the user can change it. */
  ARENA_DEEP: 1,
  /** Energy each initial fish starts with. */
  INITIAL_FISH_ENERGY: 80,
  /** All nutrients in the tank. */
  TOTAL_NUTRIENTS: 18000,
  /** Most algae biomass one bite takes: a full cell lasts ALGAE_MAX / BITE bites. */
  BITE: 2,
  /** Ticks between two algae bites of one fish. */
  BITE_COOLDOWN: 5,
  /** A fish touches food within its size plus this. */
  EAT_REACH: 4,
  /** Cell size of the per-tick spatial grids. */
  GRID_CELL: 200,

  // Stats
  /** Ticks between stats samples. */
  STATS_EVERY: 300,
  /** History length at which adjacent points are merged. */
  STATS_MAX: 600,
  /** Sectors of the hue circle for the most common hue (24 sectors of 15°). */
  HUE_BINS: 24,

  // UI
  /** Radius in CSS px on screen for picking a fish with a click or a tap. */
  PICK_RADIUS: 20,

  // Worker loop
  /** Wall-time budget per frame, ms. */
  WORKER_BUDGET_MS: 25,
  /** Minimum wall time between posted snapshots, ms. */
  SNAPSHOT_INTERVAL_MS: 33,
  /** Delay between worker frames, ms. */
  WORKER_TIMER_MS: 16,
  /** How often the worker saves the world to IndexedDB. */
  SAVE_INTERVAL_MS: 30_000,
} as const;
