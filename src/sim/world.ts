import { InnovationTracker } from '../neat/genome';
import type { Brain } from './arena';
import { CONFIG } from './config';
import {
  advanceAge, applyOutputs, createFish, excrete, isDead, maxEnergy, payCost, updateReady, wasteHarm, type Fish,
} from './fish';
import {
  DEFAULT_CONDITIONS, MAX_PREDATORS_PER_KIND, PRESETS, type Conditions, type GodEntry, type HabitatPreset,
} from './conditions';
import { makeBackground } from './habitat';
import { FoodSystem, type AlgaeCell, type Dirt, type Plankton } from './food';
import { Lineage, type LeaderEntry } from './lineage';
import { afterMeal, wantsToHunt, type PredatorKind } from './hunt';
import { DeepAmbusher } from './deep';
import {
  createPredator, edible, setState, stepPredator, type Predator, type PredatorController, type PredatorView,
} from './predator';
import { canMate, mate, type Egg } from './reproduction';
import { ShallowHunter } from './shallow';
import { Rng } from './rng';
import { INPUT_COUNT, IN_MEMORY, OUTPUT_COUNT, OUT_MEMORY, firstGenome, sense, type SenseContext } from './senses';
import { SpatialGrid } from './spatial';
import { MAX_FISH_SIZE, randomTraits, type Sex } from './traits';
import { Network } from '../neat/network';

/** What killed a fish: a predator of either kind, hunger, or age (waste ages a fish faster). */
export type DeathCause = PredatorKind | 'starved' | 'old';
export const DEATH_CAUSES: readonly DeathCause[] = ['shallow', 'deep', 'starved', 'old'];

export interface SexEvents {
  lifespansOfDead: number[];
  deaths: Record<DeathCause, number>;
  matings: number;
  escapes: number;
  attacks: number;
  foodEaten: number;
}

export type GodAction =
  | { kind: 'predator'; pred: PredatorKind; delta: 1 | -1 }
  | { kind: 'food' | 'mutation' | 'pollution' | 'predatorSize'; mul: number }
  | { kind: 'preset'; preset: HabitatPreset };

export type WorldEvents = Record<Sex, SexEvents>;

const newSexEvents = (): SexEvents => ({
  lifespansOfDead: [], deaths: { shallow: 0, deep: 0, starved: 0, old: 0 },
  matings: 0, escapes: 0, attacks: 0, foodEaten: 0,
});

export function newEvents(): WorldEvents {
  return { M: newSexEvents(), F: newSexEvents() };
}

/** Anything a fish can sense as food and eat, with a link back to its source. */
type FoodItem = { x: number; y: number; amount: number } & (
  | { kind: 'algae'; src: AlgaeCell }
  | { kind: 'plankton'; src: Plankton }
  | { kind: 'egg'; src: Egg }
);

interface Alarm { x: number; y: number; tick: number }

/**
 * World state as a structured clone stores it (IndexedDB). The clone keeps the
 * fields of class instances but drops their prototypes and cannot hold functions.
 */
export interface WorldSave {
  tick: number;
  nextId: number;
  extinct: boolean;
  fish: Omit<Fish, 'brain'>[];
  eggs: Egg[];
  predators: Predator[];
  alarms: Alarm[];
  events: WorldEvents;
  rng: Rng;
  /** Saves from before the fertilizer became one pool hold it on a grid. */
  field?: { cells: ArrayLike<number> };
  food: FoodSystem;
  lineage: Lineage;
  tracker: InnovationTracker;
  leaderHistory: LeaderEntry[];
  /** Absent in saves from before god mode. */
  conditions?: Conditions;
  godLog?: GodEntry[];
  nutrientDebt?: number;
}

const revive = <T>(o: T, cls: { prototype: object }): T => Object.setPrototypeOf(o, cls.prototype);

export class World {
  tick = 0;
  fish: Fish[] = [];
  eggs: Egg[] = [];
  predators: Predator[] = [];
  readonly food: FoodSystem;
  readonly lineage = new Lineage();
  /** The leader every LEADER_SNAPSHOT_TICKS, oldest first. */
  leaderHistory: LeaderEntry[] = [];
  events = newEvents();
  extinct = false;
  conditions: Conditions = { ...DEFAULT_CONDITIONS };
  godLog: GodEntry[] = [];
  /** Nutrients the god took out of the tank that the fish still hold. */
  nutrientDebt = 0;

  private readonly rng: Rng;
  /** An arena world has no mating. */
  private readonly arena: boolean;
  private readonly tracker = new InnovationTracker(INPUT_COUNT + 1 + OUTPUT_COUNT);
  private readonly controllers: Record<PredatorKind, PredatorController> = { shallow: new ShallowHunter(), deep: new DeepAmbusher() };
  private readonly fishGrid = new SpatialGrid<Fish>(CONFIG.GRID_CELL, CONFIG.TANK_W, CONFIG.TANK_H);
  private readonly foodGrid = new SpatialGrid<FoodItem>(CONFIG.GRID_CELL, CONFIG.TANK_W, CONFIG.TANK_H);
  private readonly dirtGrid = new SpatialGrid<Dirt>(CONFIG.GRID_CELL, CONFIG.TANK_W, CONFIG.TANK_H);
  private alarms: Alarm[] = [];
  private nextId = 1;
  private readonly newId = () => this.nextId++;
  private readonly senseCtx: SenseContext;
  private readonly predView: PredatorView;

  /**
   * Creates a new world from a seed, or continues a saved one.
   * With `arena`, it is one side of the arena: `count` fish with that brain and the arena body, `shallow` shallow and `deep` deep predators.
   */
  constructor(from: number | WorldSave, arena?: Brain & { count: number; shallow: number; deep: number }) {
    this.arena = arena !== undefined;
    if (typeof from === 'number') {
      const { TANK_W: w, TANK_H: h } = CONFIG;
      const waterH = h - CONFIG.SAND_H;
      this.rng = new Rng(from);
      this.food = new FoodSystem(this.rng, w, h);

      const count = arena ? arena.count : CONFIG.INITIAL_FISH;
      for (let i = 0; i < count; i++) {
        // Arena fish take no random draws for their genes, so the layout does not depend on the brain.
        const traits = arena ? arena.traits : randomTraits(this.rng);
        const genome = arena ? arena.genome : firstGenome(this.rng, this.tracker);
        const x = this.rng.range(traits.size, w - traits.size);
        const y = this.rng.range(traits.size, waterH - traits.size);
        const f = createFish(this.newId(), x, y, i % 2 === 0 ? 'M' : 'F', traits, genome, CONFIG.INITIAL_FISH_ENERGY, null);
        f.heading = this.rng.range(-Math.PI, Math.PI);
        this.fish.push(f);
        this.lineage.born(f.id, null, genome, traits, f.sex);
      }
      for (let i = 0; i < (arena ? arena.shallow : 1); i++) this.spawnPredator('shallow');
      for (let i = 0; i < (arena ? arena.deep : 1); i++) this.spawnPredator('deep');

      // Whatever the fish and the initial algae do not hold starts dissolved in the water.
      this.food.fertilizer = CONFIG.TOTAL_NUTRIENTS - this.fish.length * CONFIG.INITIAL_FISH_ENERGY - this.food.total();
    } else {
      ({ tick: this.tick, nextId: this.nextId, extinct: this.extinct, eggs: this.eggs,
        predators: this.predators, alarms: this.alarms, leaderHistory: this.leaderHistory } = from);
      // Saves from before the split by sex count events for both sexes together; drop them.
      if ('M' in from.events) this.events = from.events;
      this.rng = revive(from.rng, Rng);
      this.food = revive(from.food, FoodSystem);
      if (from.field) this.food.fertilizer = Array.from(from.field.cells).reduce((a, b) => a + b, 0);
      this.lineage = revive(from.lineage, Lineage);
      this.tracker = revive(from.tracker, InnovationTracker);
      this.fish = from.fish.map(f => ({ ...f, brain: new Network(f.genome) }));
      this.conditions = { ...DEFAULT_CONDITIONS, ...from.conditions };
      this.godLog = from.godLog ?? [];
      this.nutrientDebt = from.nutrientDebt ?? 0;
    }

    this.senseCtx = {
      food: this.foodGrid, dirt: this.dirtGrid, fish: this.fishGrid, predators: this.predators, alarms: this.alarms,
      tick: 0, bg: this.background(), tankW: CONFIG.TANK_W, tankH: CONFIG.TANK_H,
    };
    this.predView = { fish: this.fishGrid, eggs: this.eggs, bg: this.senseCtx.bg };
  }

  private background() {
    return makeBackground(this.food.rocks, PRESETS[this.conditions.preset].habitats);
  }

  /** A shallow predator starts anywhere in the water; the deep one lies on the bottom, level. */
  private spawnPredator(kind: PredatorKind): void {
    const { TANK_W: w, TANK_H: h, PRED_SIZE } = CONFIG;
    const waterH = h - CONFIG.SAND_H;
    const x = this.rng.range(PRED_SIZE, w - PRED_SIZE);
    const p = kind === 'shallow'
      ? createPredator('shallow', x, this.rng.range(PRED_SIZE, waterH - PRED_SIZE), this.rng.range(-Math.PI, Math.PI))
      : createPredator('deep', x, waterH - PRED_SIZE, this.rng.chance(0.5) ? 0 : Math.PI);
    p.size = PRED_SIZE * this.conditions.predatorSizeMul;
    this.predators.push(p);
  }

  /** Changes the conditions of the main world. A no-op (the same value, no predator to remove or room for one) is not logged. */
  god(action: GodAction): void {
    if (this.arena) return;
    let label: string;
    switch (action.kind) {
      case 'predator': {
        const ofKind = this.predators.filter(p => p.kind === action.pred);
        if (action.delta > 0) {
          if (ofKind.length >= MAX_PREDATORS_PER_KIND) return;
          this.spawnPredator(action.pred);
          label = `+1 ${action.pred}`;
        } else {
          const last = ofKind.at(-1);
          if (!last) return;
          this.predators.splice(this.predators.lastIndexOf(last), 1);
          if (last.gut > 0) this.food.addWaste(last.x, last.y, last.gut);
          label = `−1 ${action.pred}`;
        }
        break;
      }
      case 'food': {
        if (action.mul === this.conditions.foodMul) return;
        const delta = CONFIG.TOTAL_NUTRIENTS * (action.mul - this.conditions.foodMul);
        if (delta < 0) this.nutrientDebt -= delta;
        else {
          const cancelled = Math.min(this.nutrientDebt, delta);
          this.nutrientDebt -= cancelled;
          this.food.fertilizer += delta - cancelled;
        }
        this.conditions.foodMul = action.mul;
        label = `food ×${action.mul}`;
        break;
      }
      case 'mutation':
        if (action.mul === this.conditions.mutationMul) return;
        this.conditions.mutationMul = action.mul;
        label = `mutations ×${action.mul}`;
        break;
      case 'pollution':
        if (action.mul === this.conditions.pollutionMul) return;
        this.conditions.pollutionMul = action.mul;
        label = `pollution ×${action.mul}`;
        break;
      case 'predatorSize':
        if (action.mul === this.conditions.predatorSizeMul) return;
        this.conditions.predatorSizeMul = action.mul;
        for (const p of this.predators) {
          p.size = CONFIG.PRED_SIZE * action.mul;
          // A lurking deep predator lies on the bottom, which moves with its size.
          if (p.kind === 'deep' && p.state === 'lurk') p.y = CONFIG.TANK_H - CONFIG.SAND_H - p.size;
        }
        label = `predator size ×${action.mul}`;
        break;
      case 'preset':
        if (action.preset === this.conditions.preset) return;
        this.conditions.preset = action.preset;
        this.senseCtx.bg = this.predView.bg = this.background();
        label = `habitat: ${PRESETS[action.preset].label}`;
        break;
    }
    this.godLog.push({ tick: this.tick, label });
  }

  save(): WorldSave {
    const {
      tick, nextId, extinct, eggs, predators, alarms, events, rng, food, lineage, tracker, leaderHistory,
      conditions, godLog, nutrientDebt,
    } = this;
    const fish = this.fish.map(({ brain: _, ...f }) => f);
    return {
      tick, nextId, extinct, fish, eggs, predators, alarms, events, rng, food, lineage, tracker, leaderHistory,
      conditions, godLog, nutrientDebt,
    };
  }

  totalNutrients(): number {
    let s = this.food.total();
    for (const f of this.fish) s += f.energy + f.gut;
    for (const e of this.eggs) s += e.energy;
    for (const p of this.predators) s += p.gut;
    return s;
  }

  step(): void {
    if (this.extinct) return;
    this.rebuildGrids();
    this.stepFish();
    this.rebuildFishGrid();
    if (!this.arena) this.stepMating();
    this.stepPredators();
    this.hatchEggs();
    this.removeDead();
    this.food.step(this.rng);
    this.nutrientDebt -= this.food.takeFertilizer(this.nutrientDebt);
    this.tick++;
    if (this.tick % CONFIG.LEADER_SNAPSHOT_TICKS === 0) this.storeLeader();
    this.extinct = this.fish.length === 0 && this.eggs.length === 0;
  }

  private storeLeader(): void {
    const lead = this.lineage.leader();
    if (lead) this.leaderHistory.push({ tick: this.tick, living: lead.living, genome: lead.genome, traits: lead.traits });
  }

  private rebuildFishGrid(): void {
    this.fishGrid.clear();
    for (const f of this.fish) this.fishGrid.insert(f);
  }

  private rebuildGrids(): void {
    this.rebuildFishGrid();
    this.foodGrid.clear();
    for (const a of this.food.algae) this.foodGrid.insert({ x: a.x, y: a.y, amount: a.biomass, kind: 'algae', src: a });
    for (const p of this.food.plankton) this.foodGrid.insert({ x: p.x, y: p.y, amount: p.amount, kind: 'plankton', src: p });
    for (const e of this.eggs) this.foodGrid.insert({ x: e.x, y: e.y, amount: e.energy, kind: 'egg', src: e });
    this.dirtGrid.clear();
    for (const d of this.food.waste) this.dirtGrid.insert({ x: d.x, y: d.y, amount: d.amount, size: 0 });
    for (const b of this.food.bodies) this.dirtGrid.insert({ x: b.x, y: b.y, amount: b.amount, size: b.size });
    this.senseCtx.alarms = this.alarms = this.alarms.filter(a => this.tick - a.tick < CONFIG.ALARM_TICKS);
    this.senseCtx.tick = this.tick;
    this.predView.eggs = this.eggs;
  }

  private stepFish(): void {
    const { TANK_W, TANK_H } = CONFIG;
    for (const f of this.fish) {
      advanceAge(f);
      updateReady(f);
      if ((this.tick + f.id) % CONFIG.SENSE_EVERY === 0) sense(f, this.senseCtx, f.lastInputs);
      f.lastInputs.set(f.lastOutputs.subarray(OUT_MEMORY), IN_MEMORY);
      f.lastOutputs = f.brain.activate(f.lastInputs);
      applyOutputs(f, f.lastOutputs, TANK_W, TANK_H);
      this.eat(f);
      f.wasteAge += wasteHarm(f, this.dirtGrid.query(f.x, f.y, f.traits.size + MAX_FISH_SIZE + CONFIG.EAT_REACH), this.conditions.pollutionMul);
      payCost(f);
      const waste = excrete(f);
      if (waste > 0) this.food.addWaste(f.x, f.y, waste);
    }
  }

  private eat(f: Fish): void {
    if (f.energy >= maxEnergy(f.traits)) return;
    let got = 0;
    for (const it of this.foodGrid.query(f.x, f.y, f.traits.size + CONFIG.EAT_REACH)) {
      if (it.kind === 'algae') {
        if (f.biteCooldown > 0 || it.src.biomass === 0) continue;
        got += this.food.eatAlgae(it.src, CONFIG.BITE);
        f.biteCooldown = CONFIG.BITE_COOLDOWN;
      }
      else if (it.kind === 'plankton') got += this.food.removePlankton(it.src);
      // The clutch is laid between the parents, so they would eat it at once.
      else if (!it.src.parents.includes(f.id)) got += this.removeEgg(it.src);
    }
    f.energy += got;
    this.events[f.sex].foodEaten += got;
  }

  /** Removes the egg and returns its energy (0 if already gone). */
  private removeEgg(e: Egg): number {
    const i = this.eggs.indexOf(e);
    if (i < 0) return 0;
    this.eggs.splice(i, 1);
    this.lineage.died(e.id);
    return e.energy;
  }

  private stepMating(): void {
    const mated = new Set<Fish>();
    for (const a of this.fish) {
      if (!a.ready || mated.has(a)) continue;
      for (const b of this.fishGrid.query(a.x, a.y, a.traits.size + MAX_FISH_SIZE)) {
        if (b === a || mated.has(b) || !canMate(a, b)) continue;
        for (const egg of mate(a, b, this.rng, this.tracker, this.tick, this.newId, this.conditions.mutationMul)) {
          this.eggs.push(egg);
          this.lineage.born(egg.id, egg.parents, egg.genome, egg.traits, egg.sex);
        }
        mated.add(a);
        mated.add(b);
        this.events[a.sex].matings++;
        this.events[b.sex].matings++;
        break;
      }
    }
  }

  private stepPredators(): void {
    const eaten = new Set<Fish>();
    for (const p of this.predators) {
      const struck = p.state === 'strike' ? p.targetId : null;
      stepPredator(p, this.controllers[p.kind].decide(p, this.predView, this.rng), CONFIG.TANK_W, CONFIG.TANK_H);
      // A strike that stopped is an escape; a kill ends it below instead.
      if (struck !== null && p.targetId !== struck) this.countFor(struck, 'escapes');
      if (p.state === 'strike' && p.targetId !== struck) this.countFor(p.targetId, 'attacks');

      const meal = this.meal(p, eaten);
      if (meal) {
        eaten.add(meal);
        p.gut += meal.energy + meal.gut;
        p.hunger = afterMeal(p.hunger, meal.traits.size);
        this.alarms.push({ x: meal.x, y: meal.y, tick: this.tick });
        this.recordDeath(meal, p.kind);
        // Every attack ends as a kill of its target or an escape.
        if (p.state === 'strike' && meal.id !== p.targetId) this.countFor(p.targetId, 'escapes');
        setState(p, p.kind === 'shallow' ? 'patrol' : 'return');
        p.targetId = null;
      }

      for (const e of [...this.eggs]) {
        if (Math.hypot(e.x - p.x, e.y - p.y) < p.size) p.gut += this.removeEgg(e);
      }
      const waste = excrete(p);
      if (waste > 0) this.food.addWaste(p.x, p.y, waste);
    }
    if (eaten.size > 0) this.fish = this.fish.filter(f => !eaten.has(f));
  }

  /** Counts an attack or escape for the sex of the target; a target already gone is not counted. */
  private countFor(targetId: number | null, key: 'attacks' | 'escapes'): void {
    const target = this.fish.find(f => f.id === targetId);
    if (target) this.events[target.sex][key]++;
  }

  /**
   * The fish this predator eats now, if any. A striking shallow predator eats only its target;
   * a hungry deep one, lurking or striking, any edible fish at its mouth: that is what an ambush is.
   */
  private meal(p: Predator, eaten: ReadonlySet<Fish>): Fish | undefined {
    const touches = (f: Fish) => !eaten.has(f) && Math.hypot(f.x - p.x, f.y - p.y) < p.size + f.traits.size;
    const near = this.fishGrid.query(p.x, p.y, p.size + MAX_FISH_SIZE);
    if (p.kind === 'shallow') return p.state === 'strike' ? near.find(f => f.id === p.targetId && touches(f)) : undefined;
    const ambush = wantsToHunt(p.hunger) && (p.state === 'lurk' || p.state === 'strike');
    return ambush ? near.find(f => edible(p, f) && touches(f)) : undefined;
  }

  private hatchEggs(): void {
    const waiting: Egg[] = [];
    for (const e of this.eggs) {
      if (this.tick < e.hatchAt) { waiting.push(e); continue; }
      this.fish.push(createFish(e.id, e.x, e.y, e.sex, e.traits, e.genome, e.energy, e.parents));
    }
    this.eggs = waiting;
  }

  private removeDead(): void {
    const alive: Fish[] = [];
    for (const f of this.fish) {
      if (!isDead(f)) { alive.push(f); continue; }
      // A fish can excrete its gut on the tick its energy runs out; then there is nothing to leave.
      const left = f.energy + f.gut;
      if (left > 0) this.food.addBody(f.x, f.y, left, f.traits.size, f.heading);
      this.recordDeath(f, f.energy <= 0 ? 'starved' : 'old');
    }
    this.fish = alive;
  }

  private recordDeath(f: Fish, cause: DeathCause): void {
    this.events[f.sex].lifespansOfDead.push(f.age);
    this.events[f.sex].deaths[cause]++;
    this.lineage.died(f.id);
  }
}
