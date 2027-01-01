# Colour

One system for every colour in the game, and a page to choose them: `/colours.html`.

## How it works

- **Few paints.** The style has five: steel, brass, leather, linen and ink. Teams, sky and ground are colours of their own.
- **Shades instead of new colours.** A darker steel is `{ of: 'steel', lighter: -0.42 }`, from -1 (black) over 0 (the paint) to 1 (white). Change steel, and the whole armour follows.
- **All shades lean the same way.** Dark ones turn a little towards violet, light ones towards the sun. That one choice ties everything together. It is `leaning` in the style.
- **Paint is not what you see.** Light, tint and view change every colour. The page shows both, and can search backwards: pick what the *screen* should show, and it finds the paint.

Modules: `colour` is the maths, `appearance` knows what the game makes of a paint, `mixer` is the panel, and `colour-desk` puts it next to real knights.

## How to choose

1. **Light and dark first.** Look through "in grey". What matters must still stand out.
2. **Strong colours only on small things.** Teams are strong, the world is calm. If everything shouts, nothing does.
3. **Two or three hues** for the world, next to the teams.
4. **Shadows turn to a cool hue, not to black.** Lights turn warm.
5. **Never colour alone.** Give teams a second sign, such as a pattern or a crest.
6. **Learn from pictures.** Drop a screenshot of a game you like on the panel, and it shows the main colours.

## What the review checks

It judges what the screen shows in the sun, not the paint.

| Rule | Limit | Where the limit comes from |
|---|---|---|
| Everybody can tell teams from each other and from the ground | Difference of 20 | The closest pair in the palette of Okabe and Ito, which was made for all eyes |
| Every team is stronger than the ground | 1 time | Team Fortress 2: calm world, strong small areas |
| Light and dark both occur | Half the way from black to white | People prefer palettes with a clear spread (O'Donovan, 2011). The number is ours |
| Few hues next to the teams | 3 | The same study: 2 or 3 |

A difference of 2 is just visible, and black and white differ by 100. About 8 in 100 men and 1 in 200 women see red and green poorly.

Limits of the review: it does not know how large things are on the screen, and in the shade all colours come closer together.

## Our colours, January 2027

- The six colours of the armour were mixed by hand, but are one steel. As shades they are off by 0.6 to 3.4, and the picture looks the same.
- Three pairs are hard to tell apart for eyes that are weak in red or green: the red team on grass (6.5) and on earth (7), and blue from violet (11.7).
- "Set the teams apart" suggests red `#bd3f00`, which the screen shows as scarlet, and blue `#5889ca`. Gold and violet stay. Not decided.

## What exists, and what we took

| Source | What it says | What we do |
|---|---|---|
| [Oklab](https://bottosson.github.io/posts/oklab/) | Describes colour as lightness, strength and hue, as eyes judge them | All choosing and mixing |
| [Okhsv and the lightness curve](https://bottosson.github.io/posts/colorpicker/) | Makes half lightness look halfway | Our lightness |
| [HyAB](https://colour.readthedocs.io/) | Measures large differences better than older formulas | "Apart" in the review |
| [Viénot and Brettel, compared by DaltonLens](https://daltonlens.org/opensource-cvd-simulation/) | The best ways to show what other eyes see | The list "Seen by", and the review |
| [O'Donovan, Agarwala, Hertzmann](https://www.dgp.toronto.edu/~donovan/color/colorcomp.pdf) | Found no proof that colour wheel rules, such as triads, please people. Few hues and a clear spread of lightness do | No wheel rules. Tested on five flat colours, not on games |
| [Team Fortress 2](https://www.cs.princeton.edu/courses/archive/fall07/cos597B/papers/mitchell-team-fortress.pdf) | Cool shadows instead of black, calm world, strong small areas | Leaning, and two review rules |
| [Game accessibility guidelines](https://gameaccessibilityguidelines.com/ensure-no-essential-information-is-conveyed-by-a-fixed-colour-alone/) | Never colour alone. Players want to choose team colours | Advice above, not built yet |
| [Slynyrd](https://www.slynyrd.com/blog/2018/1/10/pixelblog-1-color-palettes), [RampenSau](https://github.com/meodai/rampensau) | Turn the hue a little with every step of a ramp | Leaning, with one hue for all paints instead of one per ramp |

No library: what we need is under 600 lines, and our own shades have to match our own light.

## Next

- Ground, earth, grass, blood and sparks as paints, so that one change reaches everything.
- The review as a test, once the colours are chosen.
- The direction of the sun in the style. Today `stage`, `figures` and `colour-desk` each know how much sun reaches flat ground.
- Moods, such as morning or winter: another paint box and light, the same game.
