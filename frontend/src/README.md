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

---

## UI Components

### Radio

Universal radio button for single-choice selections. Reference: `docs/ai/design/feature-radio-component.md`.

**Props**

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `checked` | `boolean` | — | Controlled: whether this radio is selected. |
| `defaultChecked` | `boolean` | `false` | Uncontrolled: initial selected state. |
| `name` | `string` | — | HTML name for grouping; required for native single-selection in uncontrolled mode. |
| `value` | `string` | `''` | Value for form submission and `onChange`. |
| `color` | `'default' \| 'primary' \| 'secondary' \| 'info' \| 'success' \| 'warning' \| 'error'` | `'primary'` | Semantic color when checked. |
| `size` | `'small' \| 'medium'` | `'medium'` | Visual size. |
| `disabled` | `boolean` | `false` | When true, radio is non-interactive. |
| `label` | `string \| React.ReactNode` | — | Label rendered to the right. |
| `className` | `string` | — | Extra class names. |
| `ariaLabel` | `string` | — | `aria-label` when no visible label. |
| `onChange` | `(checked: boolean, value?: string) => void` | — | Called when selection changes. |
| `id` | `string` | auto | Input id. |
| `...inputProps` | — | — | Spread onto the native `<input type="radio">`. |

**Usage**

```jsx
import { Radio } from './components/ui/Radio';

// Base (uncontrolled)
<Radio name="group1" value="a" label="Option A" />
<Radio name="group1" value="b" label="Option B" defaultChecked />

// Colors
<Radio name="colors" value="primary" label="Primary" defaultChecked color="primary" />
<Radio name="colors" value="error" label="Error" defaultChecked color="error" />

// Sizes
<Radio name="size" value="small" label="Small" size="small" />
<Radio name="size" value="medium" label="Medium" size="medium" />

// Controlled group with role="radiogroup"
const [choice, setChoice] = useState('option2');
<div role="radiogroup" aria-label="Options">
  <Radio name="options" value="option1" label="Option 1" checked={choice === 'option1'} onChange={(_, v) => setChoice(v)} />
  <Radio name="options" value="option2" label="Option 2" checked={choice === 'option2'} onChange={(_, v) => setChoice(v)} />
</div>
```

**Demo:** Open the app and click "Radio Demo" to see all variants (DEFAULT, COLOR, STATES, SIZE, CASES).
