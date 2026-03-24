import {
  Box,
  ToggleButtonGroup,
  ToggleButton,
  Tooltip,
  Typography,
  Divider,
  IconButton,
  TextField,
} from '@mui/material';
import {
  Cursor,
  RoadHorizon,
  Car,
  SignIn,
  SignOut,
  Eraser,
  ArrowsClockwise,
  ArrowUp,
} from '@phosphor-icons/react';

const CustomWallIcon = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" style={{ borderRadius: '0px' }}>
    <rect width="100" height="100" fill="#000" />
    <rect x="2" y="2" width="21" height="21" fill="#fff" />
    <rect x="27" y="2" width="46" height="21" fill="#fff" />
    <rect x="77" y="2" width="21" height="21" fill="#fff" />
    <rect x="2" y="27" width="46" height="21" fill="#fff" />
    <rect x="52" y="27" width="46" height="21" fill="#fff" />
    <rect x="2" y="52" width="21" height="21" fill="#fff" />
    <rect x="27" y="52" width="46" height="21" fill="#fff" />
    <rect x="77" y="52" width="21" height="21" fill="#fff" />
    <rect x="2" y="77" width="46" height="21" fill="#fff" />
    <rect x="52" y="77" width="46" height="21" fill="#fff" />
  </svg>
);

const TOOLS = [
  { key: 'select', label: 'Chọn (Select)', icon: Cursor },
  { key: 'road', label: 'Đường đi (Road)', icon: RoadHorizon },
  { key: 'arrow', label: 'Hướng di chuyển (Arrow)', icon: ArrowUp },
  { key: 'wall', label: 'Tường (Wall)', icon: CustomWallIcon },
  { key: 'slot', label: 'Chỗ đỗ xe (Slot)', icon: Car },
  { key: 'entry', label: 'Cổng vào (Entry 2×2)', icon: SignIn },
  { key: 'exit', label: 'Cổng ra (Exit 2×2)', icon: SignOut },
  { key: 'eraser', label: 'Xóa (Eraser)', icon: Eraser },
];

const TOOL_LABELS = Object.fromEntries(TOOLS.map((t) => [t.key, t.label]));

export default function EditorToolbar({
  activeTool,
  onToolChange,
  slotOrientation,
  onRotateSlot,
}) {
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        px: 2,
        py: 1,
        borderBottom: '1px solid',
        borderColor: 'grey.200',
        backgroundColor: '#FFFFFF',
        flexWrap: 'wrap',
      }}
    >
      <ToggleButtonGroup
        value={activeTool}
        exclusive
        onChange={(_, val) => { if (val) onToolChange(val); }}
        size="small"
        sx={{
          '& .MuiToggleButton-root': {
            px: 1.5,
            py: 0.75,
            textTransform: 'none',
            borderColor: 'grey.300',
            '&.Mui-selected': {
              backgroundColor: 'primary.lighter',
              color: 'primary.dark',
              borderColor: 'primary.main',
              '&:hover': {
                backgroundColor: 'primary.light',
              },
            },
          },
        }}
      >
        {TOOLS.map((tool) => {
          const Icon = tool.icon;
          return (
            <ToggleButton key={tool.key} value={tool.key}>
              <Tooltip title={tool.label} arrow>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                  <Icon size={18} weight={activeTool === tool.key ? 'fill' : 'regular'} />
                </Box>
              </Tooltip>
            </ToggleButton>
          );
        })}
      </ToggleButtonGroup>

      {/* Slot rotation */}
      {activeTool === 'slot' && (
        <>
          <Divider orientation="vertical" flexItem />
          <Tooltip title="Xoay slot (R)" arrow>
            <IconButton size="small" onClick={onRotateSlot} color="primary">
              <ArrowsClockwise size={18} />
            </IconButton>
          </Tooltip>
          <Typography variant="caption" color="text.secondary">
            {slotOrientation === 'horizontal' ? 'Ngang (1×2)' : 'Dọc (2×1)'}
          </Typography>
        </>
      )}

      <Box sx={{ flex: 1 }} />
      <Typography variant="caption" sx={{ color: 'grey.500' }}>
        {TOOL_LABELS[activeTool] || ''}
      </Typography>
    </Box>
  );
}
