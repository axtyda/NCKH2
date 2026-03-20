/**
 * Card — Material UI Card wrapper
 */
import { 
  Card as MuiCard,
  CardContent as MuiCardContent,
  CardActions as MuiCardActions,
  CardHeader,
  Typography
} from '@mui/material';

export function Card({
  title,
  children,
  actions,
  elevation = 1,
  ...rest
}) {
  return (
    <MuiCard elevation={elevation} {...rest}>
      {title && <CardHeader title={title} />}
      <MuiCardContent>
        {children}
      </MuiCardContent>
      {actions && <MuiCardActions>{actions}</MuiCardActions>}
    </MuiCard>
  );
}

export function CardContent({ children, ...rest }) {
  return <MuiCardContent {...rest}>{children}</MuiCardContent>;
}

export function CardActions({ children, ...rest }) {
  return <MuiCardActions {...rest}>{children}</MuiCardActions>;
}
