# When the Mountain Calls — ASCII Roguelike

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/bal-mond/mountain-calls-20261212/rank.svg)
![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/bal-mond/mountain-calls-20261212/reward.svg)

An original desktop-browser roguelike drawn in colored ASCII. One `@` adventurer crosses a seeded mountain pass of **nine connected regions** on keyboard turns. Each seed sets exactly one quest — recover the Sun Relic, break the summit curse, or drive out the Summit Beast — a clue cairn always tells the truth, gear found in the pass answers each region's danger, and the pass changes behind you for the return journey west. Death ends the run and reports its outcome.

## Play

```sh
node serve.ts
```

Then open http://localhost:8080. Type a seed, press Enter. Move WASD/arrows, QEZC diagonals, Shift+move sprint, `.` wait, `1/2/3` stance, `F`+direction shove, `B` bait, `T`+direction stone, `H` herb, `R` ration, `O` oil, `G` interact, `I` gear panel, `?` help.

Telegraphed enemy intents, red danger tiles pricing incoming damage, a turn-forecast panel pricing wait/step/shove/bait/cover/brace/flee, stances, gear weight/durability/synergies, terrain (ice, scree, wind, thin air, darkness, avalanche). Original code and ASCII art by bal-mond, no external assets, MIT licensed.
