/**
 * Radio Demo — Visual verification against radio_ref.png.
 * @see docs/ai/testing/feature-radio-component.md
 */
import { useState } from 'react';
import { ArrowLeft } from '@phosphor-icons/react';
import { Button, Radio as MuiRadio, FormControlLabel } from '@mui/material';

const Radio = ({ label, ...props }) => (
  <FormControlLabel control={<MuiRadio {...props} />} label={label} />
);

export function RadioDemo({ onBack }) {
  const [verticalChoice, setVerticalChoice] = useState('option2');
  const [horizontalChoice, setHorizontalChoice] = useState('option2');

  const handleVerticalChange = (_, value) => setVerticalChoice(value);
  const handleHorizontalChange = (_, value) => setHorizontalChoice(value);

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
        Radio Component Demo
      </h1>
      <p style={{ fontFamily: 'var(--font-secondary)', color: 'var(--color-grey-500)', marginBottom: 'var(--grid-md)' }}>
        Visual verification against radio_ref.png — DEFAULT, COLOR, STATES, SIZE, CASES
      </p>

      <section style={{ marginBottom: 'var(--grid-md)' }}>
        <h2 style={{ fontFamily: 'var(--font-primary)', fontSize: '1rem', marginBottom: 'var(--grid-xs)' }}>DEFAULT</h2>
        <div style={{ display: 'flex', gap: 'var(--grid-md)', flexWrap: 'wrap' }}>
          <Radio name="default-demo" value="unchecked" label="UnChecked" />
          <Radio name="default-demo" value="checked" label="Checked" defaultChecked />
        </div>
      </section>

      <section style={{ marginBottom: 'var(--grid-md)' }}>
        <h2 style={{ fontFamily: 'var(--font-primary)', fontSize: '1rem', marginBottom: 'var(--grid-xs)' }}>COLOR</h2>
        <div style={{ display: 'flex', gap: 'var(--grid-md)', flexWrap: 'wrap' }}>
          <Radio name="color-default" value="default" label="Default" defaultChecked color="default" />
          <Radio name="color-primary" value="primary" label="Primary" defaultChecked color="primary" />
          <Radio name="color-secondary" value="secondary" label="Secondary" defaultChecked color="secondary" />
          <Radio name="color-info" value="info" label="Info" defaultChecked color="info" />
          <Radio name="color-success" value="success" label="Success" defaultChecked color="success" />
          <Radio name="color-warning" value="warning" label="Warning" defaultChecked color="warning" />
          <Radio name="color-error" value="error" label="Error" defaultChecked color="error" />
        </div>
      </section>

      <section style={{ marginBottom: 'var(--grid-md)' }}>
        <h2 style={{ fontFamily: 'var(--font-primary)', fontSize: '1rem', marginBottom: 'var(--grid-xs)' }}>STATES</h2>
        <div style={{ display: 'flex', gap: 'var(--grid-md)', flexWrap: 'wrap' }}>
          <Radio name="states-primary" value="unchecked" label="Primary (unchecked)" />
          <Radio name="states-hover" value="hover" label="Hover me" defaultChecked />
          <Radio name="states-disabled-un" value="disabled-un" label="Disabled (unchecked)" disabled />
          <Radio name="states-disabled-ch" value="disabled-ch" label="Disabled (checked)" disabled defaultChecked />
        </div>
      </section>

      <section style={{ marginBottom: 'var(--grid-md)' }}>
        <h2 style={{ fontFamily: 'var(--font-primary)', fontSize: '1rem', marginBottom: 'var(--grid-xs)' }}>SIZE</h2>
        <div style={{ display: 'flex', gap: 'var(--grid-md)', flexWrap: 'wrap', alignItems: 'center' }}>
          <Radio name="size-small-u" value="small" label="Unchecked Small" size="small" />
          <Radio name="size-small-c" value="small" label="Checked Small" size="small" defaultChecked />
          <Radio name="size-medium-u" value="medium" label="Unchecked Medium" size="medium" />
          <Radio name="size-medium-c" value="medium" label="Checked Medium" size="medium" defaultChecked />
        </div>
      </section>

      <section style={{ marginBottom: 'var(--grid-md)' }}>
        <h2 style={{ fontFamily: 'var(--font-primary)', fontSize: '1rem', marginBottom: 'var(--grid-xs)' }}>
          CASES (Vertical)
        </h2>
        <div
          role="radiogroup"
          aria-label="Options"
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--grid-xs)' }}
        >
          <Radio
            name="cases-vertical"
            value="option1"
            label="Option 1"
            checked={verticalChoice === 'option1'}
            onChange={handleVerticalChange}
          />
          <Radio
            name="cases-vertical"
            value="option2"
            label="Option 2"
            checked={verticalChoice === 'option2'}
            onChange={handleVerticalChange}
          />
          <Radio
            name="cases-vertical"
            value="option3"
            label="Option 3"
            checked={verticalChoice === 'option3'}
            onChange={handleVerticalChange}
          />
          <Radio
            name="cases-vertical"
            value="option4"
            label="Option 4"
            checked={verticalChoice === 'option4'}
            onChange={handleVerticalChange}
          />
        </div>
        <p style={{ fontFamily: 'var(--font-secondary)', color: 'var(--color-grey-500)', marginTop: 'var(--grid-xs)', fontSize: '0.875rem' }}>
          Selected: {verticalChoice}
        </p>
      </section>

      <section>
        <h2 style={{ fontFamily: 'var(--font-primary)', fontSize: '1rem', marginBottom: 'var(--grid-xs)' }}>
          CASES (Horizontal)
        </h2>
        <div
          role="radiogroup"
          aria-label="Options"
          style={{ display: 'flex', gap: 'var(--grid-md)', flexWrap: 'wrap' }}
        >
          <Radio
            name="cases-horizontal"
            value="option1"
            label="Option 1"
            checked={horizontalChoice === 'option1'}
            onChange={handleHorizontalChange}
          />
          <Radio
            name="cases-horizontal"
            value="option2"
            label="Option 2"
            checked={horizontalChoice === 'option2'}
            onChange={handleHorizontalChange}
          />
          <Radio
            name="cases-horizontal"
            value="option3"
            label="Option 3"
            checked={horizontalChoice === 'option3'}
            onChange={handleHorizontalChange}
          />
          <Radio
            name="cases-horizontal"
            value="option4"
            label="Option 4"
            checked={horizontalChoice === 'option4'}
            onChange={handleHorizontalChange}
          />
        </div>
        <p style={{ fontFamily: 'var(--font-secondary)', color: 'var(--color-grey-500)', marginTop: 'var(--grid-xs)', fontSize: '0.875rem' }}>
          Selected: {horizontalChoice}
        </p>
      </section>
    </div>
  );
}
