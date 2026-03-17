import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import SidebarNavigation from './SidebarNavigation';

describe('SidebarNavigation', () => {
  it('renders all nine items with labels in expanded mode', () => {
    render(<SidebarNavigation isExpanded={true} onToggle={() => {}} />);
    const labels = [
      'Dashboard',
      'Zones & layout',
      'Devices',
      'Users',
      'Membership',
      'Rate/pricing',
      'Session/Operations',
    ];
    for (const label of labels) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });

  it('does not render item labels in minimalized mode', () => {
    render(<SidebarNavigation isExpanded={false} onToggle={() => {}} />);
    const labels = [
      'Dashboard',
      'Zones & layout',
      'Devices',
      'Users',
      'Membership',
      'Rate/pricing',
      'Settings',
      'Audit log',
      'Session/Operations',
    ];
    for (const label of labels) {
      expect(screen.queryByText(label)).toBeNull();
    }
  });

  it('calls onToggle when Toggle Menu button is clicked', () => {
    const onToggle = vi.fn();
    render(<SidebarNavigation isExpanded={true} onToggle={onToggle} />);
    const toggleButton = screen.getByRole('button', { name: /toggle menu/i });
    fireEvent.click(toggleButton);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('invokes onNavigate with correct id when an item is clicked', () => {
    const onNavigate = vi.fn();
    render(
      <SidebarNavigation
        isExpanded={true}
        onToggle={() => {}}
        activeItemId="dashboard"
        onNavigate={onNavigate}
      />,
    );
    const devicesButton = screen.getByRole('button', { name: 'Devices' });
    fireEvent.click(devicesButton);
    expect(onNavigate).toHaveBeenCalledWith('devices');
  });

  it('sets aria-current="page" on the active item', () => {
    render(
      <SidebarNavigation
        isExpanded={true}
        onToggle={() => {}}
        activeItemId="users"
      />,
    );
    const usersButton = screen.getByRole('button', { name: /users/i });
    expect(usersButton).toHaveAttribute('aria-current', 'page');
  });

  it('exposes bottom-right buttons for audit log and settings', () => {
    const onNavigate = vi.fn();
    render(<SidebarNavigation isExpanded={true} onToggle={() => {}} onNavigate={onNavigate} />);

    const auditButton = screen.getByRole('button', { name: /audit log/i });
    const settingsButton = screen.getByRole('button', { name: /settings/i });

    fireEvent.click(auditButton);
    fireEvent.click(settingsButton);

    expect(onNavigate).toHaveBeenNthCalledWith(1, 'audit-log');
    expect(onNavigate).toHaveBeenNthCalledWith(2, 'settings');
  });
});

