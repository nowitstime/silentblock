# Tests

This directory is reserved for automated deterministic logic tests once v1 coding begins.

## Planned Test Coverage

- **Movement & Front-to-Back Resolution:** Leading-edge ordering across all four swipe directions (`up`, `down`, `left`, `right`).
- **Mixed-Speed Collisions:** 1-stepper ahead of slider vs. slider ahead of 1-stepper.
- **Box Inheritance:** Merged block inherits the moving block's outer box physics.
- **Chain Merge Guard:** `allowChainMerge: false` (`mergedThisTurn`) prevents double merges on a single swipe.
- **Configurable Recipes:** Directional glyph merges and invalid collision blocking.
- **Win & Undo Integrity:** Exact rest-on-socket detection, multi-socket clears, and snapshot-based unlimited undo/reset.
- **Level Solvability:** Optional BFS/state-space checks verifying drafted ASCII rooms are solvable.

## Running Tests

No external dependencies required—Node 20+ includes a built-in test runner:

```bash
node --test
```
