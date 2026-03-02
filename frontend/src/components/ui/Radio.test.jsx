/**
 * Radio unit tests.
 * @see docs/ai/testing/feature-radio-component.md
 */
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Radio } from './Radio';

describe('Radio', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  describe('default / uncontrolled state', () => {
    it('renders unchecked by default when defaultChecked is false', () => {
      render(<Radio name="g1" value="a" label="Unchecked default" />);
      const input = screen.getByRole('radio', { name: 'Unchecked default' });
      expect(input).not.toBeChecked();
      expect(screen.getByText('Unchecked default')).toBeInTheDocument();
    });

    it('renders checked when defaultChecked is true', () => {
      render(<Radio name="g1" value="a" label="Checked default" defaultChecked />);
      const input = screen.getByRole('radio', { name: 'Checked default' });
      expect(input).toBeChecked();
    });
  });

  describe('controlled state', () => {
    it('renders checked when controlled checked is true', () => {
      render(<Radio name="g1" value="a" label="Controlled checked" checked={true} onChange={() => {}} />);
      const input = screen.getByRole('radio', { name: 'Controlled checked' });
      expect(input).toBeChecked();
    });

    it('renders unchecked when controlled checked is false', () => {
      render(<Radio name="g1" value="a" label="Controlled unchecked" checked={false} onChange={() => {}} />);
      const input = screen.getByRole('radio', { name: 'Controlled unchecked' });
      expect(input).not.toBeChecked();
    });
  });

  describe('onChange', () => {
    it('calls onChange with (true, value) when selecting unchecked radio', () => {
      const onChange = vi.fn();
      render(<Radio name="g1" value="opt1" label="Select me" onChange={onChange} />);
      const input = screen.getByRole('radio', { name: 'Select me' });
      fireEvent.click(input);
      expect(onChange).toHaveBeenCalledWith(true, 'opt1');
    });

    it('does not call onChange when disabled', () => {
      const onChange = vi.fn();
      render(<Radio name="g1" value="opt1" label="Disabled" disabled onChange={onChange} />);
      const input = screen.getByRole('radio', { name: 'Disabled' });
      fireEvent.click(input);
      expect(onChange).not.toHaveBeenCalled();
    });
  });

  describe('color variants', () => {
    const colors = ['default', 'primary', 'secondary', 'info', 'success', 'warning', 'error'];
    it.each(colors)('applies data-color for color variant %s', (color) => {
      const { container } = render(<Radio name="g1" value="a" label="Test" color={color} />);
      const root = container.querySelector('.radio-root');
      expect(root).toHaveAttribute('data-color', color);
    });

    it('falls back to default for invalid color', () => {
      const { container } = render(<Radio name="g1" value="a" label="Test" color="invalid" />);
      const root = container.querySelector('.radio-root');
      expect(root).toHaveAttribute('data-color', 'invalid');
      expect(root).toHaveClass('radio--default');
    });
  });

  describe('size variants', () => {
    it('applies data-size for small', () => {
      const { container } = render(<Radio name="g1" value="a" label="Test" size="small" />);
      const root = container.querySelector('.radio-root');
      expect(root).toHaveAttribute('data-size', 'small');
    });

    it('applies data-size for medium', () => {
      const { container } = render(<Radio name="g1" value="a" label="Test" size="medium" />);
      const root = container.querySelector('.radio-root');
      expect(root).toHaveAttribute('data-size', 'medium');
    });

    it('falls back to medium for invalid size', () => {
      const { container } = render(<Radio name="g1" value="a" label="Test" size="xl" />);
      const root = container.querySelector('.radio-root');
      expect(root).toHaveAttribute('data-size', 'xl');
      expect(root).toHaveClass('radio--medium');
    });
  });

  describe('label', () => {
    it('renders label when label prop is provided', () => {
      render(<Radio name="g1" value="a" label="Choose A" />);
      expect(screen.getByText('Choose A')).toBeInTheDocument();
    });

    it('does not render label span when label is not provided', () => {
      const { container } = render(<Radio name="g1" value="a" ariaLabel="Radio A" />);
      expect(container.querySelector('.radio-label')).toBeNull();
    });
  });

  describe('className', () => {
    it('applies custom className to root', () => {
      const { container } = render(<Radio name="g1" value="a" label="Test" className="my-radio" />);
      const root = container.querySelector('.radio-root');
      expect(root).toHaveClass('my-radio');
    });
  });

  describe('spread props', () => {
    it('spreads id, name, value to native input', () => {
      render(<Radio name="mygroup" value="myval" label="Spread props" id="my-id" />);
      const input = screen.getByRole('radio', { name: 'Spread props' });
      expect(input).toHaveAttribute('id', 'my-id');
      expect(input).toHaveAttribute('name', 'mygroup');
      expect(input).toHaveAttribute('value', 'myval');
    });

    it('spreads additional input props (form, data-*) onto native input', () => {
      render(
        <Radio name="g1" value="a" label="Extra props" form="myform" data-testid="radio-extra" />
      );
      const input = screen.getByRole('radio', { name: 'Extra props' });
      expect(input).toHaveAttribute('form', 'myform');
      expect(input).toHaveAttribute('data-testid', 'radio-extra');
    });
  });

  describe('accessibility', () => {
    it('has aria-disabled when disabled', () => {
      render(<Radio name="g1" value="a" label="A11y disabled" disabled />);
      const input = screen.getByRole('radio', { name: 'A11y disabled' });
      expect(input).toBeDisabled();
      expect(input).toHaveAttribute('aria-disabled', 'true');
    });

    it('has aria-labelledby when label is provided', () => {
      render(<Radio name="g1" value="a" label="A11y label" id="r1" />);
      const input = screen.getByRole('radio', { name: 'A11y label' });
      expect(input).toHaveAttribute('aria-labelledby', 'r1-label');
    });

    it('has aria-label when ariaLabel is provided and no label', () => {
      render(<Radio name="g1" value="a" ariaLabel="Choose option" />);
      const input = screen.getByRole('radio', { name: 'Choose option' });
      expect(input).toHaveAttribute('aria-label', 'Choose option');
    });

    it('warns in development when neither label nor ariaLabel provided', () => {
      const warnSpy = vi.spyOn(console, 'warn');
      render(<Radio name="g1" value="a" />);
      expect(warnSpy).toHaveBeenCalledWith('[Radio] Missing accessible name: provide `label` or `ariaLabel`.');
    });

    it('warns in development when controlled (checked provided) without onChange', () => {
      const warnSpy = vi.spyOn(console, 'warn');
      render(<Radio name="g1" value="a" label="Test" checked={true} />);
      expect(warnSpy).toHaveBeenCalledWith(
        '[Radio] Controlled usage: `checked` is provided without `onChange`. The radio will not update when clicked.'
      );
    });
  });
});
