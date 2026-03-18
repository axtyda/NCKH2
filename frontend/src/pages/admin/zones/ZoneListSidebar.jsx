import { useState } from 'react';
import {
  Box,
  List,
  ListItemButton,
  ListItemText,
  ListItemSecondaryAction,
  IconButton,
  Typography,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Chip,
  Divider,
} from '@mui/material';
import { Plus, TrashSimple, MapPin } from '@phosphor-icons/react';

export default function ZoneListSidebar({
  zones = [],
  selectedZoneId,
  onSelectZone,
  onCreateClick,
  onDeleteZone,
  loading,
}) {
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await onDeleteZone(deleteTarget.zone_id);
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }

  return (
    <Box
      sx={{
        width: 280,
        minWidth: 280,
        borderRight: '1px solid',
        borderColor: 'grey.300',
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        backgroundColor: '#FAFBFC',
      }}
    >
      {/* Header */}
      <Box sx={{ px: 2, py: 1.5, borderBottom: '1px solid', borderColor: 'grey.200' }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'grey.700', mb: 1 }}>
          Danh sách khu vực
        </Typography>
        <Button
          variant="contained"
          size="small"
          startIcon={<Plus size={16} weight="bold" />}
          onClick={onCreateClick}
          fullWidth
          sx={{ textTransform: 'none' }}
        >
          Thêm khu vực
        </Button>
      </Box>

      {/* Zone list */}
      <Box sx={{ flex: 1, overflow: 'auto' }}>
        {zones.length === 0 && !loading && (
          <Box sx={{ p: 3, textAlign: 'center' }}>
            <MapPin size={40} weight="thin" style={{ color: '#919EAB', marginBottom: 8 }} />
            <Typography variant="body2" color="text.secondary">
              Chưa có khu vực nào
            </Typography>
          </Box>
        )}
        <List disablePadding>
          {zones.map((zone) => {
            const zoneId = zone.zone_id || zone.zoneID;
            const isSelected = selectedZoneId === zoneId;
            return (
              <ListItemButton
                key={zoneId}
                selected={isSelected}
                onClick={() => onSelectZone(zone)}
                sx={{
                  py: 1.5,
                  px: 2,
                  '&.Mui-selected': {
                    backgroundColor: 'primary.lighter',
                    borderLeft: '3px solid',
                    borderColor: 'primary.main',
                  },
                }}
              >
                <ListItemText
                  primary={zone.zoneName}
                  secondary={`Tầng ${zone.floor} • ${zone.totalSpace || 0} chỗ`}
                  primaryTypographyProps={{
                    fontSize: '0.875rem',
                    fontWeight: isSelected ? 600 : 400,
                  }}
                  secondaryTypographyProps={{ fontSize: '0.75rem' }}
                />
                <ListItemSecondaryAction>
                  <IconButton
                    edge="end"
                    size="small"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteTarget(zone);
                    }}
                    sx={{
                      color: 'grey.400',
                      '&:hover': { color: 'error.main' },
                    }}
                  >
                    <TrashSimple size={16} />
                  </IconButton>
                </ListItemSecondaryAction>
              </ListItemButton>
            );
          })}
        </List>
      </Box>

      {/* Delete confirmation */}
      <Dialog open={!!deleteTarget} onClose={() => setDeleteTarget(null)}>
        <DialogTitle>Xóa khu vực</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Bạn có chắc muốn xóa khu vực <strong>"{deleteTarget?.zoneName}"</strong>?
            Thao tác này không thể hoàn tác.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)} color="inherit">
            Hủy
          </Button>
          <Button
            onClick={handleConfirmDelete}
            color="error"
            variant="contained"
            disabled={deleting}
          >
            {deleting ? 'Đang xóa…' : 'Xóa'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
