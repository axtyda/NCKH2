/**
 * Checkbox — Universal reusable checkbox per design system.
 * @see docs/ai/design/feature-checkbox-component.md
 */

import { Check } from '@phosphor-icons/react';
import { useId, useState } from 'react';
import './Checkbox.css';

const COLORS = ['default', 'primary', 'secondary', 'info', 'success', 'warning', 'error'];
const SIZES = ['small', 'medium'];
const CHECK_ICON_SIZES = { small: 10, medium: 14 };

export function Checkbox({
  checked,
  defaultChecked = false,
  color = 'primary',
  size = 'medium',
  disabled = false,
  label,
  className = '',
  ariaLabel,
  onChange,
  id: idProp,
  ...rest
}) {
  const generatedId = useId();
  const id = idProp ?? generatedId;
  const isControlled = checked !== undefined;
  const [internalChecked, setInternalChecked] = useState(defaultChecked);

  const resolvedChecked = isControlled ? checked : internalChecked;

  if (!label && !ariaLabel && process.env.NODE_ENV !== 'production') {
    console.warn('[Checkbox] Missing accessible name: provide `label` or `ariaLabel`.');
  }

  const handleChange = (e) => {
    if (disabled) return;
    const nextChecked = e.target.checked;
    if (!isControlled) setInternalChecked(nextChecked);
    onChange?.(nextChecked);
  };

  const colorClass = COLORS.includes(color) ? `checkbox--${color}` : 'checkbox--primary';
  const sizeClass = SIZES.includes(size) ? `checkbox--${size}` : 'checkbox--medium';
  const disabledClass = disabled ? 'checkbox--disabled' : '';
  const checkIconSize = CHECK_ICON_SIZES[size] ?? 14;

  const ariaProps = {};
  if (label) {
    ariaProps['aria-labelledby'] = `${id}-label`;
  } else if (ariaLabel) {
    ariaProps['aria-label'] = ariaLabel;
  }

  return (
    <label
      className={`checkbox-root ${colorClass} ${sizeClass} ${disabledClass} ${className}`.trim()}
      htmlFor={id}
      data-color={color}
      data-size={size}
      data-checked={resolvedChecked}
      data-disabled={disabled}
    >
      <input
        type="checkbox"
        id={id}
        checked={resolvedChecked}
        disabled={disabled}
        onChange={handleChange}
        className="checkbox-input"
        aria-checked={resolvedChecked}
        {...(disabled && { 'aria-disabled': true })}
        {...ariaProps}
        {...rest}
      />
      <span className="checkbox-box" aria-hidden>
        {resolvedChecked && (
          <Check size={checkIconSize} weight="bold" className="checkbox-icon" />
        )}
      </span>
      {label != null && (
        <span id={`${id}-label`} className="checkbox-label">
          {label}
        </span>
      )}
    </label>
  );
}
