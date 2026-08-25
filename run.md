# Run Doc — 2FE × ABD Motors

## Reproduce uncommitted artifacts
- `node_modules/` already present; run `npm install` if missing.

## Run the server
- **Port:** 3001 (3000 is taken)
- **Command:** `set PORT=3001 && node app.js`
- The Express server serves static files from `front/` and exposes a JSON API at `/api/cars`.
- MySQL is optional for the frontend; car sections will show an error state gracefully if the DB is unreachable.
