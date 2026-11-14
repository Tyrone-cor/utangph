# UntangPH web

React + TypeScript + Tailwind CSS, built with Vite. Run commands from the repository root:

```powershell
npm install
npm run dev:web
```

The app runs on port 5173. Copy `.env.example` to `.env` here to customize `VITE_API_URL`.
Start the Laravel API and queue worker first. See [full stack setup](../../docs/full-stack-setup.md).

Sign-in, registration, reset-password forms, verification actions, and account refresh use the
real API. Sessions stay in memory; reloading requires sign-in. Serve the production `dist`
directory with an SPA fallback to `index.html`, including for `/reset-password` email links.

`npm run build:web` type-checks and builds the app. `npm run check` checks all client packages.
