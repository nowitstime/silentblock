# Levels

This directory holds ASCII room drafts, level-authoring notes, and puzzle progression ideas for **Silentblock**.

## ASCII Level Spec (`[?]` Open)

Before authoring the first room sequence (`01`, `02`, `03`...), finalize the ASCII representation in [`docs/GDD.md`](../docs/GDD.md)—specifically how to represent **multi-attribute tiles** such as a block starting on top of a floor socket.

### Candidate Conventions to Choose From

1. **Two-Layer ASCII Grid** *(floor/sockets layer + blocks layer)*
   - Cleanly separates static terrain (`#` wall, `.` floor, `o`/`-`/`|`/`+` sockets) from starting blocks (`r.` rounded dot, `s-` sharp H-line, etc.), making blocks-on-sockets trivial to author and easy to extend for v2 tiles (voids, cracked walls).
2. **Single-Grid Legend + Metadata Overrides**
   - Uses one character per tile for the common case, with an optional list of coordinate overrides for rare stacked tiles (e.g., `sockets: [[1, 2, "dot"]]`).

Once finalized, record the legend in `docs/GDD.md` and begin adding room files here.
