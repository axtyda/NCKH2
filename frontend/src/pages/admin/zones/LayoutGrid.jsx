import { useState, useMemo, useCallback } from 'react';
import {
  Box, Typography, Popover, Button, IconButton, Dialog, DialogTitle,
  DialogContent, DialogActions, TextField, Divider, Select, MenuItem,
  FormControl, InputLabel, Chip, Stack, Alert,
} from '@mui/material';
import { TrashSimple, ArrowUp, WifiHigh, WifiSlash, LinkSimple, LinkBreak } from '@phosphor-icons/react';
import { controlDevice } from '../../../services/api/deviceService';
import { getGateStatusCommand } from './zoneEditorUtils';
import './LayoutGrid.css';

const CELL_SIZE = 40; // Base size in pixels

export default function LayoutGrid({
  rows = 10,
  columns = 20,
  layoutData = [],
  slots = [],
  activeTool = 'select',
  slotOrientation = 'horizontal',
  onLayoutChange,
  onSlotsChange,
  // IoT device props
  devices = [],
  isDeviceOnline = () => false,
  onDeviceAssign,
  onDeviceUnassign,
  onToggleSlotOccupancy,
  canToggleSlotOccupancy = () => true,
  canAssignDevice = () => true,
}) {
  const [zoom, setZoom] = useState(1);
  const [isPainting, setIsPainting] = useState(false);
  const [hoverPos, setHoverPos] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const [anchorEl, setAnchorEl] = useState(null);
  const [pendingSlot, setPendingSlot] = useState(null);
  const [pendingArrow, setPendingArrow] = useState(null);
  const [assigningDevice, setAssigningDevice] = useState(false);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const selectedSlotCanToggle =
    selectedItem?.type === 'slot' ? canToggleSlotOccupancy(selectedItem.data) : false;
  const selectedItemCanAssignDevice =
    selectedItem && ['slot', 'entry', 'exit'].includes(selectedItem.type)
      ? canAssignDevice(selectedItem.type, selectedItem.data)
      : true;

  // Drag state for moving components via HTML5 drag
  const [draggingItem, setDraggingItem] = useState(null);

  // Helper for dynamic car colors
  const getCarColor = useCallback((name) => {
    if (!name) return '#EF4444';
    const colors = ['#EF4444', '#3B82F6', '#10B981', '#F59E0B', '#8B5CF6'];
    const code = name.charCodeAt(name.length - 1) || 0;
    return colors[code % colors.length];
  }, []);

  // --- Build a layered grid: base layer (roads) + overlay layer (slots, arrows, entry, exit, walls) ---
  const gridState = useMemo(() => {
    const grid = Array(rows).fill(null).map(() => Array(columns).fill(null));

    // 1. Fill layoutData (roads, walls, entry, exit, arrows)
    layoutData.forEach((item, index) => {
      const { type, position, span } = item;
      const sr = position.row - 1;
      const sc = position.column - 1;
      const sRows = span?.rows || 1;
      const sCols = span?.cols || 1;

      for (let i = 0; i < sRows; i++) {
        for (let j = 0; j < sCols; j++) {
          if (sr + i < rows && sc + j < columns) {
            if (type === 'road') {
              if (grid[sr + i][sc + j] === null) {
                grid[sr + i][sc + j] = {
                  type, id: `layout-${index}`, isOrigin: i === 0 && j === 0, data: item,
                };
              }
            } else {
              grid[sr + i][sc + j] = {
                type, id: `layout-${index}`, isOrigin: i === 0 && j === 0, data: item,
              };
            }
          }
        }
      }
    });

    // 2. Fill slots (overlay on top of roads)
    slots.forEach((slot, index) => {
      const sr = slot.position.row - 1;
      const sc = slot.position.column - 1;
      const sRows = slot.span?.rows || 1;
      const sCols = slot.span?.cols || 2;

      for (let i = 0; i < sRows; i++) {
        for (let j = 0; j < sCols; j++) {
          if (sr + i < rows && sc + j < columns) {
            grid[sr + i][sc + j] = {
              type: 'slot',
              id: slot.slot_id || `temp-slot-${index}`,
              isOrigin: i === 0 && j === 0,
              data: slot,
            };
          }
        }
      }
    });

    return grid;
  }, [rows, columns, layoutData, slots]);

  // --- Interaction Handlers ---

  function checkSpanAvailability(r, c, sRows, sCols, ignoreSlotData = null) {
    if (r < 0 || c < 0 || r + sRows > rows || c + sCols > columns) return false;
    for (let i = 0; i < sRows; i++) {
      for (let j = 0; j < sCols; j++) {
        const cell = gridState[r + i][c + j];
        if (!cell) continue;
        if (cell.type === 'road') continue;
        if (ignoreSlotData && cell.data === ignoreSlotData) continue;
        return false;
      }
    }
    return true;
  }

  const applyToolAt = useCallback((r, c) => {
    if (r < 0 || c < 0 || r >= rows || c >= columns) return;
    const pos = { row: r + 1, column: c + 1 };

    if (activeTool === 'eraser') {
      const cell = gridState[r][c];
      if (!cell) return;
      if (cell.type === 'slot') {
        onSlotsChange(prevSlots => prevSlots.filter((s) => s !== cell.data));
      } else {
        onLayoutChange(prevLayout => prevLayout.filter((l) => l !== cell.data));
      }
    } else if (activeTool === 'road' || activeTool === 'wall') {
      const cell = gridState[r][c];
      if (cell && cell.type !== 'road') return;
      if (cell && activeTool === 'road') return;
      const newItem = { type: activeTool, position: pos, span: { rows: 1, cols: 1 } };
      
      onLayoutChange(prevLayout => {
        const filtered = prevLayout.filter(l => !(l.position.row === pos.row && l.position.column === pos.column && l.type === 'road'));
        return [...filtered, newItem];
      });
    } else if (activeTool === 'arrow') {
      const cell = gridState[r][c];
      if (cell && cell.type !== 'road') return;
      setPendingArrow({ r, c });
    } else if (activeTool === 'slot') {
      const sRows = slotOrientation === 'vertical' ? 2 : 1;
      const sCols = slotOrientation === 'horizontal' ? 2 : 1;
      if (!checkSpanAvailability(r, c, sRows, sCols)) return;
      setPendingSlot({ r, c, sRows, sCols });
    } else if (activeTool === 'entry' || activeTool === 'exit') {
      if (!checkSpanAvailability(r, c, 2, 2)) return;
      const newItem = { type: activeTool, position: pos, span: { rows: 2, cols: 2 } };
      onLayoutChange(prevLayout => {
        const filtered = prevLayout.filter((l) => l.type !== activeTool);
        return [...filtered, newItem];
      });
    }
  }, [activeTool, gridState, layoutData, slots, slotOrientation, rows, columns, onLayoutChange, onSlotsChange]);

  const handleConfirmSlot = (name) => {
    if (!pendingSlot) return;
    const { r, c, sRows, sCols } = pendingSlot;
    const pos = { row: r + 1, column: c + 1 };
    const newSlot = {
      slotNumber: name,
      slot_type: 'regular',
      status: 'available',
      position: pos,
      span: { rows: sRows, cols: sCols },
    };
    onSlotsChange([...slots, newSlot]);
    setPendingSlot(null);
    setIsPainting(false);
  };

  // --- HTML5 Drag and Drop for moving components ---
  const handleDragStart = (e, cell) => {
    if (activeTool !== 'select' || !cell || cell.type === 'empty') {
      e.preventDefault();
      return;
    }
    // Close popover when dragging starts
    setAnchorEl(null);
    setSelectedItem(null);

    let source = 'layout';
    let index = layoutData.indexOf(cell.data);
    if (cell.type === 'slot') {
      source = 'slot';
      index = slots.indexOf(cell.data);
    }

    setDraggingItem({ source, index, data: cell.data });

    // Pass source and index as payload
    e.dataTransfer.setData('application/json', JSON.stringify({ source, index }));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e, r, c) => {
    if (activeTool !== 'select') return;
    e.preventDefault(); // allow drop
    e.dataTransfer.dropEffect = 'move';
    if (!hoverPos || hoverPos.r !== r || hoverPos.c !== c) {
      setHoverPos({ r, c }); // show valid/invalid preview
    }
  };

  const handleDragEnd = () => {
    setDraggingItem(null);
    setHoverPos(null);
  };

  const handleDrop = (e, targetR, targetC) => {
    e.preventDefault();
    if (activeTool !== 'select') return;

    const payloadStr = e.dataTransfer.getData('application/json');
    if (!payloadStr) return;

    const payload = JSON.parse(payloadStr);
    const { source, index } = payload;

    let movingData = null;
    let sRows = 1;
    let sCols = 1;

    if (source === 'slot') {
      movingData = slots[index];
      if (!movingData) return;
      sRows = movingData.span?.rows || 1;
      sCols = movingData.span?.cols || 2;
    } else {
      movingData = layoutData[index];
      if (!movingData) return;
      sRows = movingData.span?.rows || 1;
      sCols = movingData.span?.cols || 1;
    }

    if (checkSpanAvailability(targetR, targetC, sRows, sCols, movingData)) {
      if (source === 'slot') {
        const newSlots = slots.map((s, i) => i === index ? { ...s, position: { row: targetR + 1, column: targetC + 1 } } : s);
        onSlotsChange(newSlots);
      } else {
        const targetPos = { row: targetR + 1, column: targetC + 1 };
        const filteredLayout = layoutData.filter((l, i) => {
          if (i === index) return true;
          if (l.position.row !== targetPos.row || l.position.column !== targetPos.column) return true;
          if (l.type === movingData.type) return false;
          if (movingData.type === 'arrow' && l.type === 'road') return false;
          return true;
        });
        const newLayout = filteredLayout.map(l => l === movingData ? { ...l, position: targetPos } : l);
        onLayoutChange(newLayout);
      }
    }
    setHoverPos(null);
    setDraggingItem(null);
  };

  // --- Click handler for Popovers ---
  // We use onClick instead of down/up to avoid conflicts with native drag
  const handleCellClick = (e, cell, r, c) => {
    if (activeTool === 'select') {
      if (cell) {
        setSelectedItem(cell);
        setAnchorEl(e.currentTarget);
      } else {
        setSelectedItem(null);
        setAnchorEl(null);
      }
    }
  };

  // --- Painting handlers (Road/Wall/Eraser/New Slot) ---
  const handlePointerDown = (e, r, c) => {
    if (activeTool === 'select') return; // Selection/dragging/clicking handled by HTML5 drag and onClick
    if (e.button !== 0) return; // Only trigger for left clicks to prevent context menu anomalies

    e.target.releasePointerCapture?.(e.pointerId);
    setIsPainting(true);
    applyToolAt(r, c);
  };

  const handlePointerEnter = (e, r, c) => {
    if (activeTool === 'select') return; // Drag hover handled by handleDragOver

    // Failsafe for stuck painting state (e.g. released mouse outside window)
    if (isPainting && e.buttons !== 1) {
      setIsPainting(false);
      return;
    }

    setHoverPos({ r, c });
    if (isPainting && e.buttons === 1 && (activeTool === 'road' || activeTool === 'eraser')) {
      applyToolAt(r, c);
    }
  };

  const handlePointerUp = () => {
    setIsPainting(false);
  };

  // --- Rendering Helpers ---
  const renderPreviewOverlay = () => {
    if (!hoverPos) return null;
    
    let sRows = 1, sCols = 1;
    let validate = false;
    let ignoreData = null;

    if (activeTool === 'slot') {
      sRows = slotOrientation === 'vertical' ? 2 : 1;
      sCols = slotOrientation === 'horizontal' ? 2 : 1;
      validate = true;
    } else if (activeTool === 'entry' || activeTool === 'exit') {
      sRows = 2; sCols = 2;
      validate = true;
    } else if (activeTool === 'select' && draggingItem) {
      sRows = draggingItem.data.span?.rows || 1;
      sCols = draggingItem.data.span?.cols || (draggingItem.source === 'slot' ? 2 : 1);
      if (draggingItem.data.type === 'entry' || draggingItem.data.type === 'exit') { sRows = 2; sCols = 2; }
      validate = true;
      ignoreData = draggingItem.data;
    }

    if (!validate) return null;

    const { r, c } = hoverPos;
    const isValid = checkSpanAvailability(r, c, sRows, sCols, ignoreData);
    const bgColor = isValid ? 'rgba(34, 197, 94, 0.15)' : 'rgba(255, 86, 48, 0.15)';
    const borderColor = isValid ? 'rgba(34, 197, 94, 0.5)' : 'rgba(255, 86, 48, 0.5)';

    return (
      <div
        style={{
          position: 'absolute',
          top: r * CELL_SIZE * zoom,
          left: c * CELL_SIZE * zoom,
          width: sCols * CELL_SIZE * zoom,
          height: sRows * CELL_SIZE * zoom,
          backgroundColor: bgColor,
          border: `2px solid ${borderColor}`,
          borderRadius: '8px',
          pointerEvents: 'none',
          zIndex: 50,
          boxSizing: 'border-box',
          boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
        }}
      />
    );
  };

  return (
    <Box
      className="layout-grid-container"
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
    >
      <div
        className="layout-grid"
        style={{
          position: 'relative',
          gridTemplateRows: `repeat(${rows}, ${CELL_SIZE * zoom}px)`,
          gridTemplateColumns: `repeat(${columns}, ${CELL_SIZE * zoom}px)`,
          width: columns * CELL_SIZE * zoom,
          height: rows * CELL_SIZE * zoom,
          backgroundSize: `${CELL_SIZE * zoom}px ${CELL_SIZE * zoom}px`
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        {renderPreviewOverlay()}
        {Array.from({ length: rows }).map((_, r) =>
          Array.from({ length: columns }).map((_, c) => {
            const cell = gridState[r][c];
            const isOrigin = cell && cell.isOrigin;
            const isSelected = selectedItem && cell && cell.id === selectedItem.id;
            const isBeingDragged = draggingItem && cell?.data === draggingItem.data;

            let cellContent = null;
            if (isOrigin) {
              if (cell.type === 'slot') {
                if (cell.data.isOccupied) {
                  const color = getCarColor(cell.data.slotNumber);
                  cellContent = (
                    <div className="car-graphic" style={{ backgroundColor: color }}>
                      <div className="car-windshield"></div>
                      <div className="car-roof-group">
                        <div className="car-roof"></div>
                      </div>
                      <div className="car-rear-window"></div>
                    </div>
                  );
                } else {
                  cellContent = cell.data.slotNumber || 'P';
                }
              } else if (cell.type === 'entry') {
                cellContent = 'ENTRY';
              } else if (cell.type === 'exit') {
                cellContent = 'EXIT';
              } else if (cell.type === 'arrow') {
                let deg = 0;
                if (cell.data.direction === 'right') deg = 90;
                if (cell.data.direction === 'down') deg = 180;
                if (cell.data.direction === 'left') deg = 270;
                cellContent = <ArrowUp size={24 * zoom} weight="bold" style={{ transform: `rotate(${deg}deg)` }} />;
              }
            }

            const needsWrapper = cell && cell.type !== 'road' && cell.type !== 'empty';

            // Find assigned device for this cell
            const assignedDevice = isOrigin && cell && (cell.type === 'slot' || cell.type === 'entry' || cell.type === 'exit')
              ? devices.find(d => {
                if (!d.grid_position) return false;
                return d.grid_position.row === (r + 1) && d.grid_position.column === (c + 1);
              })
              : null;
            const deviceOnline = assignedDevice ? isDeviceOnline(assignedDevice) : false;

            const isDraggable = activeTool === 'select' && isOrigin && cell && cell.type !== 'empty';

            return (
              <div
                key={`${r}-${c}`}
                className={`grid-cell ${cell ? `cell-${cell.type}` : 'cell-empty'} ${isSelected ? 'cell-selected' : ''} ${isBeingDragged ? 'cell-dragging' : ''}`}
                data-orientation={cell?.data?.span?.cols > cell?.data?.span?.rows ? 'horizontal' : 'vertical'}
                onClick={(e) => handleCellClick(e, cell, r, c)}
                onPointerDown={(e) => handlePointerDown(e, r, c)}
                onPointerEnter={(e) => handlePointerEnter(e, r, c)}
                onDragOver={(e) => handleDragOver(e, r, c)}
                onDrop={(e) => handleDrop(e, r, c)}
                draggable={isDraggable}
                onDragStart={(e) => isDraggable && handleDragStart(e, cell)}
                onDragEnd={handleDragEnd}
                style={{
                  gridRow: isOrigin ? `${r + 1} / span ${cell.data.span?.rows || (cell.type === 'slot' ? 1 : (cell.type === 'entry' || cell.type === 'exit' ? 2 : 1))}` : undefined,
                  gridColumn: isOrigin ? `${c + 1} / span ${cell.data.span?.cols || (cell.type === 'slot' ? 2 : (cell.type === 'entry' || cell.type === 'exit' ? 2 : 1))}` : undefined,
                  display: (!cell || isOrigin) ? 'flex' : 'none',
                  cursor: isDraggable ? 'grab' : 'inherit'
                }}
              >
                {needsWrapper && isOrigin ? (
                  <div
                    className="cell-content-wrapper"
                    style={{
                      fontSize: cell.type === 'slot' ? `${12 * zoom}px` : `${14 * zoom}px`,
                    }}
                  >
                    {cellContent}
                    {/* IoT device indicator dot */}
                    {assignedDevice && (
                      <div className={`device-indicator ${deviceOnline ? 'device-online' : 'device-offline'}`} />
                    )}
                  </div>
                ) : (
                  // For Roads or other items without wrapper, just render content if any
                  isOrigin ? cellContent : null
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Select Popover */}
      <Popover
        open={Boolean(anchorEl) && Boolean(selectedItem)}
        anchorEl={anchorEl}
        onClose={() => { setAnchorEl(null); setSelectedItem(null); }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        transformOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Box sx={{ p: 2, minWidth: 240, maxWidth: 320 }}>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>
            {selectedItem?.type === 'slot' ? 'Chi tiết chỗ đỗ xe' : `Chi tiết: ${selectedItem?.type?.toUpperCase()}`}
          </Typography>
          {selectedItem?.type === 'slot' && (
            <>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                ID: {selectedItem?.data?.slotNumber} <br />
                Loại: {selectedItem?.data?.slot_type} <br />
                Trạng thái hoạt động: {selectedItem?.data?.status} <br />
                Đang có xe: <strong>{selectedItem?.data?.isOccupied ? 'CÓ XE' : 'TRỐNG'}</strong>
              </Typography>
              <Button
                variant="outlined"
                color="primary"
                size="small"
                fullWidth
                sx={{ mb: 1 }}
                disabled={!selectedSlotCanToggle}
                onClick={() => {
                  onToggleSlotOccupancy?.(selectedItem.data);
                  setAnchorEl(null);
                  setSelectedItem(null);
                }}
              >
                {selectedItem.data.isOccupied ? 'Đánh dấu trống' : 'Đánh dấu có xe'}
              </Button>
              {!selectedSlotCanToggle && (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                  Luu bo cuc truoc khi cap nhat trang thai o do
                </Typography>
              )}
              {false && !selectedSlotCanToggle && (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                  LÆ°u bá»‘ cá»¥c trÆ°á»›c khi cáº­p nháº­t tráº¡ng thÃ¡i Ã´ Ä‘á»—
                </Typography>
              )}
            </>
          )}

          {/* Gate Control Section */}
          {(selectedItem?.type === 'entry' || selectedItem?.type === 'exit') && (
            <Box sx={{ mb: 2 }}>
              <Divider sx={{ mb: 1.5 }}>Điều khiển Cổng</Divider>
              {(() => {
                const pos = selectedItem?.data?.position;
                const cellDevice = pos ? devices.find(d => d.grid_position?.row === pos.row && d.grid_position?.column === pos.column) : null;
                const isOnline = cellDevice ? isDeviceOnline(cellDevice) : false;

                if (!cellDevice) {
                  return <Alert severity="warning" sx={{ fontSize: '0.75rem' }}>Chưa gán thiết bị điều khiển cổng</Alert>;
                }

                // Get latest output from DB to show "assumed" status, although true status requires deeper hardware sync
                const lastCmd = getGateStatusCommand(cellDevice);
                const gateStatus = lastCmd === 'open' ? 'Đang Mở' : (lastCmd === 'close' ? 'Đang Đóng' : 'Không rõ');

                return (
                  <Box>
                    <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1, px: 1, py: 0.5, bgcolor: 'grey.50', borderRadius: 1 }}>
                      <Typography variant="body2">Trạng thái:</Typography>
                      <Chip label={gateStatus} color={lastCmd === 'open' ? 'success' : (lastCmd === 'close' ? 'error' : 'default')} size="small" />
                    </Stack>
                    <Stack direction="row" spacing={1}>
                      <Button
                        variant="contained" color="success" size="small" fullWidth disabled={!isOnline}
                        onClick={async () => {
                          try { await controlDevice(cellDevice.device_id, { command: 'open' }); alert('Đã gửi lệnh Mở cổng'); }
                          catch (e) { alert('Lỗi gửi lệnh Mở cổng: ' + e.message); }
                        }}
                      >Mở cổng</Button>
                      <Button
                        variant="contained" color="error" size="small" fullWidth disabled={!isOnline}
                        onClick={async () => {
                          try { await controlDevice(cellDevice.device_id, { command: 'close' }); alert('Đã gửi lệnh Đóng cổng'); }
                          catch (e) { alert('Lỗi gửi lệnh Đóng cổng: ' + e.message); }
                        }}
                      >Đóng cổng</Button>
                    </Stack>
                    {!isOnline && <Typography variant="caption" color="error" sx={{ mt: 0.5, display: 'block', textAlign: 'center' }}>Thiết bị đang offline</Typography>}
                  </Box>
                );
              })()}
            </Box>
          )}

          {/* IoT Device Section */}
          {(selectedItem?.type === 'slot' || selectedItem?.type === 'entry' || selectedItem?.type === 'exit') && (
            <>
              <Divider sx={{ my: 1.5 }}>Thiết bị IoT</Divider>
              {(() => {
                const pos = selectedItem?.data?.position;
                const cellDevice = pos
                  ? devices.find(d => d.grid_position?.row === pos.row && d.grid_position?.column === pos.column)
                  : null;

                if (cellDevice) {
                  const online = isDeviceOnline(cellDevice);
                  return (
                    <Box sx={{ mb: 1 }}>
                      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 0.5 }}>
                        <Chip
                          icon={online ? <WifiHigh size={12} weight="fill" /> : <WifiSlash size={12} />}
                          label={online ? 'Online' : 'Offline'}
                          color={online ? 'success' : 'default'}
                          size="small"
                          variant="outlined"
                        />
                      </Stack>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{cellDevice.name || cellDevice.device_id}</Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        ID: {cellDevice.device_id}
                      </Typography>
                      <Button
                        variant="outlined"
                        color="warning"
                        size="small"
                        fullWidth
                        startIcon={<LinkBreak size={14} />}
                        sx={{ mt: 1, textTransform: 'none' }}
                        onClick={() => {
                          if (onDeviceUnassign) {
                            onDeviceUnassign(selectedItem.type, cellDevice.device_id, pos, selectedItem.data);
                          }
                          setAnchorEl(null);
                          setSelectedItem(null);
                        }}
                      >
                        Gỡ thiết bị
                      </Button>
                    </Box>
                  );
                }

                // No device assigned — show assign UI
                const compatibleRole = selectedItem?.type === 'slot' ? 'sensor'
                  : (selectedItem?.type === 'entry' || selectedItem?.type === 'exit') ? 'gate_controller'
                    : null;
                const availableDevices = devices.filter(d => {
                  if (compatibleRole && d.role !== compatibleRole) return false;
                  if (d.grid_position) return false; // already assigned elsewhere
                  return true;
                });

                if (!assigningDevice) {
                  return (
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                        Chưa có thiết bị nào được gán
                      </Typography>
                      {!selectedItemCanAssignDevice && (
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                          Luu bo cuc truoc khi gan thiet bi
                        </Typography>
                      )}
                      <Button
                        variant="outlined"
                        color="primary"
                        size="small"
                        fullWidth
                        startIcon={<LinkSimple size={14} />}
                        sx={{ textTransform: 'none' }}
                        disabled={!selectedItemCanAssignDevice}
                        onClick={() => { setAssigningDevice(true); setSelectedDeviceId(''); }}
                      >
                        Gán thiết bị
                      </Button>
                    </Box>
                  );
                }

                return (
                  <Box>
                    {availableDevices.length === 0 ? (
                      <Alert severity="warning" sx={{ fontSize: '0.75rem' }}>
                        Không có thiết bị phù hợp. Vui lòng cấu hình thiết bị ở trang Quản lý Thiết bị IoT trước.
                      </Alert>
                    ) : (
                      <>
                        <FormControl fullWidth size="small" sx={{ mb: 1 }}>
                          <InputLabel>Chọn thiết bị</InputLabel>
                          <Select
                            value={selectedDeviceId}
                            label="Chọn thiết bị"
                            onChange={(e) => setSelectedDeviceId(e.target.value)}
                          >
                            {availableDevices.map(d => (
                              <MenuItem key={d.device_id} value={d.device_id}>
                                <Box>
                                  <Typography variant="body2">{d.name || d.device_id}</Typography>
                                  <Typography variant="caption" color="text.secondary">{d.device_id}</Typography>
                                </Box>
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                        <Stack direction="row" spacing={1}>
                          <Button
                            size="small"
                            variant="contained"
                            disabled={!selectedDeviceId}
                            sx={{ textTransform: 'none', flex: 1 }}
                            onClick={() => {
                              if (onDeviceAssign && selectedDeviceId && pos) {
                                onDeviceAssign(selectedItem.type, selectedDeviceId, pos, selectedItem.data);
                              }
                              setAssigningDevice(false);
                              setSelectedDeviceId('');
                              setAnchorEl(null);
                              setSelectedItem(null);
                            }}
                          >
                            Xác nhận
                          </Button>
                          <Button
                            size="small"
                            color="inherit"
                            sx={{ textTransform: 'none' }}
                            onClick={() => { setAssigningDevice(false); setSelectedDeviceId(''); }}
                          >
                            Hủy
                          </Button>
                        </Stack>
                      </>
                    )}
                  </Box>
                );
              })()}
            </>
          )}

          <Button
            variant="outlined"
            color="error"
            startIcon={<TrashSimple />}
            size="small"
            fullWidth
            sx={{ mt: 1 }}
            onClick={() => {
              if (selectedItem.type === 'slot') {
                onSlotsChange(slots.filter(s => s !== selectedItem.data));
              } else {
                onLayoutChange(layoutData.filter(l => l !== selectedItem.data));
              }
              setAnchorEl(null);
              setSelectedItem(null);
            }}
          >
            Xóa
          </Button>
        </Box>
      </Popover>

      {/* Slot Naming Dialog */}
      <Dialog open={Boolean(pendingSlot)} onClose={() => { setPendingSlot(null); setIsPainting(false); }}>
        <DialogTitle>Tên chỗ đỗ xe</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            Nhập tên ô đỗ xe (ví dụ: 1, 2, 3, 4, ...)
          </Typography>
          <TextField
            autoFocus
            margin="dense"
            label="Tên ô đỗ"
            placeholder="1,2,..."
            fullWidth
            variant="outlined"
            id="slot-name-input"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                const name = e.target.value.trim();
                if (name) handleConfirmSlot(name);
              }
            }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { setPendingSlot(null); setIsPainting(false); }}>Hủy</Button>
          <Button onClick={() => {
            const input = document.getElementById('slot-name-input');
            const val = input?.value?.trim();
            if (val) handleConfirmSlot(val);
          }} variant="contained">Lưu</Button>
        </DialogActions>
      </Dialog>

      {/* Arrow Direction Dialog */}
      <Dialog open={Boolean(pendingArrow)} onClose={() => { setPendingArrow(null); setIsPainting(false); }}>
        <DialogTitle>Chọn hướng mũi tên</DialogTitle>
        <DialogContent sx={{ display: 'flex', gap: 2, justifyContent: 'center', pb: 2 }}>
          {['up', 'down', 'left', 'right'].map(dir => (
            <IconButton
              key={dir}
              color="primary"
              sx={{ border: '1px solid', borderColor: 'divider', borderRadius: '8px' }}
              onClick={() => {
                const { r, c } = pendingArrow;
                const pos = { row: r + 1, column: c + 1 };
                const newItem = { type: 'arrow', position: pos, span: { rows: 1, cols: 1 }, direction: dir };
                
                onLayoutChange(prevLayout => {
                  const filtered = prevLayout.filter((l) => {
                    if (l.position.row !== pos.row || l.position.column !== pos.column) return true;
                    return l.type !== 'arrow' && l.type !== 'road';
                  });
                  return [...filtered, newItem];
                });
                
                setPendingArrow(null);
                setIsPainting(false);
              }}
            >
              <ArrowUp style={{ transform: `rotate(${dir === 'right' ? 90 : dir === 'down' ? 180 : dir === 'left' ? 270 : 0}deg)` }} />
            </IconButton>
          ))}
        </DialogContent>
      </Dialog>
    </Box>
  );
}
