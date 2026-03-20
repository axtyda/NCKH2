import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AdminLayout } from './AdminLayout';
import SidebarNavigation from './SidebarNavigation';

vi.mock('./SidebarNavigation', () => ({
  __esModule: true,
  default: ({ onToggle, isExpanded }) => (
    <div>
      <button type="button" onClick={onToggle}>
        {isExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
      </button>
    </div>
  ),
}));

describe('AdminLayout', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders children inside the content area', () => {
    render(
      <AdminLayout>
        <div>Inner content</div>
      </AdminLayout>,
    );
    expect(screen.getByText('Inner content')).toBeInTheDocument();
  });

  it('toggles sidebar expanded state and persists to localStorage', () => {
    const getItemSpy = vi.spyOn(window.localStorage.__proto__, 'getItem').mockReturnValue('true');
    const setItemSpy = vi.spyOn(window.localStorage.__proto__, 'setItem');

    render(
      <AdminLayout>
        <div>Test</div>
      </AdminLayout>,
    );

    const toggleButton = screen.getByRole('button', { name: /collapse sidebar/i });
    fireEvent.click(toggleButton);

    expect(setItemSpy).toHaveBeenCalledWith('adminSidebarExpanded', 'false');
    expect(getItemSpy).toHaveBeenCalledWith('adminSidebarExpanded');
  });
});

