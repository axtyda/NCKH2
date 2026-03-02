# Components

Shared UI components used across Admin, Kiosk, and Guidance surfaces.

- **ui/** — Base primitives (Button, Input, Card, Modal, etc.)
- **layout/** — Layout components (Header, Sidebar, PageShell)

## Button

Reusable button primitive. See `docs/ai/design/feature-button-components.md`.

### Usage

```jsx
import { Button } from './components/ui/Button';
import { Plus, Trash } from '@phosphor-icons/react';

<Button color="primary" size="medium">Save</Button>
<Button color="success" startIcon={<Plus />}>Add</Button>
<Button color="error" endIcon={<Trash />}>Delete</Button>
<Button size="small" disabled>Disabled</Button>
```

### Props

| Prop | Default | Description |
|------|---------|-------------|
| `color` | `'primary'` | `primary`, `info`, `success`, `warning`, `error`, `black`, `white`, `inherit` |
| `size` | `'medium'` | `small`, `medium`, `large`, `x-large` |
| `disabled` | `false` | Disabled state |
| `startIcon`, `endIcon` | — | Phosphor icon (size auto-scales) |
| `ariaLabel` | — | **Required** when icon-only (no children) |

### Guidelines

- **Kiosk touch targets:** Use `medium` or larger; `small` height &lt; 44px.
- **Button groups:** Use minimum 8px gap between adjacent buttons.
