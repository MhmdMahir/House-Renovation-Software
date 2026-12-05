# Saujana Studio

A browser-based renovation editor for the Pangsapuri Saujana Gombak apartment. It extends the original React, TypeScript, Vite and Three.js explorer and keeps the resident-corrected plan as its geometry source.

## Run locally

Use Node.js 22 or later.

```sh
npm ci
npm run dev
```

For a production build, run `npm run build` and then `npm run preview`. The static build is in `dist/`. Host it behind access controls if the apartment layout should stay private.

## Apartment reference

The model uses the repository's scaled footprint of roughly 920 sq ft and the supplied walkthrough. Floor area, wall dimensions, heights, material colours and furniture dimensions are estimates. Room-to-plan assignments and placements also remain approximate. The read-only original records only furniture that could be distinguished in the footage. The ensuite furnishings, indistinct media equipment and other obscured objects are omitted. The walkthrough stays outside the repository.

The visible starting arrangement includes the sage living-room sofa, curtains, rugs, fan, dining furniture, bicycle, three bedrooms with different beds and storage, kitchen cabinetry and sink, refrigerator, top-load washer and the visible common-bath fixtures.

## Editing

- Use the left navigation to focus the camera on a room. Orbit, zoom and pan in 3D, or switch to the orthographic 2D floor plan. Desktop walkthrough uses pointer lock, a mouse and WASD or arrow keys.
- Select objects in the view or the scene list. Move, rotate and resize using gizmos or the numeric inspector. Shift selects multiple objects. The inspector can group, align, hide, lock, duplicate, replace and delete. Edit shortcuts include V, G, R, S and M, Ctrl or Command + C/V/D, and Ctrl or Command + Z.
- The libraries add furniture, basic shapes, floors, walls, openings, panels, ceilings and lights. Select a wall before inserting an opening so the editor can cut the parent wall. Architecture is editable model geometry with unverified structural status.
- Walls and floors support colour, material finish and generated or uploaded textures. Paint may be applied to an individual wall, a room's assigned surfaces or matching surfaces throughout the apartment. Light fixtures support intensity and temperature.
- Compare the active design with the original or another project at the same camera angle. Save a checkpoint to restore later, save camera and room versions, export PNG screenshots and import or export project JSON. Projects, checkpoints and budgets are stored in this browser using IndexedDB. Export projects to move them to another browser or device.
- Enter Malaysian ringgit costs by room and category. Mark confirmed quotations separately from manual estimates.

## Implementation

- `src/layout.json` contains the original resident-corrected reference and dimensions in metres.
- `src/scene.ts` converts the plan from Z-up to Y-up, constructs editable wall runs and openings, and defines the walkthrough-based objects and library.
- `src/meshes.ts` renders the furniture, surfaces, openings, textures and imported models.
- `src/viewport.ts` manages the Three.js scene, navigation, selection, transform handles, measurements and comparison.
- `src/projects.ts` validates the portable JSON format and stores projects in IndexedDB. The React workspace and panels live in `src/main.tsx`, `src/inspector.tsx` and `src/panels.tsx`.

## Pending work

- Refine the original against measured plans and wider room photos where those become available.
- Add automatic room boundary detection and merging, editable vertices, parametric joinery and CAD drawing export. Current geometry editing uses positioned components, wall openings and basic shapes.
- Improve surface alignment and use shape-level collisions in place of the current bounding-box checks. The optional placement checks apply to gizmo edits. Walkthrough uses the modeled wall and window bounds and requires a desktop pointer and keyboard.
- Add multi-device project sync and richer daylight visualization. Local import supports ordinary GLB, self-contained glTF, and OBJ geometry. Some compressed glTF assets and OBJ material sidecar files require conversion before import.
