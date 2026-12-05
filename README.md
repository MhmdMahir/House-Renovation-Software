# Saujana Gombak apartment web explorer

A browser-based React + TypeScript + Three.js model generated from the resident's corrected plan. No Blender, backend, API keys or model download required at runtime. Three.js is integrated directly (no React Three Fiber dependency needed).

## Windows / VS Code
Install Node.js 22 LTS or a supported newer version, extract this folder, and open a terminal inside it:

```sh
npm install
npm run dev
```
Open the localhost URL printed by Vite. For a production build use `npm run build`, then `npm run preview`.

## Vercel
Push this folder to your own repository, import it into Vercel, select Vite, build command `npm run build`, output directory `dist`. Alternatively run `npx vercel` from the folder after installing dependencies and signing in. Deployment requires your account and publishes the floor plan, so use access protection if you want to keep it private.

## Structure
- `src/layout.json`: editable source mesh records in metres, Z-up. Each object has a centre, size, kind and name. The renderer converts Z-up to Y-up. Original wall definitions and outline are also recorded for reference; editing those metadata fields alone does not regenerate mesh records.
- `src/main.tsx`: renderer, room labels, camera, desktop pointer-lock walking and basic collision checks.
- `src/style.css`: website design.

Approximate geometry, scaled to the stated 920 sq ft; 2.8 m assumed wall height. No furniture or ceiling. Top view is perspective from overhead, not an engineering orthographic projection. Walkthrough requires a desktop mouse and keyboard. Collision handling is basic, not a physics engine. Dependencies need internet access for npm install. The source has not been browser-tested in the creation environment.
