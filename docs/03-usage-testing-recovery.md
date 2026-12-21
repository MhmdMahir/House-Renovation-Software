# House-Renovation-Software: Usage, testing, troubleshooting and recovery

1. Open Original house; create a named project in Saved projects.
2. Choose a room, select an object, move/rotate/scale it using the toolbar and adjust the Inspector.
3. Use 2D or 3D and Compare to inspect changes; try Undo and Redo. In Walkthrough use WASD/arrow keys and Esc to exit.
4. Save project, reopen it and restore a checkpoint. Export .saujana.json and import as a separate project.
5. Add a sample material/labour cost in RM and verify room/category totals. Only mark confirmed quotes as verified.

No dedicated test script in package.json. Run npm run build, then manually test scene rendering, editing, save/reload, export/import and cross-origin storage behavior. Never use the model for structural safety decisions.

| Problem | Action |
|---|---|
| Blank viewport | Enable WebGL and graphics acceleration |
| Walkthrough cannot capture pointer | Use full browser tab |
| Missing imported textures | Use GLB or self-contained glTF |
| Missing projects | Reopen same browser profile and site URL |
| Build errors | Use npm ci, verify Node, check TypeScript output |

Before servicing a laptop, export every important project and checkpoint as available; verify import in an isolated browser profile. Browser storage is not backed up by Git. For deployment, run npm ci and npm run build and publish dist/ on a static host, with access controls for a private apartment layout. Do not publish identifying floor plans or assets without consent.

---
Source reviewed: `e57eff259a70` on `main`. Instructions checked against tracked files; installations, live services and tests were not executed for this documentation change.
