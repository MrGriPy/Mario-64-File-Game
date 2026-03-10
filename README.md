# Mario 64 Elastic Head — Web Remake

This repo contains a minimal Vite + React + TypeScript scaffold and a basic React Three Fiber scene.

Quick start:

1. Install dependencies

```bash
npm install
```

2. Put your models in `public/models/` (e.g. `mario_head.gltf`).

3. Run the dev server

```bash
npm run dev
```

Then open the URL shown by Vite. The scene will load `/models/mario_head.gltf`.

What's included:
- Basic Canvas with `OrbitControls` and GLTF loading
- Placeholder `public/models` and `public/sounds` folders for your assets

 Next steps (planned): all core features implemented in `src/components/ElasticHead.tsx` — drop models and sounds into `public/` and run.

Assets to place in `public/`:
- `public/models/mario_head.gltf`
- `public/models/luigi_head.gltf`
- `public/sounds/bgm_loop.mp3`
- `public/sounds/grab_1.mp3`, `public/sounds/grab_2.mp3`
- `public/sounds/boing.mp3`

Run:
```bash
npm install
npm run dev
```
