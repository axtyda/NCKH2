export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return '';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '';
  return `${date.toLocaleDateString()} ${date.toLocaleTimeString()}`;
}

export function formatAmount(amount: number, currency: string): string {
  if (!Number.isFinite(amount)) return '';
  return `${amount.toFixed(0)} ${currency}`;
}

