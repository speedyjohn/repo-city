# Repo City

Paste a link to a GitHub repository and see it as a 3D city at night. Folders are districts, files are buildings. You can scrub through the history and watch the city grow.

![FastAPI growing over time](docs/timelapse.gif)

Try it: https://repo-city-chi.vercel.app (the interface is in Russian)

## How to read it

- **Height** - lines in the file
- **Footprint** - functions and classes in it
- **Lit windows** - how recently the file was changed
- **Rust** - nobody has touched the file for over six months
- **Cranes** - files that change the most right now
- **Empty lots** - files that don't exist yet or were deleted

Roofs can be coloured by language, author, age or "heat". The last one highlights large files that change often, which is usually where the bugs live.

Every city has its own address, `/owner/repo`, so you can share it.

## Running it

You need Python 3.12+, Node 20+ and git.

```bash
cd frontend
npm install
npm run build

cd ../backend
pip install -e .
uvicorn repocity.app:app
```

Open http://localhost:8000. For frontend work, run `npm run dev` alongside.

Tests: `pip install -e .[dev] && pytest` in `backend`.

## How it works

The FastAPI backend clones the repository, takes up to 100 snapshots of its history and lays the files out on a map. It only reads git objects and never runs the code. Each build is a separate process. Two run at a time, the rest wait in a queue, and progress is streamed to the browser.

The frontend is TypeScript and Three.js. All buildings are a single draw call, and windows, rust and lights are computed in shaders, so thousands of files stay smooth.

`vercel.json` describes the deployment: the CDN serves the frontend, and the backend runs in a container because it needs git. A finished city is cached for an hour.

## Limits

- public repositories only, up to 300 MB and 12,000 files
- 10 new cities per address every 10 minutes
- function counts are estimates based on regular expressions
- merges are not included in commit counts
