/**
 * Button — Reusable button primitive per design system.
 * @see docs/ai/design/feature-button-components.md
 */

import { cloneElement, isValidElement } from 'react';
import './Button.css';

const COLORS = ['inherit', 'primary', 'info', 'success', 'warning', 'error', 'black', 'white'];
const SIZES = ['small', 'medium', 'large', 'x-large'];
const ICON_SIZES = { small: 16, medium: 20, large: 24, 'x-large': 28 };

export function Button({
  color = 'primary',
  size = 'medium',
  disabled = false,
  type = 'button',
  startIcon,
  endIcon,
  className = '',
  ariaLabel,
  children,
  onClick,
  ...rest
}) {
  const colorClass = COLORS.includes(color) ? `btn--${color}` : 'btn--primary';
  const sizeClass = SIZES.includes(size) ? `btn--${size}` : 'btn--medium';
  const disabledClass = disabled ? 'btn--disabled' : '';
  const isIconOnly = !children && (startIcon || endIcon);

  if (isIconOnly && !ariaLabel && process.env.NODE_ENV !== 'production') {
    console.warn('[Button] Icon-only buttons require ariaLabel for accessibility.');
  }

  const handleClick = (e) => {
    if (disabled) return;
    onClick?.(e);
  };

  const iconSize = ICON_SIZES[size] ?? 20;
  const ariaLabelProp = isIconOnly && ariaLabel ? { 'aria-label': ariaLabel } : {};
  const ariaDisabledProp = disabled ? { 'aria-disabled': true } : {};

  return (
    <button
      type={type}
      className={`btn ${colorClass} ${sizeClass} ${disabledClass} ${className}`.trim()}
      disabled={disabled}
      onClick={handleClick}
      {...ariaLabelProp}
      {...ariaDisabledProp}
      {...rest}
    >
      {startIcon && (
        <span className="btn__icon btn__icon--start" aria-hidden>
          {isValidElement(startIcon) && startIcon.props?.size == null
            ? cloneElement(startIcon, { size: iconSize })
            : startIcon}
        </span>
      )}
      {children && <span className="btn__label">{children}</span>}
      {endIcon && (
        <span className="btn__icon btn__icon--end" aria-hidden>
          {isValidElement(endIcon) && endIcon.props?.size == null
            ? cloneElement(endIcon, { size: iconSize })
            : endIcon}
        </span>
      )}
    </button>
  );
}
