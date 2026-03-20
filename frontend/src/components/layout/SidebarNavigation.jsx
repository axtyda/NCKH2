import { CaretLeft, CaretRight, SquaresFour, GearSix, ClockCounterClockwise, Info } from '@phosphor-icons/react';

// Main stack items (1–6, 9 in the wireframe)
const MAIN_ITEMS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'zones-layout', label: 'Zones & layout' },
  { id: 'devices', label: 'Devices' },
  { id: 'users', label: 'Users' },
  { id: 'membership', label: 'Membership' },
  { id: 'rate-pricing', label: 'Rate/pricing' },
  { id: 'session-operations', label: 'Session/Operations' },
];

export default function SidebarNavigation({ isExpanded, onToggle, activeItemId, onNavigate }) {
  return (
    <aside
      role="navigation"
      aria-label="Admin main navigation"
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        height: '100%',
        overflow: 'visible',
        position: 'relative',
        borderRight: '1px solid var(--color-border-subtle, #1F2933)',
        background: 'linear-gradient(180deg, #050816 0%, #020617 100%)',
        width: isExpanded ? '260px' : '80px',
        transition: 'width 180ms ease-out',
        padding: 'var(--grid-xs)',
        boxSizing: 'border-box',
      }}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-label={isExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
        aria-expanded={isExpanded}
        title="Toggle sidebar"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 0,
          width: 32,
          height: 32,
          position: 'absolute',
          // Align vertically with the 40px-high menu row (8px padding)
          top: 'calc(var(--grid-xs) + 6px)',
          // Center the circle on the sidebar/content dividing line
          right: -16,
          borderRadius: '999px',
          border: 'none',
          backgroundColor: 'rgba(15, 23, 42, 1)',
          boxShadow: '0 0 0 1px rgba(15, 23, 42, 1)',
          color: 'var(--color-text-primary, #E5E7EB)',
          cursor: 'pointer',
          transition: 'background-color 150ms ease-out, box-shadow 150ms ease-out, transform 100ms ease-out',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.backgroundColor = 'rgba(30, 64, 175, 1)';
          e.currentTarget.style.transform = 'scale(1.03)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = 'rgba(15, 23, 42, 1)';
          e.currentTarget.style.transform = 'none';
        }}
        >
        {isExpanded ? <CaretLeft size={16} weight="bold" /> : <CaretRight size={16} weight="bold" />}
      </button>

      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
        {/* 3-dashes icon at the top of the sidebar (also toggles sidebar) */}
        <button
          type="button"
          onClick={onToggle}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: isExpanded ? 'flex-start' : 'center',
            padding: '8px 10px',
            marginBottom: 'var(--grid-sm)',
            width: '100%',
            height: 40,
            border: 'none',
            background: 'transparent',
            color: 'var(--color-text-secondary, #9CA3AF)',
            fontFamily: 'var(--font-secondary)',
            fontSize: '1.4rem',
            cursor: 'pointer',
            transition: 'color 140ms ease-out',
          }}
          aria-label="Toggle sidebar"
        >
          <span style={{ letterSpacing: 4 }}>≡</span>
        </button>

        <nav
          aria-label="Primary"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
          }}
        >
          {MAIN_ITEMS.map((item) => {
            const active = item.id === activeItemId;
            const collapsed = !isExpanded;
            const iconSize = 24;
            const baseBg = active ? 'rgba(99, 102, 241, 0.18)' : 'transparent';

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate && onNavigate(item.id)}
                title={collapsed ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
                style={{
                  width: '100%',
                  height: 40,
                  border: 'none',
                  padding: 0,
                  backgroundColor: 'transparent',
                  color: active
                    ? 'var(--color-text-primary, #E5E7EB)'
                    : 'var(--color-text-secondary, #9CA3AF)',
                  fontFamily: 'var(--font-primary)',
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                  transition:
                    'background-color 140ms ease-out, color 140ms ease-out, box-shadow 140ms ease-out',
                }}
                onMouseEnter={(e) => {
                  const pill = e.currentTarget.querySelector('[data-role="nav-pill"]');
                  if (!pill) return;
                  if (!active) {
                    pill.style.backgroundColor = collapsed
                      ? 'rgba(31, 41, 55, 1)'
                      : 'rgba(31, 41, 55, 0.9)';
                  }
                  pill.style.boxShadow = collapsed ? '0 0 0 1px rgba(148, 163, 184, 0.7)' : 'none';
                }}
                onMouseLeave={(e) => {
                  const pill = e.currentTarget.querySelector('[data-role="nav-pill"]');
                  if (!pill) return;
                  pill.style.backgroundColor = baseBg;
                  pill.style.boxShadow = 'none';
                }}
              >
                <span
                  data-role="nav-pill"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'flex-start',
                    gap: isExpanded ? 'var(--grid-xs)' : 0,
                    height: 40,
                    width: isExpanded ? '100%' : 40,
                    // Always anchor to the left so collapse doesn't visually center the row
                    marginLeft: 0,
                    marginRight: 'auto',
                    padding: isExpanded ? '8px 10px' : 0,
                    borderRadius: collapsed ? 12 : 10,
                    backgroundColor: baseBg,
                    boxSizing: 'border-box',
                    transition: 'width 180ms ease-out, background-color 140ms ease-out, box-shadow 140ms ease-out',
                    overflow: 'hidden',
                  }}
                >
                  <span
                    style={{
                      display: 'inline-flex',
                      flexShrink: 0,
                      width: 40,
                      justifyContent: 'center',
                    }}
                  >
                    <SquaresFour size={iconSize} weight={active ? 'fill' : 'regular'} />
                  </span>
                  <span
                    style={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      opacity: isExpanded ? 1 : 0,
                      maxWidth: isExpanded ? 240 : 0,
                      transform: isExpanded ? 'translateX(0)' : 'translateX(-6px)',
                      transition: isExpanded
                        ? 'opacity 140ms ease-out 120ms, transform 140ms ease-out 120ms, max-width 0ms linear 120ms'
                        : 'opacity 90ms ease-in 0ms, transform 90ms ease-in 0ms, max-width 0ms linear 90ms',
                    }}
                  >
                    {item.label}
                  </span>
                </span>
              </button>
            );
          })}
        </nav>

        <div style={{ flex: 1 }} />

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: isExpanded ? 'flex-start' : 'center',
            gap: 0,
            marginTop: 'var(--grid-xs)',
            marginLeft: 'calc(var(--grid-xs) * -1)',
            marginRight: 'calc(var(--grid-xs) * -1)',
            marginBottom: 'calc(var(--grid-xs) * -1)',
            paddingBottom: '6px',
          }}
        >
          {isExpanded ? (
            <>
              {/* Lot name button + circle + 8/7 when expanded */}
              <button
                type="button"
                title="Current parking lot"
                style={{
                  flex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 12px',
                  borderRadius: 0,
                  border: '1px solid var(--color-border-subtle, #1F2933)',
                  backgroundColor: 'rgba(15, 23, 42, 0.9)',
                  color: 'var(--color-text-primary, #E5E7EB)',
                  fontFamily: 'var(--font-secondary)',
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                Lot name here
                <span
                  aria-label="Current lot usage"
                  title="Usage: current / capacity"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: 24,
                    height: 24,
                    borderRadius: '999px',
                    backgroundColor: 'var(--color-error-main, #FF5630)',
                    boxShadow: '0 0 0 2px rgba(15,23,42,0.9)',
                    transition: 'box-shadow 140ms ease-out, transform 100ms ease-out',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.boxShadow =
                      '0 0 0 2px rgba(148, 163, 184, 0.9), 0 0 0 4px rgba(15,23,42,0.9)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.boxShadow = '0 0 0 2px rgba(15,23,42,0.9)';
                    e.currentTarget.style.transform = 'none';
                  }}
                  onMouseDown={(e) => {
                    e.currentTarget.style.transform = 'scale(0.95)';
                  }}
                  onMouseUp={(e) => {
                    e.currentTarget.style.transform = 'none';
                  }}
                />
              </button>

              <button
                type="button"
                aria-label="Audit log"
                title="Audit log"
                onClick={() => onNavigate && onNavigate('audit-log')}
                style={{
                  width: 40,
                  height: 40,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 0,
                  border: '1px solid var(--color-border-subtle, #1F2933)',
                  backgroundColor: 'rgba(15, 23, 42, 0.9)',
                  color: 'var(--color-text-secondary, #9CA3AF)',
                  cursor: 'pointer',
                  transition:
                    'background-color 140ms ease-out, color 140ms ease-out, transform 100ms ease-out',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = 'rgba(31, 41, 55, 0.9)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'rgba(15, 23, 42, 0.9)';
                  e.currentTarget.style.transform = 'none';
                }}
                onMouseDown={(e) => {
                  e.currentTarget.style.transform = 'scale(0.96)';
                }}
                onMouseUp={(e) => {
                  e.currentTarget.style.transform = 'none';
                }}
              >
                <ClockCounterClockwise size={20} />
              </button>

              <button
                type="button"
                aria-label="Settings"
                title="Settings"
                onClick={() => onNavigate && onNavigate('settings')}
                style={{
                  width: 40,
                  height: 40,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 0,
                  border: '1px solid var(--color-border-subtle, #1F2933)',
                  backgroundColor: 'rgba(15, 23, 42, 0.9)',
                  color: 'var(--color-text-secondary, #9CA3AF)',
                  cursor: 'pointer',
                  transition:
                    'background-color 140ms ease-out, color 140ms ease-out, transform 100ms ease-out',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = 'rgba(31, 41, 55, 0.9)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'rgba(15, 23, 42, 0.9)';
                  e.currentTarget.style.transform = 'none';
                }}
                onMouseDown={(e) => {
                  e.currentTarget.style.transform = 'scale(0.96)';
                }}
                onMouseUp={(e) => {
                  e.currentTarget.style.transform = 'none';
                }}
              >
                <GearSix size={20} />
              </button>
            </>
          ) : (
            // Minimalized: show only the red usage circle as a compact progress indicator
            <span
              aria-label="Current lot usage"
              title="Usage: current / capacity"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 32,
                height: 32,
                borderRadius: '999px',
                border: '1px solid var(--color-border-subtle, #1F2933)',
                backgroundColor: 'var(--color-error-main, #FF5630)',
                boxShadow: '0 0 0 2px rgba(15,23,42,0.9)',
              }}
            />
          )}
        </div>
      </div>
    </aside>
  );
}

