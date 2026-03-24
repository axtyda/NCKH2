/**
 * Checkbox Demo — Visual verification against checkbox_ref.png.
 * @see docs/ai/testing/feature-checkbox-component.md
 */
import { useState } from 'react';
import { ArrowLeft } from '@phosphor-icons/react';
import { Button, Checkbox as MuiCheckbox, FormControlLabel } from '@mui/material';

const Checkbox = ({ label, ...props }) => (
  <FormControlLabel control={<MuiCheckbox {...props} />} label={label} />
);

export function CheckboxDemo({ onBack }) {
  const [agreed, setAgreed] = useState(false);

  return (
    <div style={{ padding: 'var(--grid-md)', maxWidth: 720, margin: '0 auto' }}>
      <Button
        color="primary"
        size="small"
        startIcon={<ArrowLeft size={16} />}
        onClick={onBack}
        style={{ marginBottom: 'var(--grid-md)' }}
      >
        Back
      </Button>
      <h1 style={{ fontFamily: 'var(--font-primary)', marginBottom: 'var(--grid-xs)' }}>
        Checkbox Component Demo
      </h1>
      <p style={{ fontFamily: 'var(--font-secondary)', color: 'var(--color-grey-500)', marginBottom: 'var(--grid-md)' }}>
        Visual verification against checkbox_ref.png — DEFAULT, COLOR, STATES, SIZE
      </p>

      <section style={{ marginBottom: 'var(--grid-md)' }}>
        <h2 style={{ fontFamily: 'var(--font-primary)', fontSize: '1rem', marginBottom: 'var(--grid-xs)' }}>DEFAULT</h2>
        <div style={{ display: 'flex', gap: 'var(--grid-md)', flexWrap: 'wrap' }}>
          <Checkbox label="UnChecked" />
          <Checkbox label="Checked" defaultChecked />
        </div>
      </section>

      <section style={{ marginBottom: 'var(--grid-md)' }}>
        <h2 style={{ fontFamily: 'var(--font-primary)', fontSize: '1rem', marginBottom: 'var(--grid-xs)' }}>COLOR</h2>
        <div style={{ display: 'flex', gap: 'var(--grid-md)', flexWrap: 'wrap' }}>
          <Checkbox label="Default" defaultChecked color="default" />
          <Checkbox label="Primary" defaultChecked color="primary" />
          <Checkbox label="Secondary" defaultChecked color="secondary" />
          <Checkbox label="Info" defaultChecked color="info" />
          <Checkbox label="Success" defaultChecked color="success" />
          <Checkbox label="Warning" defaultChecked color="warning" />
          <Checkbox label="Error" defaultChecked color="error" />
        </div>
      </section>

      <section style={{ marginBottom: 'var(--grid-md)' }}>
        <h2 style={{ fontFamily: 'var(--font-primary)', fontSize: '1rem', marginBottom: 'var(--grid-xs)' }}>STATES</h2>
        <div style={{ display: 'flex', gap: 'var(--grid-md)', flexWrap: 'wrap' }}>
          <Checkbox label="UnChecked" />
          <Checkbox label="Hover me" defaultChecked />
          <Checkbox label="Disabled (unchecked)" disabled />
          <Checkbox label="Disabled (checked)" disabled defaultChecked />
        </div>
      </section>

      <section style={{ marginBottom: 'var(--grid-md)' }}>
        <h2 style={{ fontFamily: 'var(--font-primary)', fontSize: '1rem', marginBottom: 'var(--grid-xs)' }}>SIZE</h2>
        <div style={{ display: 'flex', gap: 'var(--grid-md)', flexWrap: 'wrap', alignItems: 'center' }}>
          <Checkbox label="Small" size="small" />
          <Checkbox label="Small checked" size="small" defaultChecked />
          <Checkbox label="Medium" size="medium" />
          <Checkbox label="Medium checked" size="medium" defaultChecked />
        </div>
      </section>

      <section>
        <h2 style={{ fontFamily: 'var(--font-primary)', fontSize: '1rem', marginBottom: 'var(--grid-xs)' }}>Controlled</h2>
        <Checkbox label="I agree to terms" checked={agreed} onChange={setAgreed} />
        <p style={{ fontFamily: 'var(--font-secondary)', color: 'var(--color-grey-500)', marginTop: 'var(--grid-xs)', fontSize: '0.875rem' }}>
          {agreed ? 'Checked' : 'Unchecked'}
        </p>
      </section>
    </div>
  );
}
