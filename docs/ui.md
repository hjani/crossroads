# User Interface

## Scope

- The controls around the view: panels made of DOM elements, placed over the
  canvas.
- Which tool is active, because the user picks it on one of these panels.
- Only DOM elements belong here. Anything drawn in the scene is described
  elsewhere, even if it looks like user interface:
  - the network: `docs/rendering.md`
  - previews of an edit, and highlights of a selection: `docs/tools.md`.
- This layer is never called an "overlay", because `Tool.overlay` already
  means something else: the geometry a tool draws in the scene.
- What a tool does once it is active is described in `docs/tools.md`.
  - A tool can still have a panel here. This layer defines the panel, and the
    tool uses it.

## What the panels have in common

- All panels look the same, from one shared stylesheet. So there is one place
  to change how a panel looks.
- The canvas always fills the whole window. It isn't resized or moved to make
  room for a panel.
  - A panel covers a part of the view, but converting between screen and
    ground positions doesn't have to know about it.
- A panel that belongs to a tool is created and removed together with the
  tool.
  - A tool is created when the user picks it and disposed when they pick
    another, which is exactly how long its panel is needed. So nothing has to
    keep track of whether the panel is shown.

## Tool palette

- A panel at the top left with one button per tool. It is always there.
- Clicking a button makes that tool active and marks the button, so the user
  always sees which tool is in use.
- Clicking the button of the active tool does nothing.
  - Otherwise the tool would be started again, and the edit in progress would
    be lost.
- A tool that is planned but not built yet can have a button too. The button
  is shown as unavailable and can't be clicked.
  - It shows early what the program will be able to do. A button that looked
    normal but did nothing would be misleading.
- The palette is the only thing that switches tools, and it also picks the
  tool that is active at startup.
  - So the active tool is always the one that the palette shows.

## Inspect panel

- A panel at the top right. It is there while the Inspect tool is active.
- It describes what is selected: a title that names it, then rows with a label
  and a value.
- When nothing is selected, the panel stays and says so in one line.
  - Otherwise it would appear and disappear as the user clicks around, and
    before the first selection nothing would show that the tool has a panel.
- The panel has a fixed width, and all digits in it are equally wide.
  - Otherwise the panel and the digits would move whenever a value changes.
- The panel only knows a title and rows of text. The tool decides what to
  measure and how to name it.
  - So the panel doesn't have to know what a section or a node is.

## Section settings

- A panel at the top center. It is there while a tool that builds sections is
  active.
- It sets the road that the tool builds: one lane or two lanes in each
  direction.
- All of these tools share the same settings, so the choice stays when the user
  switches between them.

## View settings

- A panel at the bottom left. It is always there.
- It sets what is displayed and how, for example whether the lanes are shown.
  It never changes the network.

## Input

- A click on a panel is never also a click in the world.
  - In the DOM, the panel is next to the canvas and not inside it, so the
    canvas doesn't get the panel's mouse events. Neither of them has to check
    whether a click was meant for the other.
- The keyboard is different, because the keys of the camera and the tools are
  listened to on the whole window.
  - A control that was clicked normally keeps the focus, and then reacts to
    keys too: Space or Enter presses a button again, and Space toggles a
    checkbox.
  - So every control gives up the focus right after the click. This way the
    keys do the same after a click on a panel as after a click on the canvas.

## Relationship to other modules

- The panels are in `src/ui/`. They know nothing of Three.js or the tools.
  - An entry of the palette is only an id, a label, and a function to run when
    it is clicked.
  - The section settings panel is an exception: it knows the road profiles that
    it offers, and the settings that it shares with the tools.
- `main.ts` connects the panels to the rest of the program, because it is the
  one place that knows every layer.
- Each panel imports its own stylesheet, which is next to it in the same
  folder. Vite adds it to the page. `index.html` contains only the styles of
  the page itself.
