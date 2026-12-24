import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { validateLevel } from "../src/levels.js";
import { MAX_PACK_NAME, PACKS_KEY, createPackStore, packKey, uniquePackName } from "../src/packs.js";
import { listPackGroups, openPackRef, resolvePackRef, stepPackRef } from "../src/pack-switcher.js";
import { toStepOptions, validateRules } from "../src/rules.js";
import { solveLevel } from "../src/solver.js";
import { STARTER_PACKS } from "../src/starter-packs.js";

function fakeStorage(limit = Infinity) {
  const data = new Map();
  return {
    data,
    limit,
    getItem: (k) => data.get(k) ?? null,
    setItem(k, v) {
      const others = [...data].reduce((n, [key, val]) => n + (key === k ? 0 : val.length), 0);
      if (others + v.length > this.limit) throw new Error("QuotaExceededError");
      data.set(k, v);
    },
    removeItem: (k) => data.delete(k),
  };
}

const pack = (name) => ({ rooms: [{ name }] });

describe("saved packs", () => {
  it("adds, opens and saves packs without mixing their contents", () => {
    const storage = fakeStorage();
    const store = createPackStore(storage);
    const a = store.add("A", pack("a"));
    const b = store.add("B", pack("b"));
    store.setActive(a.id);
    store.saveActive(pack("a edited"));
    store.setActive(b.id);
    store.saveActive(pack("b edited"));
    assert.equal(store.read(a.id).rooms[0].name, "a edited");
    assert.equal(store.read(b.id).rooms[0].name, "b edited");
    assert.equal(createPackStore(storage).activeId, b.id); // reopens where you left off
  });

  it("a second tab keeps saving into the pack it has open", () => {
    const storage = fakeStorage();
    const first = createPackStore(storage);
    const a = first.add("A", pack("a"));
    const b = first.add("B", pack("b"));
    first.setActive(a.id);
    const second = createPackStore(storage);
    second.setActive(b.id);
    first.saveActive(pack("from first tab"));
    assert.equal(first.read(a.id).rooms[0].name, "from first tab");
    assert.equal(first.read(b.id).rooms[0].name, "b");
  });

  it("keeps names unique, trimmed and short", () => {
    const store = createPackStore(fakeStorage());
    const a = store.add("  Pivot ", pack("a"));
    const b = store.add("Pivot", pack("b"));
    assert.deepEqual([a.name, b.name], ["Pivot", "Pivot 2"]);
    assert.equal(store.rename(b.id, "Pivot"), "Pivot 2");
    assert.equal(store.rename(b.id, "   "), "Pivot 2"); // blank keeps the old name
    const long = "x".repeat(80);
    const next = uniquePackName([{ name: long.slice(0, MAX_PACK_NAME) }], long);
    assert.equal(next.length, MAX_PACK_NAME);
    assert.ok(next.endsWith(" 2"));
  });

  it("deletes a pack but never the open one", () => {
    const storage = fakeStorage();
    const store = createPackStore(storage);
    const a = store.add("A", pack("a"));
    const b = store.add("B", pack("b"));
    store.setActive(a.id);
    assert.equal(store.remove(a.id), false);
    assert.equal(store.remove(b.id), true);
    assert.deepEqual(store.list().map((p) => p.name), ["A"]);
    assert.equal(storage.data.has(packKey(b.id)), false);
  });

  it("reports full storage and leaves the other packs alone", () => {
    const storage = fakeStorage();
    const store = createPackStore(storage);
    const a = store.add("A", pack("a"));
    store.setActive(a.id);
    storage.limit = 200;
    const big = { rooms: [{ name: "x".repeat(500) }] };
    assert.equal(store.add("Big", big), null);
    assert.equal(store.saveActive(big), false);
    assert.equal(store.read(a.id).rooms[0].name, "a");
    assert.equal(store.list().length, 1);
  });

  it("opens a starter without saving it, and remembers it for next time", () => {
    const storage = fakeStorage();
    const store = createPackStore(storage);
    const a = store.add("A", pack("a"));
    store.setActive(a.id);
    store.setStarter("pivot");
    assert.equal(store.saveActive(pack("starter content")), false);
    assert.equal(store.read(a.id).rooms[0].name, "a");
    assert.equal(store.list().length, 1);
    const reopened = createPackStore(storage);
    assert.deepEqual([reopened.starterId, reopened.activeId], ["pivot", null]);
    reopened.closeStarter();
    assert.deepEqual([reopened.starterId, reopened.activeId], [null, a.id]);
    reopened.setStarter("pivot");
    reopened.setActive(a.id);
    assert.deepEqual([reopened.starterId, reopened.activeId], [null, a.id]);
    assert.equal(createPackStore(storage).starterId, null);
  });

  it("survives a corrupt index", () => {
    const storage = fakeStorage();
    storage.setItem(PACKS_KEY, "{nope");
    const store = createPackStore(storage);
    assert.equal(store.activeId, null);
    assert.deepEqual(store.list(), []);
  });
});

describe("starter packs", () => {
  it("each has its own id, which the editor uses to load and remember it", () => {
    const ids = STARTER_PACKS.map((p) => p.id);
    assert.ok(ids.every((id) => typeof id === "string" && id));
    assert.equal(new Set(ids).size, ids.length);
  });

  for (const { name, pack: starter } of STARTER_PACKS) {
    it(`${name}: valid rules, and every room is solvable`, () => {
      assert.equal(validateRules(starter.rules).valid, true);
      for (const room of starter.rooms) {
        assert.deepEqual(validateLevel(room).errors, [], room.name);
        assert.equal(solveLevel(room, toStepOptions(starter.rules)).status, "solvable", room.name);
      }
    });
  }
});

describe("pack switcher", () => {
  const store = createPackStore(fakeStorage());
  const mine = store.add("Mine", STARTER_PACKS[1].pack);
  const broken = store.add("Broken", { rooms: [{ width: -1 }], rules: null });
  store.setActive(mine.id);

  it("lists saved packs before starters, without unplayable ones", () => {
    const [saved, starters] = listPackGroups(store);
    assert.deepEqual(saved.packs, [{ ref: mine.id, name: "Mine" }]);
    assert.equal(starters.packs.length, STARTER_PACKS.length);
    assert.equal(resolvePackRef(store, broken.id), null);
    assert.equal(resolvePackRef(store, "starter:gone"), null);
    assert.equal(resolvePackRef(store, null), null);
  });

  it("opens the pack a ref names, with its own rooms and rules", () => {
    const starter = STARTER_PACKS[0];
    const next = resolvePackRef(store, `starter:${starter.id}`);
    assert.equal(next.rooms.length, starter.pack.rooms.length);
    assert.equal(next.library.active, starter.id);
    next.open();
    assert.equal(openPackRef(store), `starter:${starter.id}`);
    resolvePackRef(store, mine.id).open();
    assert.equal(openPackRef(store), mine.id);
  });

  it("steps through every pack and goes round at the ends", () => {
    const groups = listPackGroups(store);
    const last = groups.at(-1).packs.at(-1).ref;
    assert.equal(stepPackRef(groups, mine.id, 1), `starter:${STARTER_PACKS[0].id}`);
    assert.equal(stepPackRef(groups, mine.id, -1), last);
    assert.equal(stepPackRef(groups, last, 1), mine.id);
  });
});
