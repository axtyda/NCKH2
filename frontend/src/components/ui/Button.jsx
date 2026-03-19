/**
 * Button — Material UI Button wrapper
 */
import { Button as MuiButton } from '@mui/material';

export function Button({
  color = 'primary',
  size = 'medium',
  disabled = false,
  type = 'button',
  startIcon,
  endIcon,
  className = '',
  children,
  onClick,
  variant = 'contained',
  ...rest
}) {
  return (
    <MuiButton
      variant={variant}
      color={color}
      size={size}
      disabled={disabled}
      type={type}
      startIcon={startIcon}
      endIcon={endIcon}
      className={className}
      onClick={onClick}
      {...rest}
    >
      {children}
    </MuiButton>
  );
}
