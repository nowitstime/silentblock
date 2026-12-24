import { normalizeChapters } from "./chapters.js";
import { normalizeLevel, validateLevel } from "./levels.js";
import { createDefaultRules, createRulesetLibrary, splitPack } from "./rules.js";

/**
 * Saved packs: several named rooms-plus-rules experiments kept side by side in
 * the browser, one of them open in the editor at a time.
 *
 * - PACKS_KEY holds the index: `{ active, starter, packs: [{ id, name }] }`.
 *   `starter` is set while an unchanged starter pack is open; nothing of it is saved.
 * - Each pack's content (the `buildPack` object) has its own key, so saving an
 *   edit rewrites one pack and never touches the others.
 *
 * `storage` is anything with localStorage's getItem / setItem / removeItem.
 */
export const PACKS_KEY = "silentblock.editor.packs.v1";
export const MAX_PACK_NAME = 40;
export const FIRST_PACK_NAME = "My pack";

export function packKey(id) {
  return `silentblock.editor.pack.${id}`;
}

function cleanName(name) {
  return String(name ?? "").trim().slice(0, MAX_PACK_NAME).trim();
}

/** A name like "Pivot" (or "Pivot 2", ...) that no entry in `packs` uses yet. */
export function uniquePackName(packs, name) {
  const base = cleanName(name) || "Pack";
  const taken = new Set(packs.map((p) => p.name));
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const suffix = ` ${n}`;
    const candidate = base.slice(0, MAX_PACK_NAME - suffix.length) + suffix;
    if (!taken.has(candidate)) return candidate;
  }
}

/** A pack's ruleset library and rooms, cleaned the same way as an import. */
export function unpack(pack) {
  const { rooms: rawRooms, rules, rulesets, chapters } = splitPack(pack);
  const rooms = rawRooms.map((r, i) => normalizeLevel(r, i)).filter((r) => validateLevel(r).valid);
  return {
    rooms,
    chapters: normalizeChapters(chapters, rooms.length),
    library: rulesets ?? createRulesetLibrary(rules ?? createDefaultRules()),
  };
}

/** localStorage, or null when the browser blocks it: everything still works, it just can't save. */
export function browserStorage() {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

function normalizeIndex(raw) {
  const packs = [];
  for (const entry of Array.isArray(raw?.packs) ? raw.packs : []) {
    if (typeof entry?.id !== "string" || !entry.id || packs.some((p) => p.id === entry.id)) continue;
    packs.push({ id: entry.id, name: uniquePackName(packs, entry.name) });
  }
  const active = packs.some((p) => p.id === raw?.active) ? raw.active : (packs[0]?.id ?? null);
  const starter = typeof raw?.starter === "string" ? raw.starter : null;
  return { active, starter, packs };
}

export function createPackStore(storage) {
  function readJson(key) {
    try {
      return JSON.parse(storage.getItem(key));
    } catch {
      return null;
    }
  }

  function write(key, value) {
    try {
      storage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false; // storage is full or blocked
    }
  }

  // Read fresh each time: another editor tab may have added or removed packs.
  const readIndex = () => normalizeIndex(readJson(PACKS_KEY));

  // The open pack belongs to this tab. The stored value only says what to open next time.
  const opened = readIndex();
  let starterId = opened.starter;
  let activeId = starterId === null ? opened.active : null;

  function freeId(packs) {
    const taken = new Set(packs.map((p) => p.id));
    let n = packs.length + 1;
    while (taken.has(`p${n}`) || readJson(packKey(`p${n}`)) !== null) n++;
    return `p${n}`;
  }

  return {
    /** The open saved pack, or null while a starter is open (or nothing is saved yet). */
    get activeId() {
      return activeId;
    },

    /** The starter pack that is open and unchanged, or null. */
    get starterId() {
      return starterId;
    },

    list: () => readIndex().packs,

    /** A pack's saved content, or null when it is missing or unreadable. */
    read(id) {
      const pack = readJson(packKey(id));
      return pack && Array.isArray(pack.rooms) && pack.rooms.length > 0 ? pack : null;
    },

    /** Save the open pack's content. Returns false when storage refuses. */
    saveActive(pack) {
      return activeId !== null && write(packKey(activeId), pack);
    },

    /** Save `pack` under a free version of `name`. Returns its entry, or null when storage refuses. */
    add(name, pack) {
      const index = readIndex();
      const entry = { id: freeId(index.packs), name: uniquePackName(index.packs, name) };
      if (!write(packKey(entry.id), pack)) return null;
      index.packs.push(entry);
      if (!write(PACKS_KEY, index)) {
        storage.removeItem(packKey(entry.id));
        return null;
      }
      return entry;
    },

    /** Go back to the last saved pack, for when the open starter no longer exists. */
    closeStarter() {
      starterId = null;
      const index = readIndex();
      activeId = index.active;
      write(PACKS_KEY, { ...index, starter: null });
    },

    /** Make a saved pack the open one. */
    setActive(id) {
      const index = readIndex();
      if (!index.packs.some((p) => p.id === id)) return false;
      activeId = id;
      starterId = null;
      write(PACKS_KEY, { ...index, active: id, starter: null });
      return true;
    },

    /** Open a starter pack without saving it. The caller adds it as a pack once it changes. */
    setStarter(id) {
      activeId = null;
      starterId = id;
      write(PACKS_KEY, { ...readIndex(), starter: id });
    },

    /** Returns the name the pack ended up with. */
    rename(id, name) {
      const index = readIndex();
      const entry = index.packs.find((p) => p.id === id);
      if (!entry) return "";
      if (cleanName(name)) {
        entry.name = uniquePackName(index.packs.filter((p) => p !== entry), name);
        write(PACKS_KEY, index);
      }
      return entry.name;
    },

    /** Delete a pack that is not open. */
    remove(id) {
      if (id === activeId) return false;
      const index = readIndex();
      if (!write(PACKS_KEY, { ...index, packs: index.packs.filter((p) => p.id !== id) })) return false;
      storage.removeItem(packKey(id));
      return true;
    },
  };
}
