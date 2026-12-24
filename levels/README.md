# Levels

This directory holds level data and room authoring notes for **Silentblock**.

## Structured Room Format

Each room is stored as a plain JSON/JS object inside a list of rooms, keeping terrain, sockets, and blocks cleanly separated so multi-attribute tiles (blocks starting on sockets, box-typed sockets, and future v2 tiles/behaviors) need no cryptic character hacks:

```json
{
  "id": "01",
  "width": 5,
  "height": 4,
  "tiles": [
    ["wall", "wall",  "wall",  "wall",  "wall"],
    ["wall", "floor", "floor", "floor", "wall"],
    ["wall", "floor", "floor", "floor", "wall"],
    ["wall", "wall",  "wall",  "wall",  "wall"]
  ],
  "sockets": [
    { "x": 3, "y": 1, "glyph": "hline", "box": "any" }
  ],
  "blocks": [
    { "x": 1, "y": 1, "box": "rounded", "glyph": "dot" },
    { "x": 2, "y": 1, "box": "sharp",   "glyph": "dot" }
  ]
}
```

### Field Notes
- `tiles`: 2D array (`tiles[y][x]`) of terrain types (`"floor"`, `"wall"`, and future `"void"`, `"cracked_wall"`, etc.).
- `sockets`: Array of `{ x, y, glyph, box }` where `box` defaults to `"any"` (dotted glyph only) or can require `"rounded"` / `"sharp"` (subtle rounded or sharp corner outline).
- `blocks`: Array of `{ x, y, box, glyph }` (extensible for future block flags/behaviors).

## Level Editor Integration

`editor.html` edits this format directly—letting you resize grids, paint tiles/sockets/blocks, 1-click playtest, manage a room list, and import/export clean JSON.

## Packs and Rules

The editor's "Export Pack" writes a pack that bundles the rules with the rooms:

```json
{
  "rules": {
    "physics": { "allowChainMerge": false, "sharpSteps": 1, "inheritBox": "moving" },
    "recipes": [
      { "id": "dot-dot-horizontal", "movingGlyph": "dot", "targetGlyph": "dot", "resultGlyph": "hline",
        "axis": "horizontal", "direction": "any", "movingBox": "any", "targetBox": "any",
        "resultBox": "inherit", "symmetric": true }
    ]
  },
  "rooms": [ /* room objects as above */ ]
}
```

- `physics.allowChainMerge`: a block that merged this swipe may merge again.
- `physics.sharpSteps`: tiles a Sharp block moves per swipe (1–4).
- `physics.inheritBox`: merged block takes the `"moving"` or `"target"` block's box (when a recipe's `resultBox` is `"inherit"`).
- Recipe fields are documented in `src/recipes.js`; the ruleset schema lives in `src/rules.js`.

A pack can also hold several **named rulesets** for comparing rule ideas on the same rooms:

```json
{
  "rules": { /* the active ruleset's rules, for readers that only know one ruleset */ },
  "activeRuleset": "dot-shapes",
  "rulesets": [
    { "id": "main", "name": "Main", "rules": { /* ... */ } },
    { "id": "dot-shapes", "name": "Dot shapes", "rules": { /* ... */ } }
  ],
  "rooms": [ /* ... */ ]
}
```

A plain array of rooms still imports (rules are left unchanged). The editor's rules are edited in its **Rules** tab, saved to `localStorage`, and used by playtest, the solver and `index.html?pack=editor`.

## Saved Packs

The editor keeps several named packs in the browser and has one open at a time (the **Pack** button). Edits save into the open pack. From any other pack, saved or starter, you can load it, use only its rules, or add only its rooms. Loading a starter pack saves nothing until you change it.

- `src/packs.js` stores them: an index at `silentblock.editor.packs.v1` and one `silentblock.editor.pack.<id>` key per pack. The open pack is also copied to the older rooms / rules keys, which is what `index.html?pack=editor` reads.
- `src/starter-packs.js` holds the built-in starter packs, one per rule preset.
- `src/book.js` is the book of moves (the designer's glossary); `src/moves.js` detects those moves in a level's solution and checks which ones it can't be solved without. Add a move to both.
- `src/ideas.js` detects the deeper ideas in the book (`IDEA_BOOK`), and `src/book-levels.js` has three rooms for each plus short rooms that are hard to see. They open as the "Book Levels" starter pack.
- `src/challenge.js` scores how hard a level is to *see* (0 to 10) with simulated players who do what looks right. Swipe count is not part of the score. It is an estimate that hasn't been checked against real players yet.
