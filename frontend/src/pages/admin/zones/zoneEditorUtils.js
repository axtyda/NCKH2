export function getGridGateId(lotId, zoneId, cellType, position) {
  const normalizedType = String(cellType || "gate").trim().toLowerCase();
  return `GATE-${lotId}-${zoneId}-${normalizedType}-${position.row}-${position.column}`;
}

function getStableSlotTargetId(zoneId, itemData) {
  const slotId = typeof itemData?.slot_id === "string" ? itemData.slot_id.trim() : "";
  if (slotId) return slotId;

  const slotNumber =
    itemData?.slotNumber != null ? String(itemData.slotNumber).trim() : "";
  if (zoneId && slotNumber) {
    return `SLOT-${zoneId}-${slotNumber}`;
  }

  return slotNumber;
}

export function buildDeviceAssignmentUpdate({ lotId, zoneId, cellType, position, itemData }) {
  const update = {
    grid_position: { row: position.row, column: position.column },
  };

  if (cellType === "slot") {
    const slotId = getStableSlotTargetId(zoneId, itemData);
    update.target = {
      kind: "slot",
      lot_id: lotId,
      zone_id: zoneId,
      slot_id: slotId,
    };
    return update;
  }

  if (cellType === "entry" || cellType === "exit") {
    update.target = {
      kind: "gate",
      lot_id: lotId,
      zone_id: zoneId,
      gate_id: getGridGateId(lotId, zoneId, cellType, position),
    };
    return update;
  }

  update.target = {
    kind: "zone",
    lot_id: lotId,
    zone_id: zoneId,
  };
  return update;
}

export function buildDeviceUnassignUpdate({ lotId, zoneId }) {
  return {
    grid_position: null,
    target: {
      kind: "zone",
      lot_id: lotId,
      zone_id: zoneId,
      slot_id: null,
      gate_id: null,
    },
  };
}

export function serializeLayoutForBackend(layoutData, slots) {
  const slotCellSet = new Set();
  (slots || []).forEach((slot) => {
    const sr = slot.position.row;
    const sc = slot.position.column;
    const sRows = slot.span?.rows || 1;
    const sCols = slot.span?.cols || 2;
    for (let i = 0; i < sRows; i += 1) {
      for (let j = 0; j < sCols; j += 1) {
        slotCellSet.add(`${sr + i},${sc + j}`);
      }
    }
  });

  const protectedCells = new Set();
  (layoutData || []).forEach((item) => {
    if (item.type === "entry" || item.type === "exit") {
      const sr = item.position.row;
      const sc = item.position.column;
      const sRows = item.span?.rows || 2;
      const sCols = item.span?.cols || 2;
      for (let i = 0; i < sRows; i += 1) {
        for (let j = 0; j < sCols; j += 1) {
          protectedCells.add(`${sr + i},${sc + j}`);
        }
      }
    }
    if (item.type === "arrow") {
      protectedCells.add(`${item.position.row},${item.position.column}`);
    }
  });

  return (layoutData || [])
    .filter((item) => {
      if (item.type !== "road") return true;
      const key = `${item.position.row},${item.position.column}`;
      return !slotCellSet.has(key) && !protectedCells.has(key);
    })
    .map((item) => ({
      row: item.position.row,
      column: item.position.column,
      type: item.type === "arrow" ? "road" : item.type,
      span: item.span,
      ...(item.direction ? { direction: item.direction } : {}),
    }));
}

export function getGateStatusCommand(device) {
  const command = device?.latest_output?.command || device?.output?.command || "";
  if (command === "open_gate") return "open";
  if (command === "close_gate") return "close";
  return command;
}
