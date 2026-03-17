import { useEffect, useState } from 'react';
import SidebarNavigation from './SidebarNavigation';

export function AdminLayout({ children, activeNavId, onNavigate }) {
  const [isExpanded, setIsExpanded] = useState(true);

  // On first mount, default to expanded, but restore last-used state if available
  useEffect(() => {
    try {
      const stored = window.localStorage?.getItem('adminSidebarExpanded');
      if (stored === 'true' || stored === 'false') {
        setIsExpanded(stored === 'true');
      }
    } catch {
      // Ignore persistence failures and stay with default
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage?.setItem('adminSidebarExpanded', String(isExpanded));
    } catch {
      // Ignore persistence failures
    }
  }, [isExpanded]);

  return (
    <div
      style={{
        display: 'flex',
        height: '100%',
        backgroundColor: 'var(--color-bg-body, #0B0F19)',
      }}
    >
      <SidebarNavigation
        isExpanded={isExpanded}
        onToggle={() => setIsExpanded((prev) => !prev)}
        activeItemId={activeNavId}
        onNavigate={onNavigate}
      />
      <div
        style={{
          flex: 1,
          overflow: 'auto',
          padding: 'var(--grid-sm)',
        }}
      >
        {children}
      </div>
    </div>
  );
}

