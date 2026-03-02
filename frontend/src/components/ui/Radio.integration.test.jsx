/**
 * Radio integration tests.
 * @see docs/ai/testing/feature-radio-component.md
 */
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Radio } from './Radio';

describe('Radio integration', () => {
  beforeEach(() => cleanup());

  describe('uncontrolled group', () => {
    it('only one radio can be selected at a time within same name', () => {
      render(
        <>
          <Radio name="group1" value="a" label="Option A" />
          <Radio name="group1" value="b" label="Option B" defaultChecked />
          <Radio name="group1" value="c" label="Option C" />
        </>
      );
      const a = screen.getByRole('radio', { name: 'Option A' });
      const b = screen.getByRole('radio', { name: 'Option B' });
      const c = screen.getByRole('radio', { name: 'Option C' });

      expect(b).toBeChecked();
      expect(a).not.toBeChecked();
      expect(c).not.toBeChecked();

      fireEvent.click(a);
      expect(a).toBeChecked();
      expect(b).not.toBeChecked();
      expect(c).not.toBeChecked();

      fireEvent.click(c);
      expect(c).toBeChecked();
      expect(a).not.toBeChecked();
      expect(b).not.toBeChecked();
    });
  });

  describe('controlled group', () => {
    it('controlled selection updates when onChange is called', () => {
      let selected = 'b';
      const onChange = vi.fn((_, value) => {
        selected = value;
      });
      const { rerender } = render(
        <div role="radiogroup" aria-label="Options">
          <Radio name="ctrl" value="a" label="A" checked={selected === 'a'} onChange={onChange} />
          <Radio name="ctrl" value="b" label="B" checked={selected === 'b'} onChange={onChange} />
          <Radio name="ctrl" value="c" label="C" checked={selected === 'c'} onChange={onChange} />
        </div>
      );
      expect(screen.getByRole('radio', { name: 'B' })).toBeChecked();

      fireEvent.click(screen.getByRole('radio', { name: 'A' }));
      expect(onChange).toHaveBeenCalledWith(true, 'a');
      selected = 'a';
      rerender(
        <div role="radiogroup" aria-label="Options">
          <Radio name="ctrl" value="a" label="A" checked={selected === 'a'} onChange={onChange} />
          <Radio name="ctrl" value="b" label="B" checked={selected === 'b'} onChange={onChange} />
          <Radio name="ctrl" value="c" label="C" checked={selected === 'c'} onChange={onChange} />
        </div>
      );
      expect(screen.getByRole('radio', { name: 'A' })).toBeChecked();
    });
  });

  describe('disabled within group', () => {
    it('disabled radio does not call onChange when clicked', () => {
      const onChange = vi.fn();
      render(
        <>
          <Radio name="grp" value="a" label="A" onChange={onChange} />
          <Radio name="grp" value="b" label="B" defaultChecked onChange={onChange} />
          <Radio name="grp" value="c" label="C" disabled onChange={onChange} />
        </>
      );
      const c = screen.getByRole('radio', { name: 'C' });
      expect(c).toBeDisabled();
      fireEvent.click(c);
      expect(onChange).not.toHaveBeenCalled();
    });
  });

  describe('label click', () => {
    it('label click selects radio', () => {
      const onChange = vi.fn();
      render(<Radio name="g1" value="x" label="Click me" onChange={onChange} />);
      const label = screen.getByText('Click me');
      const input = screen.getByRole('radio', { name: 'Click me' });
      expect(input).not.toBeChecked();
      fireEvent.click(label);
      expect(input).toBeChecked();
      expect(onChange).toHaveBeenCalledWith(true, 'x');
    });
  });

  describe('keyboard', () => {
    it('Space activates radio when focused', async () => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      render(<Radio name="g1" value="k" label="Keyboard test" onChange={onChange} />);
      const input = screen.getByRole('radio', { name: 'Keyboard test' });
      input.focus();
      await user.keyboard(' ');
      expect(input).toBeChecked();
      expect(onChange).toHaveBeenCalledWith(true, 'k');
    });

  });

  describe('form submission', () => {
    it('radio inside form has correct name and value for submission', () => {
      const handleSubmit = vi.fn((e) => e.preventDefault());
      render(
        <form onSubmit={handleSubmit} data-testid="form">
          <Radio name="choice" value="yes" label="Yes" defaultChecked />
          <Radio name="choice" value="no" label="No" />
          <button type="submit">Submit</button>
        </form>
      );
      const yesInput = screen.getByRole('radio', { name: 'Yes' });
      expect(yesInput).toHaveAttribute('name', 'choice');
      expect(yesInput).toHaveAttribute('value', 'yes');
      expect(yesInput).toBeChecked();

      fireEvent.click(screen.getByRole('radio', { name: 'No' }));
      expect(screen.getByRole('radio', { name: 'No' })).toBeChecked();
      expect(screen.getByRole('radio', { name: 'Yes' })).not.toBeChecked();
    });
  });
});
