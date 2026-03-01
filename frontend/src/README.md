# Frontend Source Structure

```
src/
├── components/     # Shared UI (ui/, layout/)
├── pages/          # Per-surface pages (admin/, kiosk-entry/, kiosk-exit/, guidance/)
├── hooks/          # Custom React hooks
├── services/       # API clients, auth (api/, auth/)
├── contexts/       # React context providers
├── routes/         # Route definitions
├── utils/          # Helpers, formatters
├── assets/         # Images, icons
├── styles/         # Global CSS (design-tokens.css is at src/)
├── App.jsx
├── main.jsx
├── index.css
└── design-tokens.css
```

**Surfaces** (from API handoff):
- **Admin** — lots, zones, devices, users, config, sessions, audit
- **Kiosk Entry** — RFID scan → session creation
- **Kiosk Exit** — lookup, bill, payment, complete
- **Guidance** — available slots, assign, route
