/**
 * TextField — Material UI TextField wrapper
 */
import { TextField as MuiTextField } from '@mui/material';

export function TextField({
  label,
  variant = 'outlined',
  size = 'medium',
  fullWidth = true,
  error = false,
  helperText,
  ...rest
}) {
  return (
    <MuiTextField
      label={label}
      variant={variant}
      size={size}
      fullWidth={fullWidth}
      error={error}
      helperText={helperText}
      {...rest}
    />
  );
}
