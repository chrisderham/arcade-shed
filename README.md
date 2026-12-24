# Arcade Shed

Arcade-style games for a phone, tablet or laptop: old ideas, new names, art and levels. No adverts and no network calls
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
- **Slugs Away!**: garden pests march down on the lettuces in rows, faster as there are fewer of them. Drag to move and
  squirt; the hose stops when you lift off. With a mouse, hold the button or Space to squirt. Snails take two hits, and from the third wave beetles break away and fly at you. Flowerpots give
  shelter until the slime and your own water wear them away, and a third of the slime is aimed at you. Hit the golden snail for a twin hose, sprinkler, soapy water that goes through
  three, new pots or a life; the hose prizes last a set number of squirts, or to the end of the wave. Five waves, then round again, faster.
- **Why Did the Chicken?**: help five hens over a busy road and then a stream to their nests. Tap to hop forward, swipe
  to hop any way, or use the arrow keys. Cross the stream on logs and ducks; the golden ducks dive. Each hen has 35
  seconds. Bring a lost chick home or land on corn for a bonus. From the third farm a fox looks into empty nests: its ears
  show first. Four farms, then round again; each is quicker than the last, and every third gives a life.
- **Cloudbuster**: rain is forecast for the fête, so take the crop duster up and spray the clouds until they break into
  smaller ones and vanish. The plane drifts, and what leaves one side of the sky comes back on the other. From the third
  wave some clouds are dark, and the little dark ones throw lightning, glowing first. A rival in a red plane crosses now
  and then: hit it for a parcel with twelve wide sprays, or an umbrella that saves you once. Turn, thrust and spray with
  the buttons, or the arrow keys and Space.
- **Up the Beanstalk**: a hen bounces from leaf to leaf up a beanstalk with no top. Drag, move the mouse or use the arrow
  keys to steer; the bouncing looks after itself. Yellow leaves wilt after one bounce (and grow back), blue-green ones
  drift, and brown ones give way. A pink bud is springy. Land on a crow to bounce off it, but don't bump into one. Three
  lives; leaves get smaller and further apart up to about 1,400 feet. There is always a way up, which the tests check.
- **Soft Landing**: set a hot-air balloon down gently on every striped strip, among trees, barns, churches, pylons and
  their wires. The burner lifts, little fans push left and right, and the wind blows differently at each height, which
  the wisps show. Gas is limited, though each landing gives some back. Narrower strips score more, and so does touching
  down like a feather. Eight places, then round again with narrower strips, gustier wind and less gas. Buttons on a
  phone; the arrow keys, or Space for the burner, on a laptop.
- **Village Fête**: pinball on the green. Touch the left or right side of the screen for that flipper (or the arrow keys, or
  Z and /); hold and let go to launch, further back for faster. Knock the coconuts, sell three cakes and hook the ducks in
  the pond, then drop the ball in the tombola to finish the round. The tombola gives a small prize at any other time. Three
  balls, each with twelve seconds in which a lost one comes back; every second round gives another.
- **Mind the Mushrooms**: lines of ants wind down through the mushrooms to your picnic. Drag to move the squirrel any way
  about the clearing (or use the mouse or arrow keys); the acorns throw themselves. An ant that is hit turns into a
  mushroom, and the line splits there. A wasp eats the mushrooms round you, a toad turns them into toadstools that send the
  ants running straight down, and puffballs plant more. Waves get longer and quicker, and every 12,000 points gives a life.
- **Turnip for the Books**: two farmers take turns to lob vegetables over a hill. Pull back anywhere and let go (or arrow
  keys and Space); dots show the first part of the path, the wind does the rest, and every bang leaves a hole. Turnips never
  run out. For each duel there are also two carrots, which dig before they go off, a pod of peas that bursts into five, and
  one pumpkin with a very big bang. Play the computer, which aims better every round, or pass the phone between two players.
- **While the Cat’s Away**: a mouse gathers every crumb in four rooms of the farmhouse while four cats, each with its own
  habits, try to catch it. Swipe or use the arrow keys; a turn is remembered until there is somewhere to make it. A cheese
  makes the cats bolt for a few seconds, less each room, and the mouse holes at the sides are too small for them. The
  rooms are in `src/games/cats/rooms.ts`, with no dead ends.
- **Pop Goes the Pumpkin**: leave a pumpkin in a walled garden, get round a corner, and it goes pop in a cross, clearing
  crates and pests. See off every pest, find the gate under a crate and leave. Arrow keys and Space, or the buttons on a
  touch screen. Prizes in the crates give another pumpkin, a bigger pop or quicker boots, up to a limit, and you lose a
  little of each with a life. The nine gardens are in `src/games/pumpkins/gardens.ts`.
- **Pig in a Hurry**: a pig runs and jumps across nine stretches of farm to the truffles, over geese, wasps, brambles,
  hay carts, rotten planks and springy mattresses, and faster through mud. Arrow keys and Space, or the buttons on a touch
  screen; hold jump to go higher. The stretches are in `src/games/pig/levels.ts`, and a test plans a way through every one,
  so a stretch that can’t be finished fails the tests.

The picker puts the games that suit the device first, and labels those that are best on a phone or a laptop.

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
- A file such as `levels.ts`, `barns.ts` or `rooms.ts`: the levels, for the games that have fixed ones.
- `scene.ts`: the drawing, with [Phaser](https://phaser.io).
- `game.ts`: joins the rules, drawing, controls and words together.

`src/shared` has what they share: the score line and panels (`shell.ts`), effects, sound, music, touch control, thumb buttons (`pad.ts`) and saved
scores. `src/main.ts` is the game picker; each game has its own address, such as `#bales`.

Live at <https://chrisderham.github.io/arcade-shed/>. Every push to `main` is tested, built and published by
`.github/workflows/deploy.yml`.
