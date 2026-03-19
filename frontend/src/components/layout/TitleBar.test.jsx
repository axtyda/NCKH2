import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import TitleBar from './TitleBar';

describe('TitleBar settings entry', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    cleanup();
  });

  it('renders settings button and triggers open handler', () => {
    const onOpenSettings = vi.fn();

    render(
      <TitleBar
        title="App"
        onOpenSettings={onOpenSettings}
        settingsRoute="/settings"
        isSettingsActive={false}
      />
    );

    const settingsButton = screen.getByRole('button', { name: /settings/i });
    fireEvent.click(settingsButton);
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it('does not trigger navigation when already on settings', () => {
    const onOpenSettings = vi.fn();

    render(
      <TitleBar
        title="App"
        onOpenSettings={onOpenSettings}
        settingsRoute="/settings"
        isSettingsActive={true}
      />
    );

    const settingsButton = screen.getByRole('button', { name: /settings/i });
    fireEvent.click(settingsButton);
    expect(onOpenSettings).not.toHaveBeenCalled();
    expect(settingsButton).toHaveAttribute('aria-current', 'page');
  });

  it('disables settings button when route config is missing', () => {
    const onOpenSettings = vi.fn();

    render(<TitleBar title="App" onOpenSettings={onOpenSettings} />);

    const settingsButton = screen.getByRole('button', { name: /settings/i });
    expect(settingsButton).toBeDisabled();
    fireEvent.click(settingsButton);
    expect(onOpenSettings).not.toHaveBeenCalled();
  });
});

