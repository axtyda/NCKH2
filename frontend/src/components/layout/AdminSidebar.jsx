import { useState } from 'react';
import {
  Drawer,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Divider,
  Box,
  Tooltip,
} from '@mui/material';
import { House, Warehouse, MapTrifold, IdentificationCard, WifiHigh, Car, ClipboardText, Users, CreditCard, DoorOpen } from '@phosphor-icons/react';

const DRAWER_WIDTH = 240;
const DRAWER_COLLAPSED_WIDTH = 56;

const menuItems = [
  { key: 'home', label: 'Trang chủ', icon: House },
  { key: 'users', label: 'Quản lý người dùng', icon: Users },
  { key: 'memberships', label: 'Quản lý gói thành viên', icon: CreditCard },
  { key: 'lots', label: 'Quản lý bãi giữ xe', icon: Warehouse },
  { key: 'zones', label: 'Quản lý khu vực đỗ xe', icon: MapTrifold },
  { key: 'cards', label: 'Quản lý thẻ RFID', icon: IdentificationCard },
  { key: 'devices', label: 'Quản lý thiết bị IoT', icon: WifiHigh },
  { key: 'sessions', label: 'Quản lý phiên đỗ xe', icon: Car },
  { key: 'gate-control', label: 'Cổng ra/vào', icon: DoorOpen },
  { key: 'auditlog', label: 'Nhật ký hệ thống', icon: ClipboardText },
];

export default function AdminSidebar({ expanded = true, currentPage, onNavigate }) {
  const width = expanded ? DRAWER_WIDTH : DRAWER_COLLAPSED_WIDTH;

  return (
    <Drawer
      variant="permanent"
      sx={{
        width,
        flexShrink: 0,
        '& .MuiDrawer-paper': {
          width,
          boxSizing: 'border-box',
          top: 'var(--grid-sm)', // below TitleBar
          height: 'calc(100vh - var(--grid-sm))',
          overflowX: 'hidden',
          transition: 'width 0.2s ease',
          borderRight: '1px solid',
          borderColor: 'grey.300',
          backgroundColor: '#FFFFFF',
        },
      }}
    >
      <Box sx={{ mt: 1 }}>
        <List disablePadding>
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentPage === item.key;
            return (
              <Tooltip
                key={item.key}
                title={!expanded ? item.label : ''}
                placement="right"
                arrow
              >
                <ListItemButton
                  selected={isActive}
                  onClick={() => onNavigate(item.key)}
                  sx={{
                    minHeight: 44,
                    px: expanded ? 2 : 1.5,
                    justifyContent: expanded ? 'initial' : 'center',
                    borderRadius: expanded ? '0 24px 24px 0' : '50%',
                    mx: expanded ? 0 : 0.5,
                    my: 0.5,
                    '&.Mui-selected': {
                      backgroundColor: 'primary.lighter',
                      color: 'primary.dark',
                      '& .MuiListItemIcon-root': { color: 'primary.dark' },
                    },
                    '&:hover': {
                      backgroundColor: 'grey.100',
                    },
                  }}
                >
                  <ListItemIcon
                    sx={{
                      minWidth: 0,
                      mr: expanded ? 2 : 0,
                      justifyContent: 'center',
                      color: isActive ? 'primary.dark' : 'grey.600',
                    }}
                  >
                    <Icon size={22} weight={isActive ? 'fill' : 'regular'} />
                  </ListItemIcon>
                  {expanded && (
                    <ListItemText
                      primary={item.label}
                      primaryTypographyProps={{
                        fontSize: '0.875rem',
                        fontWeight: isActive ? 600 : 400,
                        noWrap: true,
                      }}
                    />
                  )}
                </ListItemButton>
              </Tooltip>
            );
          })}
        </List>
      </Box>
    </Drawer>
  );
}
