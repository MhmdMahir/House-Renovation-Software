# House-Renovation-Software: Windows installation and configuration

## Get the repository

Open PowerShell in a parent folder of your choice. If the repository is private, use an authorized GitHub sign-in. For an existing clone, open that folder instead.

```powershell
git clone https://github.com/MhmdMahir/House-Renovation-Software.git
cd House-Renovation-Software
git switch main
```

Install Git, [Node.js](https://nodejs.org/) 22+ and a modern WebGL-capable browser with hardware acceleration. The package lock pins React 19.3.1, Three.js 0.180.0, TypeScript 5.8.3 and Vite 6.4.6. In Windows PowerShell at repository root:
```powershell
node -v
npm -v
npm ci
npm run dev
```
Open the printed local URL (normally http://localhost:5173). Expect the editor and apartment layout. Press Ctrl+C to stop. No .env or database setup is needed. If npm ci fails, verify repository and Node version; do not change the lockfile casually.

To verify a static release:
```powershell
npm run build
npm run preview
```
Expect dist/ with static output. TypeScript is checked by the build. Preview is for local verification, not a production server.

---
Source reviewed: `e57eff259a70` on `main`. Instructions checked against tracked files; installations, live services and tests were not executed for this documentation change.
