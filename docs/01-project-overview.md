# House-Renovation-Software: Project overview and architecture

Saujana Studio is a browser-based 3D renovation editor for an approximate 920-square-foot apartment. The read-only original can be compared with independent editable projects. Change furniture, finishes, lighting, walls and room arrangements; track user-entered costs in RM. The modeled floor plan is not a certified survey, and structural changes are not validated by the software.

| Path | Responsibility |
|---|---|
| src/layout.json | Baseline apartment model |
| src/scene.ts | Editable entities and libraries |
| src/meshes.ts | Three.js geometry/materials/assets |
| src/viewport.ts | Viewport/cameras and selection |
| src/projects.ts | IndexedDB projects/checkpoints and import validation |
| src/main.tsx | React workspace and editor state |
| src/inspector.tsx | Object property controls |
| src/panels.tsx | Libraries, saved projects, camera and costs |
| src/style.css | UI styling |

React state → scene entities → Three.js rendering. Projects are stored locally by browser origin in IndexedDB; no backend/database server/API key. Import/export .saujana.json for portability. The original model and saved projects are separate.

---
Source reviewed: `e57eff259a70` on `main`. Instructions checked against tracked files; installations, live services and tests were not executed for this documentation change.
