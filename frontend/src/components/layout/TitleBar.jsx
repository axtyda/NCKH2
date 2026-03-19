import { useState, useEffect, useRef } from 'react';
import {
  List,
  CaretRight,
  CaretLeft,
  Minus,
  CornersOut,
  CornersIn,
  X,
  GearSix,
} from '@phosphor-icons/react';
import './TitleBar.css';

const hasElectron = typeof window !== 'undefined' && window.electronWindow;

/* Icon sizes map to design-tokens: --icon-size-sm (16px), --icon-size-md (24px) */
const ICON_SM = 16;
const ICON_MD = 24;

function TitleBar({
  title = 'Something system name idk',
  logo,
  menuExpanded: controlledMenuExpanded,
  onMenuToggle,
  onOpenSettings,
  settingsRoute,
  isSettingsActive = false,
  settingsLabel = 'Settings',
}) {
  const [menuExpanded, setMenuExpanded] = useState(controlledMenuExpanded ?? false);
  const [isMaximized, setIsMaximized] = useState(false);

  const expanded = controlledMenuExpanded ?? menuExpanded;
  const hasLoggedMissingSettings = useRef(false);
  const settingsAvailable = typeof onOpenSettings === 'function' && Boolean(settingsRoute);

  useEffect(() => {
    if (!hasElectron) return;
    const update = async () => {
      try {
        const v = await window.electronWindow.isMaximized();
        setIsMaximized(v);
      } catch {
        setIsMaximized(false);
      }
    };
    update();
    const cleanup = window.electronWindow.onMaximizeChange?.(setIsMaximized);
    return () => {
      if (typeof cleanup === 'function') cleanup();
    };
  }, []);

  useEffect(() => {
    if (!settingsAvailable && !hasLoggedMissingSettings.current) {
      console.warn('Settings entry is unavailable: route or handler is missing');
      hasLoggedMissingSettings.current = true;
    }
  }, [settingsAvailable]);

  function handleMenuClick() {
    const next = !expanded;
    setMenuExpanded(next);
    onMenuToggle?.(next);
  }

  function handleMinimize() {
    if (hasElectron) window.electronWindow.minimize();
  }

  function handleMaximize() {
    if (hasElectron) {
      window.electronWindow.toggleMaximize();
      setIsMaximized((v) => !v);
    }
  }

  function handleClose() {
    if (hasElectron) window.electronWindow.close();
  }

  function handleSettingsClick() {
    if (!settingsAvailable) return;
    if (isSettingsActive) return;
    onOpenSettings();
  }

  return (
    <header
      className="title-bar"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        height: 'var(--grid-sm)',
        padding: 0,
        background: 'var(--color-grey-800)',
        color: 'var(--color-grey-100)',
        fontFamily: 'var(--font-primary)',
        fontSize: '0.875rem',
        WebkitAppRegion: 'drag',
        appRegion: 'drag',
      }}
    >
      {/* Left: logo + expand indicator (single button) */}
      <div
        style={{
          display: 'flex',
          alignItems: 'stretch',
          height: '100%',
          WebkitAppRegion: 'no-drag',
          appRegion: 'no-drag',
        }}
      >
        <button
          type="button"
          onClick={handleMenuClick}
          aria-label="Toggle menu"
          aria-expanded={expanded}
          className="title-bar__btn"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 'calc(var(--grid-xs) / 6)',
            padding: logo ? '0 10px' : '0 var(--grid-xs)',
            minWidth: 'var(--grid-sm)',
            height: '100%',
            border: 'none',
            background: 'transparent',
            color: 'var(--color-grey-400)',
            cursor: 'pointer',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'var(--color-grey-700)';
            e.currentTarget.style.color = 'var(--color-grey-100)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'transparent';
            e.currentTarget.style.color = 'var(--color-grey-400)';
          }}
        >
          {logo ? (
            typeof logo === 'string' ? (
              <img src={logo} alt="" style={{ height: 'var(--icon-size-md)', width: 'auto', padding: 0 }} />
            ) : (
              logo
            )
          ) : (
            <List size={ICON_MD} weight="regular" />
          )}
          {expanded ? (
            <CaretLeft size={ICON_SM} weight="bold" />
          ) : (
            <CaretRight size={ICON_SM} weight="bold" />
          )}
        </button>
      </div>

      {/* Center: title */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          transform: 'translateX(-50%)',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          maxWidth: '60%',
        }}
      >
        {title}
      </div>

      {/* Right: settings entry + window controls */}
      <div
        style={{
          display: 'flex',
          alignItems: 'stretch',
          height: '100%',
          WebkitAppRegion: 'no-drag',
          appRegion: 'no-drag',
        }}
      >
        <SettingsEntryButton
          onClick={handleSettingsClick}
          isActive={isSettingsActive}
          disabled={!settingsAvailable}
          label={settingsLabel}
        />
        {hasElectron && (
          <>
            <WindowControlButton
              onClick={handleMinimize}
              ariaLabel="Minimize"
              icon={Minus}
            />
            <WindowControlButton
              onClick={handleMaximize}
              ariaLabel={isMaximized ? 'Restore' : 'Maximize'}
              icon={isMaximized ? CornersIn : CornersOut}
            />
            <WindowControlButton
              onClick={handleClose}
              ariaLabel="Close"
              icon={X}
              closeButton
            />
          </>
        )}
      </div>
    </header>
  );
}

const btnStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  minWidth: 'var(--grid-sm)',
  width: 'var(--grid-sm)',
  height: '100%',
  padding: 0,
  border: 'none',
  background: 'transparent',
  color: 'var(--color-grey-400)',
  cursor: 'pointer',
  lineHeight: 0,
  boxSizing: 'border-box',
};

function SettingsEntryButton({ onClick, isActive, disabled, label }) {
  const title = disabled ? 'Settings unavailable' : 'Open settings';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-current={isActive ? 'page' : undefined}
      disabled={disabled}
      className={`title-bar__btn title-bar__settings-btn ${isActive ? 'title-bar__settings-btn--active' : ''}`}
      style={{
        ...btnStyle,
        width: 'auto',
        minWidth: 'var(--grid-sm)',
        padding: '0 10px',
        gap: 'calc(var(--grid-xs) / 6)',
        color: isActive ? 'var(--color-grey-100)' : 'var(--color-grey-400)',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.7 : 1,
      }}
      title={title}
    >
      <span className="title-bar__settings-icon-wrap" aria-hidden="true">
        <GearSix size={ICON_MD} weight={isActive ? 'fill' : 'regular'} style={{ display: 'block' }} />
      </span>
      <span className="title-bar__settings-label">{label}</span>
    </button>
  );
}

function WindowControlButton({ onClick, ariaLabel, icon: Icon, closeButton }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={`title-bar__btn ${closeButton ? 'title-bar__btn--close' : ''}`}
      style={btnStyle}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = 'var(--color-grey-700)';
        e.currentTarget.style.color = closeButton
          ? 'var(--color-error-main)'
          : 'var(--color-grey-100)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = 'transparent';
        e.currentTarget.style.color = 'var(--color-grey-400)';
      }}
    >
      <Icon size={ICON_SM} weight="bold" style={{ display: 'block' }} />
    </button>
  );
}

export default TitleBar;
