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
