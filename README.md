RUST MAGIC CALCULATOR — Data Files

- Added sample data file: `data/items.json` which captures the Riftbloom plant and its harvest drops.

What to do next
- Place your PNG images into `public/images/` using the exact filenames referenced in `data/items.json` (e.g. `RIFTBLOOM.png`, `RIFTBLOOM SEED.png`, `RUSTY DUST.png`, `SHIFTING FIBERS.png`).
- If you have more items or crafting recipes, add them to `data/items.json` or provide a JSON/CSV and I'll import them.

Example recipe entry (for recipes.json):
```
{
  "id": "some_item",
  "name": "Some Item",
  "components": [ { "id": "rusty_dust", "count": 3 }, { "id": "riftbloom_seed", "count": 2 } ],
  "time_seconds": 30,
  "output_count": 1,
  "image": "public/images/SOME_ITEM.png"
}
```

Next steps I can do for you:
- Scaffold a React+Vite app and wire this data into a simple calculator UI (say "scaffold").
- Add more items/recipes from files you upload.
