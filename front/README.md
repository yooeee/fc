# FC//SCAN front

React + Vite front-end for the FC Online statistics search service.

```powershell
npm install
npm run dev
```

The Vite development server proxies `/api` requests to `http://localhost:8080`.

Production builds use `/api` by default. When the front-end and back-end are served on different origins, set `VITE_API_BASE_URL` before building, including the `/api` path, for example `https://api.example.com/api`.
