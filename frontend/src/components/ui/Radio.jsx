/**
 * Radio — Universal reusable radio button per design system.
 * @see docs/ai/design/feature-radio-component.md
 */

import { useId } from 'react';
import './Radio.css';

const COLORS = ['default', 'primary', 'secondary', 'info', 'success', 'warning', 'error'];
const SIZES = ['small', 'medium'];

export function Radio({
  checked,
  defaultChecked = false,
  name,
  value = '',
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

  if (!label && !ariaLabel && process.env.NODE_ENV !== 'production') {
    console.warn('[Radio] Missing accessible name: provide `label` or `ariaLabel`.');
  }

  if (checked !== undefined && !onChange && process.env.NODE_ENV !== 'production') {
    console.warn('[Radio] Controlled usage: `checked` is provided without `onChange`. The radio will not update when clicked.');
  }

  const handleChange = (e) => {
    if (disabled) return;
    const nextChecked = e.target.checked;
    onChange?.(nextChecked, value);
  };

  const colorClass = COLORS.includes(color) ? `radio--${color}` : 'radio--default';
  const sizeClass = SIZES.includes(size) ? `radio--${size}` : 'radio--medium';
  const disabledClass = disabled ? 'radio--disabled' : '';

  const isControlled = checked !== undefined;
  const resolvedChecked = isControlled ? checked : defaultChecked;

  const ariaProps = {};
  if (label) {
    ariaProps['aria-labelledby'] = `${id}-label`;
  } else if (ariaLabel) {
    ariaProps['aria-label'] = ariaLabel;
  }

  const inputProps = isControlled
    ? { checked }
    : { defaultChecked };

  return (
    <label
      className={`radio-root ${colorClass} ${sizeClass} ${disabledClass} ${className}`.trim()}
      htmlFor={id}
      data-color={color}
      data-size={size}
      data-checked={resolvedChecked}
      data-disabled={disabled}
    >
      <input
        type="radio"
        id={id}
        name={name}
        value={value}
        disabled={disabled}
        onChange={handleChange}
        className="radio-input"
        {...inputProps}
        {...(disabled && { 'aria-disabled': true })}
        {...ariaProps}
        {...rest}
      />
      <span className="radio-ring" aria-hidden>
        <span className="radio-dot" />
      </span>
      {label != null && (
        <span id={`${id}-label`} className="radio-label">
          {label}
        </span>
      )}
    </label>
  );
}
