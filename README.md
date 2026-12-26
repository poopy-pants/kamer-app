<p align="center"><img src="docs/icon.png" alt="Kamer icon" width="128" height="128" /></p>
<h1 align="center">Kamer</h1>
<p align="center"><b>Draw your room, put your furniture in it, and see if it fits.</b><br/>For macOS, Windows and Linux. No accounts, and your plans stay on your computer.</p>
<p align="center"><a href="https://github.com/poopy-pants/kamer-app/releases/latest"><b>⬇ Download for macOS, Windows or Linux</b></a></p>
<p align="center"><img src="docs/plan.png" alt="A flat drawn in Kamer, with furniture and wall sizes" width="900" /></p>

## What it does

- **Rooms to your exact sizes.** Start with a rectangle or an L, or draw wall by wall: type a length, press Tab, type the angle of the corner, press Enter. Sizes are measured inside the room, the way you'd hold a tape measure.
- **About 200 pieces of furniture** at everyday sizes, including South African bed sizes. Drag them in, then change any size, colour or name.
- **Make your own** from a width, depth and height. It's kept in My furniture for next time.
- **Will it fit?** Anything that overlaps, goes into a wall or blocks a door turns red, and Kamer says by how much. Click an item to see the space around it, or type the gap you want.
- **Trace a photo.** Lay a photo of a floor plan under your drawing, drag along one wall you know the length of, and draw over it. It can lie on the floor in 3D too.
- **Right-click anything** for what you can do with it, like sending one piece under another. Alt+drag makes a copy.
- **Curved walls.** Choose a wall and drag the round handle beside it, up to a semicircle. Doors and windows go on curved walls too, and there's a round room to start from.
- **Sixteen floors:** planks, herringbone, parquet, laminate, tiles, marble, terrazzo, concrete, carpet and more, in any colour, with tile size, grout and direction.
- **Stairs** in seven styles: straight, with a landing, L, U, winding, spiral and curved. Each side can be open, a railing, or a wall up to the ceiling. Set the steps, and Kamer says how high and deep each step is.
- **More than one floor.** Up to four. The floor below shows faintly while you draw, and stairs cut their own opening.
- **Three modes.** Everything, Structure (the furniture shows faintly, and turns red where a wall hits it) or Furniture (the building can’t be moved). Only the tools you need are shown.
- **Room to use things.** Kamer says when something fits but there’s too little space to open it, sit down or get into bed.
- **Furniture list** with sizes, by room, to copy or save for a spreadsheet.
- **Tables with chairs.** Dining, patio and bar tables come with their chairs round them, as one group. Change how many in the side panel, or switch it off above the tables in the list.
- **Layouts.** Try the same rooms with different furniture. X flips between two, ⌥1 to 9 picks one, the Layouts menu has them all, and Y puts up to four side by side, on the plan or in 3D.
- **Kitchens.** Under Kitchen in the furniture list: pick a wall and Kamer fills it exactly, round the corners too. Click any unit to change it for a sink, a stove, a dishwasher and so on.
- **Outside.** Driveways, lawns, paving, flower beds and pools, with edging and rounded corners, and trees, hedges and fences to go with them.
- **A patio with steps** down to the garden, level with the house or at a height of its own.
- **Same thing, another size.** Pick a TV, a sofa or a sink and choose another one like it in the side panel.
- **Name parts of an open room**, each with its own floor if you like.
- **Inside, outer and boundary walls.** Two clicks draw one wall, and it can end anywhere.
- **A calculator** that understands lengths (`3.2m + 45cm`), with a history.
- **Compare layouts** side by side. The layout button sits beside the floor buttons (G, 1, 2).
- **Pick a room** by its name, or by double-clicking its floor. A single click only lets go of what was selected.
- **Curtains and blinds** on any window: cloth, sheer, roller or venetian, as far open as you like.
- **Furniture by room.** Sort the list by type or by room. Name a room and Kamer suggests what goes in it, in English or Afrikaans.
- **Colours** for walls, single walls, doors, window frames and the outside of the house.
- **Print to scale.** Save a PDF at 1:50, 1:100 and so on, for A4, A3 or A2.
- **Layouts.** Try different arrangements of the same room and switch between them.
- **3D.** Look from above, or walk through the house at eye height, up the stairs too.
- **Doors, windows, a tape measure,** a magnet that pulls furniture flush to walls, undo, and export to PNG or SVG.
- **Drag any number** left or right to change it, or click it to type.
- Centimetres, metres, millimetres, or feet and inches. You can type any of them at any time: `3.2m`, `320`, `10'6"`.

| From above | Walking inside |
| --- | --- |
| <img src="docs/3d.png" alt="The flat in 3D" /> | <img src="docs/walk.png" alt="Standing in the lounge" /> |

## Install

Get the [latest release](https://github.com/poopy-pants/kamer-app/releases/latest): `.dmg` for Mac, `.msi` or `.exe` for Windows, `.AppImage`, `.deb` or `.rpm` for Linux.

**The first time on a Mac,** it won't open because Kamer isn't registered with Apple. Drag it to Applications, open it, click **Done**, then go to **System Settings → Privacy & Security**, scroll down and click **Open Anyway**.

## Keyboard

Press `?` in Kamer for the full list, undo and copy included.

`F` furniture in or out · `I` side panel in or out · Backspace deletes what's chosen, a room or a whole floor included · `P` trace a photo · Page Up/Down change floor · `V` select · `R` room · `W` walls · `D` door · `N` window · `T` measure · `Q`/`E` turn 90° · `[`/`]` turn 15° · `B` back against the wall · arrows move 1 cm (Shift: 10 cm) · `M` magnet · `L` lock walls · `3` plan or 3D · `0` show everything · hold Shift while turning for 15° steps, or while moving to ignore snapping

## For developers

Tauri 2 (Rust), React, TypeScript and three.js.

```sh
npm install
npm run tauri dev     # run the app
npm test              # check the geometry and fit rules
npm run app           # Mac: build the newest version and put it in Applications
npm run dmg           # Mac: a DMG to pass on
npm run tauri build   # an installer for this computer (needs the signing key)
npm run release       # new version: GitHub builds all three platforms
```

Releases are signed, so installed copies only accept updates that really come from here. The key isn’t in this repository; GitHub Actions reads it from the `TAURI_SIGNING_PRIVATE_KEY` secret.

## Licence

MIT
