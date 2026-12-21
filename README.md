# Saujana Studio

Saujana Studio is a browser-based 3D renovation editor for a Pangsapuri
Saujana Gombak apartment in Selangor, Malaysia. It extends the original
apartment explorer into an editable workspace for testing furniture
layouts, finishes, lighting, and architectural changes.

The app includes a read-only Original house model, independent renovation
projects, and an estimator for renovation costs in Malaysian ringgit.

## Requirements

- Node.js 22 or later
- npm
- Git, if you are cloning the repository
- A modern browser with WebGL and graphics acceleration enabled
- A mouse and keyboard for first-person walkthrough

No backend, API keys, or database server are required for local use.

## Quick start

Clone the repository and open the project folder:

```sh
git clone https://github.com/MhmdMahir/House-Renovation-Software.git
cd House-Renovation-Software
```

Select the branch that contains Saujana Studio:

- If the studio has already been merged into `main`, use `git switch main`.
- If the studio is still on its feature branch, use
  `git switch renovation-studio`.

Install the dependencies and start the development server:

```sh
npm ci
npm run dev
```

Open the Local URL printed in the terminal. Vite normally uses
`http://localhost:5173`. Press `Ctrl+C` in the terminal to stop the server.

If you already cloned the repository, switch to the branch with the studio
and run `git pull --ff-only` before starting the app.

## Production build

```sh
npm ci
npm run build
npm run preview
```

`npm run build` runs the TypeScript checks and writes the static site to
`dist/`. `npm run preview` serves that build locally for verification.
For deployment, configure your host to run `npm run build` and publish
`dist/`. Use access controls if the apartment layout should stay private.

## Apartment reference

The starting layout comes from the resident-corrected floor plan and a
walkthrough video. The footprint was scaled to approximately 920 square
feet. Room dimensions, wall heights, opening sizes, material colours,
and furniture positions are estimates and can be refined as measurements
become available.

The baseline includes the living and dining areas, kitchen, utility area,
three bedrooms, two bathrooms, passage, and entrance. The bedroom furniture
in the corrected layout is arranged as follows:

| Room | Modeled furnishings |
| --- | --- |
| Bedroom 1 | Red bed, brown wardrobe, colourful drawers, blue curtain, and patterned rug |
| Bedroom 2 | Cream bed, pale cabinet, blue curtain, and round mat |
| Bedroom 3 | Patterned bed, wardrobe, and curtain |

Unclear items, including the ensuite furnishings and some media equipment,
are omitted. The original walkthrough video stays outside the repository.

## Your first renovation

1. Open **Original house** to inspect the read-only starting arrangement.
2. Return to the current renovation or open **Saved projects** and create
   a new project.
3. Click a room in the left sidebar to centre the camera on it.
4. Select an object in the viewport or in **Scene objects**.
5. Use the editing toolbar or Inspector to change its position, rotation,
   dimensions, colour, or finish.
6. Open **Compare** to see the renovation alongside the original or another
   project from the same camera angle.
7. Click **Save project** to create a named project's restorable checkpoint.

New projects start from the current Original house model. Existing projects
load their saved arrangements, including any changes you made to them.

## Navigation and editing

| Control | What it does |
| --- | --- |
| 3D | Shows the apartment in an editable cutaway view |
| 2D | Shows the orthographic floor plan |
| Drag in 3D | Orbits the model |
| Right-drag | Pans the camera |
| Scroll | Zooms in or out |
| Select | Picks a scene object |
| Move, Rotate, Scale | Shows interactive handles for the selected object |
| Measure | Measures the model distance between two selected points |
| Walkthrough | Opens first-person exploration |
| Reset camera | Returns to the default camera view |

In **Walkthrough**, click **Enter walkthrough** to capture the mouse. Use
the mouse to look around and `WASD` or the arrow keys to move. Press `Esc`
to release the pointer.

Use **Viewport settings** to control the grid, room labels, cutaway walls,
snapping, and gizmo collision checks. Use **Free design** to disable
placement constraints while experimenting.

### Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| V | Select |
| G | Move |
| R | Rotate |
| S | Scale |
| M | Measure |
| Shift + click | Add or remove an object from the selection |
| Ctrl/Cmd + C | Copy selection |
| Ctrl/Cmd + V | Paste |
| Ctrl/Cmd + D | Duplicate selection |
| Ctrl/Cmd + Z | Undo |
| Ctrl/Cmd + Shift + Z | Redo |
| Ctrl/Cmd + S | Save a project checkpoint |
| Delete or Backspace | Delete selected objects |

## Furniture, materials, and construction

- **Inspector** edits names, positions in metres, rotations in degrees,
  dimensions, colours, finishes, textures, visibility, and locks. Use the
  selection tools to group, align, duplicate, replace, or remove objects.
- **Furniture library** and **Object library** add furnishings, decorations,
  and basic shapes. You can also import GLB, self-contained glTF, and OBJ
  geometry.
- **Wall & paint** and **Flooring** change individual surfaces. You can enter
  HEX or RGB colours, upload textures, and adjust tile size and direction.
  Matching finishes can be applied to assigned surfaces in a room or
  throughout the apartment.
- **Architecture** adds walls, floors, openings, doors, windows, decorative
  panels, and ceilings. Select a wall before inserting a door or window.
  The opening is attached to that wall.
- **Lighting** adds fixtures and controls their colour, intensity, and
  temperature. The viewport also supports day and night lighting.

The structural status of modeled walls is unverified. Consult building
management and a qualified engineer before carrying out physical work.

## Projects, comparisons, and backups

- Create, rename, duplicate, and delete projects from **Saved projects**.
- Projects autosave in IndexedDB in the browser. The **Save project** button
  also creates a checkpoint that can be restored from **Saved versions**.
- Use **Compare** to switch between a before-and-after slider and a
  side-by-side view. The comparison source can be Original house or another
  saved project.
- Open **Camera positions and screenshots** to save camera angles, download
  PNG screenshots, or save and restore a room arrangement. Select a room
  first to save a room version.
- Use **Export project** to download a `.saujana.json` backup. Use
  **Import project** to open an export as a separate project.
- Use **Restore original to this project** to reset the active project's
  model to the current baseline. The change can be undone.

Browser data is specific to the browser profile and site URL. Export
important projects before clearing site data or switching computers.

## Cost estimator

Open **Cost estimator** and add an expense. Assign it to a room or the
whole apartment, choose a category, and mark it as material or labour.
Enter the amount in Malaysian ringgit (RM). Mark **Verified quote** when
the amount comes from a confirmed quotation.

The estimator shows totals by room and category, material and labour
subtotals, and separate totals for manual estimates and verified quotes.
All amounts come from user entries.

## Project structure

```text
House-Renovation-Software/
|-- index.html             HTML entry point
|-- package.json           Dependencies and npm scripts
|-- package-lock.json      Reproducible dependency versions
|-- public/                Static assets
|-- src/
|   |-- layout.json        Resident-corrected reference floor plan
|   |-- scene.ts           Editable entities, original model, and libraries
|   |-- meshes.ts          Three.js geometry, materials, and asset loading
|   |-- viewport.ts        Rendering, cameras, selection, and transformations
|   |-- projects.ts        IndexedDB storage and project file validation
|   |-- main.tsx           React workspace and editor state
|   |-- inspector.tsx      Object properties and editing controls
|   |-- panels.tsx         Library, projects, cameras, and budget panels
|   \-- style.css          Workspace styles
\-- README.md
```

The frontend uses React, TypeScript, Vite, and Three.js. Scene entities
have stable IDs and store dimensions, transforms, materials, and room
assignments. The viewport converts those entities into Three.js objects.
Projects and checkpoints are stored separately from the source model.

## Troubleshooting

| Problem | What to try |
| --- | --- |
| The old bedrooms still appear | Pull the latest studio changes and open **Original house**. Existing projects retain their saved layouts. |
| The viewport says WebGL is unavailable | Enable graphics acceleration in your browser, restart it, and reopen the app. |
| Walkthrough will not capture the mouse | Open the app in a regular desktop browser tab and click **Enter walkthrough**. |
| An imported glTF model has missing assets | Export a GLB or embed the glTF textures and buffers in the file. Compressed assets may require conversion. |
| Projects are missing after a browser change | Open the original browser profile and site URL, export the projects, then import them in the new browser. |
| The build fails after switching branches | Verify your Node.js version, run `npm ci`, and try `npm run build` again. |

## Current limitations

- The apartment is an estimated reconstruction. A measured plan and wider
  reference photos would improve accuracy.
- Geometry editing uses components and basic shapes. Automatic room
  merging, editable mesh vertices, and CAD export are pending.
- Optional collision checks use bounding boxes and apply to gizmo edits.
- OBJ imports support geometry. External material sidecar files and some
  compressed glTF models require conversion before import.
- Projects are browser-local. Use JSON exports for backup and transfer
  between browsers or devices.

## Beginner documentation

- [Project overview and architecture](docs/01-project-overview.md)
- [Windows installation and configuration](docs/02-installation-guide.md)
- [Usage, testing, troubleshooting and recovery](docs/03-usage-testing-recovery.md)
