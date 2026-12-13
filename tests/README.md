# Tests

Automated deterministic logic tests built on Node 20's native `node --test` runner (zero external dependencies).

## Suites

- `recipes.test.js` — Starter directional merges, blocked collisions, and specificity priority across axis, direction, order sensitivity, and box constraints.
- `engine.test.js` — Full-slide vs. 1-step physics, front-to-back mixed-speed collisions, moving-block box inheritance, 4-in-a-row slider (2 pairs) vs. 1-stepper (1 merge) resolution, `allowChainMerge` toggle, open & box-required sockets, leftover blocks allowed on win, no-op swipe handling, and deadlock detection.
- `solver.test.js` — BFS optimal move counts, solution replay verification, unsolvable/already-solved/no-socket/limit-reached cases.
- `levels.test.js` — Schema validation and BFS solvability verification for every room in `DEFAULT_LEVELS`.

## Running Tests

```bash
node --test
```
