# Arcade Shed

Arcade-style games for a phone or tablet: old ideas, new names, art and levels. No adverts and no network calls
while playing. It is an installable web app (PWA) that works offline.

## Games

- **Smashing Panes**: a bat-and-ball game. Drag anywhere to move the bat and lift your finger to serve. Six windows,
  then round again, faster. Each pane smashed before the ball comes back to the bat is worth more than the last.
  Pale panes with a white edge take two hits. Boxes of fireworks blow up everything round them, and set each other
  off; nothing else breaks grey stone. Eight panes without touching the bat sets the ball on fire for two more. Prizes: three
  balls, a fireball that goes straight through five panes, a bowling machine on the bat (four volleys), a wide bat, a safety net, a slow
  ball or an extra ball. Pop the balloon for its parcel. On a computer, use the mouse, or the arrow keys, Space and Escape.

- **Bale Out**: a goat in the hayloft has the farmer's lunch and is kicking hay bales down the barn. The farmer runs by
  himself and turns round at the ends. Tap to jump, swipe left or right to turn, and swipe up to take the next ladder
  (on a ladder, swipe down to go back). Bales can't hurt him on a ladder. Eggs are points, a pitchfork bursts three
  bales, a turnip keeps the goat busy for six seconds and a pie is an extra life. Pink bales bounce: jump them or run
  underneath. Striped trapdoors sometimes let a bale through. Five barns, then round again, quicker. On a computer, use
  the arrow keys, Space and Escape.

- **Shoo!**: it is the night before the village show, and birds are diving on six prize vegetables. Tap the sky to send
  up a rocket from the nearest crate; its burst scares off every bird it touches, and each one after the first is worth
  more. Thirty rockets a wave. Birds with a stolen rocket set off a second burst, flocks split in three, gulls are fast
  and magpies drop rooks as they cross. Later on some go for the crates. The parcel under the balloon holds four bigger
  rockets, a refill or a scarecrow that saves one vegetable. A vegetable grows back after every third wave.

- **Slugs Away!**: garden pests march down on the lettuces in rows, faster as there are fewer of them. Drag to move; the
  hose never stops. Snails take two hits, and from the third wave beetles break away and fly at you. Flowerpots give
  shelter until the slime and your own water wear them away, and a third of the slime is aimed at you. Hit the golden snail for a twin hose, sprinkler, soapy water that goes through
  three, new pots or a life; the hose prizes last a set number of squirts. Five waves, then round again, faster.

- **Why Did the Chicken?**: help five hens over a busy road and then a stream to their nests. Tap to hop forward, swipe
  to hop any way, or use the arrow keys. Cross the stream on logs and ducks; the golden ducks dive. Each hen has 35
  seconds. Bring a lost chick home or land on corn for a bonus. From the third farm a fox looks into empty nests: its ears
  show first. Four farms, then round again; each is quicker than the last, and every third gives a life.

**Share**, on the game picker, shows a QR code of the app's address for another phone or tablet to scan, a short address
to read out (arcade.derham.me.uk, which forwards to the real one) and, where the device has a share menu, a button to
send the link. The code is kept ready-made in `src/shared/share.ts`, so it works offline.

The music is a loop played by a small synthesiser (`src/shared/music.ts`). Parts join as the level empties and the
combo climbs, and it speeds up. Music and sounds have separate switches on the title and pause screens.

The best score and the sound and music settings are kept on the device. A game under way is not saved if the app is closed.

## Developing

```powershell
npm install
npm run dev        # http://localhost:5173
npm test           # the rules, and robot players that check every level is fair
npm run build      # type-check, then build to dist/
npm run icons      # regenerate the PNG icons from public/icon.svg
```

Each game has a folder in `src/games` with the same files:

- `core.ts`: the rules, with no drawing or touch in them. Speeds, sizes and prizes are the constants at the top.
- `levels.ts`, `barns.ts`, `waves.ts` or `lanes.ts`: the levels, for the games that have fixed ones.
- `scene.ts`: the drawing, with [Phaser](https://phaser.io).
- `game.ts`: joins the rules, drawing, controls and words together.

`src/shared` has what they share: the score line and panels (`shell.ts`), effects, sound, music, touch control and saved
scores. `src/main.ts` is the game picker; each game has its own address, such as `#bales`.

Live at <https://chrisderham.github.io/arcade-shed/>. Every push to `main` is tested, built and published by
`.github/workflows/deploy.yml`.
