import { useMemo } from 'react';
import { Box, Tooltip } from '@mui/material';

/**
 * Read-only grid for picking a device's target cell.
 * Renders the zone's layout grid and highlights cells based on device role.
 * - highlightType='slot': highlights slot cells
 * - highlightType='entry_exit': highlights entry/exit cells
 */

const CELL_SIZE = 28;
const GAP = 1;

const CELL_COLORS = {
  road: '#E0E0E0',
  wall: '#424242',
  empty: '#FAFAFA',
  entry: '#2E7D32',
  exit: '#C62828',
  slot_available: '#BBDEFB',
  slot_occupied: '#FFCDD2',
  highlight: '#FFF176',
  selected: '#00A76F',
};

export default function DeviceGridPicker({ zone, highlightType, selectedTarget, onSelectTarget }) {
  const layout = zone?.mapLayout || {};
  const rows = layout.row || 10;
  const cols = layout.column || 20;
  const layoutData = layout.layoutData || [];
  const slots = layout.slots || [];

  // Build a lookup map: "row,col" -> { type, item }
  const cellMap = useMemo(() => {
    const map = {};

    // Layout data (roads, walls, entries, exits)
    for (const item of layoutData) {
      const r = item.row;
      const c = item.column;
      const span = item.span || {};
      const itemRows = (item.type === 'entry' || item.type === 'exit') ? (span.rows || 2) : 1;
      const itemCols = (item.type === 'entry' || item.type === 'exit') ? (span.cols || 2) : 1;
      for (let dr = 0; dr < itemRows; dr++) {
        for (let dc = 0; dc < itemCols; dc++) {
          map[`${r + dr},${c + dc}`] = { type: item.type, item, isAnchor: dr === 0 && dc === 0 };
        }
      }
    }

    // Slots
    for (const slot of slots) {
      const r = slot.position?.row;
      const c = slot.position?.column;
      if (r == null || c == null) continue;
      const span = slot.span || { rows: 1, cols: 2 };
      const sRows = span.rows || 1;
      const sCols = span.cols || 2;
      for (let dr = 0; dr < sRows; dr++) {
        for (let dc = 0; dc < sCols; dc++) {
          map[`${r + dr},${c + dc}`] = {
            type: 'slot',
            item: slot,
            isAnchor: dr === 0 && dc === 0,
          };
        }
      }
    }

    return map;
  }, [layoutData, slots]);

  function handleCellClick(r, c) {
    const cell = cellMap[`${r},${c}`];
    if (!cell) return;

    if (highlightType === 'slot' && cell.type === 'slot' && cell.isAnchor) {
      const slot = cell.item;
      const slotId = slot.slot_id || slot.slotNumber;
      onSelectTarget({
        kind: 'slot',
        slot_id: slotId,
        row: r,
        col: c,
      });
    }

    if (highlightType === 'entry_exit' && (cell.type === 'entry' || cell.type === 'exit') && cell.isAnchor) {
      const gateId = cell.item.id || `${cell.type}-${r}-${c}`;
      onSelectTarget({
        kind: 'gate',
        gate_id: gateId,
        gateType: cell.type,
        row: r,
        col: c,
      });
    }
  }

  function getCellStyle(r, c) {
    const cell = cellMap[`${r},${c}`];
    const isSelected =
      selectedTarget &&
      selectedTarget.row === r &&
      selectedTarget.col === c;

    if (isSelected) {
      return { backgroundColor: CELL_COLORS.selected, cursor: 'pointer', border: '2px solid #004B50' };
    }

    if (!cell) return { backgroundColor: CELL_COLORS.empty };

    const isHighlight =
      (highlightType === 'slot' && cell.type === 'slot') ||
      (highlightType === 'entry_exit' && (cell.type === 'entry' || cell.type === 'exit'));

    if (isHighlight) {
      return { backgroundColor: CELL_COLORS.highlight, cursor: 'pointer', border: '1px solid #F9A825' };
    }

    switch (cell.type) {
      case 'road': return { backgroundColor: CELL_COLORS.road };
      case 'wall': return { backgroundColor: CELL_COLORS.wall };
      case 'entry': return { backgroundColor: CELL_COLORS.entry, opacity: 0.4 };
      case 'exit': return { backgroundColor: CELL_COLORS.exit, opacity: 0.4 };
      case 'slot': return { backgroundColor: CELL_COLORS.slot_available, opacity: 0.5 };
      default: return { backgroundColor: CELL_COLORS.empty };
    }
  }

  function getCellTooltip(r, c) {
    const cell = cellMap[`${r},${c}`];
    if (!cell) return '';
    if (cell.type === 'slot') {
      const slot = cell.item;
      return `Slot ${slot.slot_id || slot.slotNumber} (${r},${c})`;
    }
    if (cell.type === 'entry') return `Entry (${r},${c})`;
    if (cell.type === 'exit') return `Exit (${r},${c})`;
    return cell.type;
  }

  return (
    <Box
      sx={{
        overflow: 'auto',
        border: '1px solid',
        borderColor: 'grey.200',
        borderRadius: 1,
        p: 1,
        backgroundColor: '#fff',
        maxHeight: 350,
      }}
    >
      <Box
        sx={{
          display: 'grid',
          gridTemplateRows: `repeat(${rows}, ${CELL_SIZE}px)`,
          gridTemplateColumns: `repeat(${cols}, ${CELL_SIZE}px)`,
          gap: `${GAP}px`,
        }}
      >
        {Array.from({ length: rows }, (_, ri) =>
          Array.from({ length: cols }, (_, ci) => {
            const r = ri + 1;
            const c = ci + 1;
            const style = getCellStyle(r, c);
            const tip = getCellTooltip(r, c);
            return (
              <Tooltip key={`${r},${c}`} title={tip} arrow placement="top">
                <Box
                  onClick={() => handleCellClick(r, c)}
                  sx={{
                    width: CELL_SIZE,
                    height: CELL_SIZE,
                    borderRadius: '2px',
                    transition: 'all 0.1s',
                    '&:hover': { opacity: 0.8, transform: 'scale(1.05)' },
                    ...style,
                  }}
                />
              </Tooltip>
            );
          })
        )}
      </Box>
    </Box>
  );
}
