import { unpack } from "./packs.js";
import { STARTER_PACKS } from "./starter-packs.js";

/**
 * Switching packs while playing, shared by the editor's playtest and the game page.
 *
 * A pack is named by a ref: a saved pack's id ("p2"), or "starter:pairs" for a
 * starter pack. The game also uses refs in its address (?pack=p2).
 */
const STARTER_PREFIX = "starter:";

/** The ref of the pack `store` has open, or null when there is none. */
export function openPackRef(store) {
  return store.starterId === null ? store.activeId : STARTER_PREFIX + store.starterId;
}

/** `{ name, rooms, chapters, library, open }` for a ref, or null when it can't be played. */
export function resolvePackRef(store, ref) {
  if (ref?.startsWith(STARTER_PREFIX)) {
    const starter = STARTER_PACKS.find((p) => STARTER_PREFIX + p.id === ref);
    return starter
      ? { name: starter.name, ...unpack(starter.pack), open: () => store.setStarter(starter.id) }
      : null;
  }
  const entry = store.list().find((p) => p.id === ref);
  const saved = entry && store.read(entry.id);
  const content = saved && unpack(saved);
  return content?.rooms.length > 0
    ? { name: entry.name, ...content, open: () => store.setActive(entry.id) }
    : null;
}

/** Every playable pack as `[{ label, packs: [{ ref, name }] }]`, leaving out empty groups. */
export function listPackGroups(store) {
  const saved = store.list().filter((p) => resolvePackRef(store, p.id));
  return [
    { label: "Saved packs", packs: saved.map(({ id, name }) => ({ ref: id, name })) },
    { label: "Starter packs", packs: STARTER_PACKS.map(({ id, name }) => ({ ref: STARTER_PREFIX + id, name })) },
  ].filter((group) => group.packs.length > 0);
}

/** The ref `delta` places after `current`, going round at the ends. */
export function stepPackRef(groups, current, delta) {
  const refs = groups.flatMap((group) => group.packs.map((p) => p.ref));
  const at = refs.indexOf(current);
  if (at < 0) return refs[0];
  return refs[(at + delta + refs.length) % refs.length];
}

/**
 * Fill `element` with a pack menu between previous / next buttons. `[` and `]`
 * step through the packs too, while `isEnabled()`.
 */
export function createPackSwitcher(element, { getGroups, getCurrent, onSwitch, isEnabled = () => true }) {
  const select = document.createElement("select");
  select.className = "pack-switcher-select";
  select.title = "Switch pack ([ and ])";
  select.setAttribute("aria-label", "Pack");

  function refresh() {
    select.replaceChildren(
      ...getGroups().map(({ label, packs }) => {
        const group = document.createElement("optgroup");
        group.label = label;
        group.append(...packs.map(({ ref, name }) => new Option(name, ref)));
        return group;
      }),
    );
    select.value = getCurrent();
  }

  function switchTo(ref) {
    onSwitch(ref);
    refresh();
  }

  const step = (delta) => switchTo(stepPackRef(getGroups(), getCurrent(), delta));

  function stepButton(label, text, delta) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pack-switcher-step";
    btn.textContent = text;
    btn.title = label;
    btn.setAttribute("aria-label", label);
    btn.addEventListener("click", () => step(delta));
    return btn;
  }

  select.addEventListener("change", () => {
    select.blur(); // give the arrow keys back to the board
    switchTo(select.value);
  });
  window.addEventListener("keydown", (e) => {
    if ((e.key !== "[" && e.key !== "]") || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select")) return;
    if (isEnabled()) step(e.key === "[" ? -1 : 1);
  });
  // Packs saved, renamed or deleted in another tab
  window.addEventListener("storage", refresh);

  element.classList.add("pack-switcher");
  element.replaceChildren(stepButton("Previous pack", "\u2039", -1), select, stepButton("Next pack", "\u203a", 1));
  refresh();
  return { refresh };
}
