import type { Snapshot } from '../protocol';
import { genomeSize } from '../neat/genome';
import { maxEnergy } from '../sim/fish';
import { expressedColor, type Sex } from '../sim/traits';
import { drawBrain } from './brainView';
import { makeCanvas, secs } from './charts';
import { drawFishIcon } from './render';

interface Inspector {
  update(snap: Snapshot): void;
  /** Tell the inspector which fish the UI asked for (null = none). A fish opens the Fish tab; none removes it. */
  setWanted(id: number | null): void;
}

function legend(nodes: string): HTMLElement {
  const el = document.createElement('div');
  el.className = 'legend';
  el.innerHTML =
    'Links: <span style="color:#5ac878">━</span> excites · <span style="color:#e65a5a">━</span> inhibits · thicker = stronger' +
    `<br>Nodes: ${nodes}`;
  return el;
}

const SEXES: Sex[] = ['M', 'F'];

export function mountInspector(root: HTMLElement): Inspector {
  root.innerHTML = `
    <div class="tabs">
      <button data-tab="statsM" class="active">♂ Stats</button><button data-tab="statsF">♀ Stats</button><button data-tab="god">God mode</button><button data-tab="fish" hidden>Fish</button>
    </div>
    ${SEXES.map(sex => `
    <div id="tab-stats${sex}"${sex === 'M' ? '' : ' hidden'}>
      <div class="section">Leader brain</div>
      <div id="leader-info-${sex}" class="msg">No leader yet</div>
      <div id="charts-${sex}"></div>
    </div>`).join('')}
    <div id="tab-god" hidden></div>
    <div id="tab-fish" hidden>
      <div id="fish-msg" class="msg"></div>
      <div id="fish-body" hidden>
        <div id="fish-info"></div>
        <div id="fish-waste"></div>
        <div class="bar"><div id="energy-fill"></div></div>
        <div class="swatches"></div>
        <div id="fish-genes"></div>
      </div>
    </div>`;
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[data-tab]')];
  const tabButton = (name: string) => tabs.find(t => t.dataset.tab === name)!;
  const fishButton = tabButton('fish');
  const godButton = tabButton('god');
  const godTab = root.querySelector<HTMLElement>('#tab-god')!;
  const fishTab = root.querySelector<HTMLElement>('#tab-fish')!;
  const msg = root.querySelector<HTMLElement>('#fish-msg')!;
  const body = root.querySelector<HTMLElement>('#fish-body')!;
  const info = root.querySelector<HTMLElement>('#fish-info')!;
  const wasteInfo = root.querySelector<HTMLElement>('#fish-waste')!;
  const fill = root.querySelector<HTMLElement>('#energy-fill')!;
  const swatches = root.querySelector<HTMLElement>('.swatches')!;
  const genes = root.querySelector<HTMLElement>('#fish-genes')!;

  const fishBrain = makeCanvas(420, 340);
  fishBrain.className = 'brain';
  body.append(fishBrain, legend(
    '<span style="color:#ffdc5a">●</span> positive · <span style="color:#5aaaff">●</span> negative · brighter = stronger',
  ));
  const leaders = Object.fromEntries(SEXES.map(sex => {
    const tab = root.querySelector<HTMLElement>(`#tab-stats${sex}`)!;
    const info = root.querySelector<HTMLElement>(`#leader-info-${sex}`)!;
    const brain = makeCanvas(420, 340);
    brain.className = 'brain';
    info.after(brain, legend('no live values, the leader may be dead'));
    return [sex, { tab, info, brain }];
  })) as Record<Sex, { tab: HTMLElement; info: HTMLElement; brain: HTMLCanvasElement }>;

  const swatchCanvases = [0, 1].map(() => {
    const c = makeCanvas(56, 28);
    const label = document.createElement('div');
    const cell = document.createElement('div');
    cell.append(c, label);
    swatches.append(cell);
    return { c, label, cell };
  });

  /** The last tab but Fish, to return to when the Fish tab closes. */
  let statsButton = tabButton('statsM');
  function open(b: HTMLButtonElement): void {
    if (b !== fishButton) statsButton = b;
    tabs.forEach(t => t.classList.toggle('active', t === b));
    fishTab.hidden = b !== fishButton;
    godTab.hidden = b !== godButton;
    for (const sex of SEXES) leaders[sex].tab.hidden = b !== tabButton(`stats${sex}`);
  }
  tabs.forEach(b => (b.onclick = () => open(b)));

  let wanted: number | null = null;
  /** The wanted fish has appeared in a snapshot, so its absence means it died. */
  let seen = false;

  return {
    setWanted(id) {
      wanted = id;
      seen = false;
      fishButton.hidden = id === null;
      open(id === null ? statsButton : fishButton);
    },
    update(snap) {
      const sel = snap.selected;
      const show = !!sel && sel.id === wanted;
      if (show) seen = true;

      body.hidden = !show;
      msg.hidden = show;
      msg.textContent = seen ? 'Fish died' : '';

      if (show && sel && !fishTab.hidden) {
        const t = sel.traits;
        info.textContent =
          `${sel.sex === 'M' ? '♂ male' : '♀ female'} · age ${secs(sel.age)} · ` +
          `energy ${sel.energy.toFixed(0)} · children ${sel.children}`;
        wasteInfo.textContent = `aged by waste: ${secs(sel.wasteAge)}`;
        fill.style.width = `${Math.min(100, (sel.energy / maxEnergy(t)) * 100)}%`;
        const shown = expressedColor(t, sel.sex);
        [t.colorM, t.colorF].forEach((c, i) => {
          const s = swatchCanvases[i];
          drawFishIcon(s.c, c);
          s.label.textContent = `${i === 0 ? '♂' : '♀'} ${c.pattern}`;
          s.cell.classList.toggle('expressed', c === shown);
        });
        genes.textContent =
          `size ${t.size.toFixed(1)} · depth ${t.depth.toFixed(2)} · fins ${t.finLength.toFixed(2)} · ` +
          `speed ${t.maxSpeed.toFixed(1)} · view ${Math.round((t.viewAngle * 180) / Math.PI)}° / ${Math.round(t.viewRange)} · ` +
          `mate at ${t.mateThreshold.toFixed(0)} · invest ${Math.round(t.investFraction * 100)}% · ` +
          `lifespan ${secs(t.lifespanTicks)} · ` +
          `prefers hue ${Math.round(t.prefHue * 360)}° ${t.prefPattern} · choosiness ${t.choosiness.toFixed(2)}`;
        drawBrain(fishBrain.getContext('2d')!, sel.genome, sel.activations);
      }

      for (const sex of SEXES) {
        const { tab, info, brain } = leaders[sex];
        if (tab.hidden) continue;
        const lead = snap.leaders[sex];
        if (lead) {
          const { hidden, enabledConns } = genomeSize(lead.genome);
          info.textContent = `${lead.living} descendants · ${hidden} hidden · ${enabledConns} links`;
          drawBrain(brain.getContext('2d')!, lead.genome);
        } else {
          info.textContent = 'No leader yet';
        }
      }
    },
  };
}
