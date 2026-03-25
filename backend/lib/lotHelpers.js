const Lot = require("../models/Lot");

/** LayoutData cell types (1-based coordinates). Entry/exit require span 2×2. */
const LAYOUT_DATA_TYPES = ["road", "wall", "entry", "exit", "walkway", "obstacle", "empty"];
const LAYOUT_DIRECTIONS = ["up", "down", "left", "right"];

/**
 * Get zone from lot by zone_id (string) or zoneID (ObjectId hex)
 */
function getZoneFromLot(lot, zoneId) {
  if (!lot || !lot.zones || !Array.isArray(lot.zones)) return null;
  const z = lot.zones.find(
    (zone) =>
      (zone.zone_id && zone.zone_id === zoneId) ||
      (zone.zoneID && zone.zoneID.toString() === zoneId)
  );
  return z || null;
}

/**
 * Get gate from lot by gate_id (gateID hex or gateName)
 */
function getGateFromLot(lot, gateId) {
  if (!lot || !gateId || typeof gateId !== "string") return null;
  const trimmed = String(gateId).trim();
  if (!trimmed) return null;
  const zones = (lot.zones || []);
  for (const zone of zones) {
    const gates = (zone.gates || []);
    const gate = gates.find(
      (g) =>
        (g.gateID && g.gateID.toString() === trimmed) ||
        (g.gateName && g.gateName === trimmed)
    );
    if (gate) return gate;
  }
  return null;
}

/**
 * Get slot from zone by slot_id or slotNumber
 */
function getSlotFromZone(zone, slotId) {
  if (!zone || !zone.mapLayout || !Array.isArray(zone.mapLayout.slots))
    return null;
  const zoneId = effectiveZoneId(zone);
  const slots = zone.mapLayout.slots;
  const s = slots.find(
    (slot) => {
      const slotNumber = slot.slotNumber != null ? String(slot.slotNumber).trim() : "";
      const stableSlotId =
        zoneId && slotNumber ? `SLOT-${zoneId}-${slotNumber}` : "";

      return (
        (slot.slot_id && slot.slot_id === slotId) ||
        (slotNumber && slotNumber === slotId) ||
        (stableSlotId && stableSlotId === slotId) ||
        (slot.slotID && slot.slotID.toString() === slotId)
      );
    }
  );
  return s || null;
}

/**
 * Resolve lot, zone, slot by lot_id, zone_id, slot_id
 */
async function resolveLotZoneSlot(lotId, zoneId, slotId) {
  const lot = await Lot.findOne({ lot_id: lotId }).lean();
  if (!lot) return { lot: null, zone: null, slot: null };
  const zone = getZoneFromLot(lot, zoneId);
  if (!zone) return { lot, zone: null, slot: null };
  const slot = getSlotFromZone(zone, slotId);
  return { lot, zone, slot };
}

/**
 * Resolve lot and zone only
 */
async function resolveLotZone(lotId, zoneId) {
  const lot = await Lot.findOne({ lot_id: lotId }).lean();
  if (!lot) return { lot: null, zone: null };
  const zone = getZoneFromLot(lot, zoneId);
  return { lot, zone: zone || null };
}

/**
 * Get effective zone_id for a zone (zone_id string or zoneID hex)
 */
function effectiveZoneId(zone) {
  return (zone && (zone.zone_id || (zone.zoneID && zone.zoneID.toString()))) || null;
}

/**
 * Get effective slot_id for a slot
 */
function effectiveSlotId(slot) {
  return (slot && (slot.slot_id || slot.slotNumber || (slot.slotID && slot.slotID.toString()))) || null;
}

/**
 * Resolve the floor number for a new zone based on the current lot and request body.
 * - If body.floor is a valid number, it is used as-is.
 * - If body.floor is missing and floorIntent is "auto-next-upper", use max(existingFloors) + 1 (or 1 if none).
 * - If body.floor is missing and floorIntent is "auto-next-lower", use min(existingFloors) - 1 (or -1 if none).
 * - Otherwise, fall back to 1 (backwards-compatible default).
 */
function resolveZoneFloor(lot, body) {
  if (body && typeof body.floor === "number" && Number.isInteger(body.floor)) {
    return body.floor;
  }

  const zones = (lot && Array.isArray(lot.zones)) ? lot.zones : [];
  const floors = zones
    .map((z) => (typeof z.floor === "number" && Number.isFinite(z.floor) ? z.floor : null))
    .filter((f) => f !== null);

  const hasFloors = floors.length > 0;
  const maxFloor = hasFloors ? Math.max(...floors) : 0;
  const minFloor = hasFloors ? Math.min(...floors) : 0;
  const hasNegative = floors.some((f) => f < 0);
  const intent = body && body.floorIntent;

  if (intent === "auto-next-upper") {
    return hasFloors ? maxFloor + 1 : 1;
  }

  if (intent === "auto-next-lower") {
    if (!hasFloors) {
      return -1;
    }
    if (!hasNegative) {
      return -1;
    }
    return minFloor - 1;
  }

  // Backwards-compatible default when no explicit floor or intent is provided.
  return 1;
}

/**
 * Normalize request position to slot schema { row, column }.
 * Accepts body.position as { x, y } (grid) or { row, column }. Maps x -> column, y -> row.
 * @returns {{ row: number, column: number } | null} null if invalid
 */
function normalizeSlotPosition(body) {
  if (!body || typeof body !== "object") return null;
  const p = body.position;
  if (p && typeof p === "object") {
    if (typeof p.row === "number" && typeof p.column === "number" && Number.isInteger(p.row) && Number.isInteger(p.column)) {
      return { row: p.row, column: p.column };
    }
    if (typeof p.x === "number" && typeof p.y === "number" && Number.isInteger(p.x) && Number.isInteger(p.y)) {
      return { row: p.y, column: p.x };
    }
  }
  return null;
}

/**
 * Get the grid cells occupied by a slot. Uses position + optional span.
 * Default span { rows: 1, cols: 2 } = horizontal 2 cells.
 * @param {object} slot - Slot with position and optional span
 * @returns {{ row: number, col: number }[]} Array of cells (1-based)
 */
function getSlotCells(slot) {
  if (!slot || !slot.position || typeof slot.position.row !== "number" || typeof slot.position.column !== "number") {
    return [];
  }
  const r = slot.position.row;
  const c = slot.position.column;
  const span = slot.span || { rows: 1, cols: 2 };
  const rows = Math.max(1, Math.floor(Number(span.rows)) || 1);
  const cols = Math.max(1, Math.floor(Number(span.cols)) || 2);

  const cells = [];
  for (let dr = 0; dr < rows; dr++) {
    for (let dc = 0; dc < cols; dc++) {
      cells.push({ row: r + dr, col: c + dc });
    }
  }
  return cells;
}

/**
 * Get grid cells occupied by a layoutData item. Road/wall: 1 cell; entry/exit with span 2×2: 4 cells.
 * @param {object} item - layoutData item { row, column, type, span? }
 * @returns {{ row: number, col: number }[]}
 */
function getLayoutDataCells(item) {
  if (!item || typeof item.row !== "number" || typeof item.column !== "number") return [];
  const r = item.row;
  const c = item.column;
  const isEntryExit = item.type === "entry" || item.type === "exit";
  const span = item.span || {};
  const rows = isEntryExit ? (span.rows === 2 ? 2 : 1) : 1;
  const cols = isEntryExit ? (span.cols === 2 ? 2 : 1) : 1;

  const cells = [];
  for (let dr = 0; dr < rows; dr++) {
    for (let dc = 0; dc < cols; dc++) {
      cells.push({ row: r + dr, col: c + dc });
    }
  }
  return cells;
}

/**
 * Validate layoutData: structure, type enum, bounds (1-based). Entry/exit require span 2×2.
 * @param {Array} layoutData - mapLayout.layoutData
 * @param {number} rows - grid rows
 * @param {number} cols - grid columns
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
function validateLayoutData(layoutData, rows, cols) {
  if (!Array.isArray(layoutData)) {
    return { ok: false, reason: "layoutData must be an array" };
  }
  const minR = 1;
  const minC = 1;
  const maxR = Math.max(0, Math.floor(Number(rows)) || 0);
  const maxC = Math.max(0, Math.floor(Number(cols)) || 0);

  for (let i = 0; i < layoutData.length; i++) {
    const item = layoutData[i];
    if (!item || typeof item !== "object") {
      return { ok: false, reason: `layoutData[${i}] must be an object` };
    }
    const r = item.row;
    const c = item.column;
    if (typeof r !== "number" || typeof c !== "number" || !Number.isInteger(r) || !Number.isInteger(c)) {
      return { ok: false, reason: `layoutData[${i}] must have integer row and column` };
    }
    if (!item.type || !LAYOUT_DATA_TYPES.includes(item.type)) {
      return { ok: false, reason: `layoutData[${i}] type must be one of: ${LAYOUT_DATA_TYPES.join(", ")}` };
    }
    if (item.direction !== undefined) {
      if (item.type !== "road") {
        return { ok: false, reason: `layoutData[${i}] direction is only allowed for type road` };
      }
      if (typeof item.direction !== "string" || !LAYOUT_DIRECTIONS.includes(item.direction)) {
        return { ok: false, reason: `layoutData[${i}] direction must be one of: ${LAYOUT_DIRECTIONS.join(", ")}` };
      }
    }
    if (item.type === "entry" || item.type === "exit") {
      const span = item.span || {};
      if (span.rows !== 2 || span.cols !== 2) {
        return { ok: false, reason: `layoutData[${i}] entry/exit must have span { rows: 2, cols: 2 }` };
      }
    }
    const cells = getLayoutDataCells(item);
    for (const cell of cells) {
      if (cell.row < minR || cell.row > maxR || cell.col < minC || cell.col > maxC) {
        return { ok: false, reason: `layoutData[${i}] cell (${cell.row},${cell.col}) out of bounds [1,${maxR}]x[1,${maxC}]` };
      }
    }
  }
  return { ok: true };
}

/**
 * Check if any two layoutData items share at least one grid cell.
 * @param {Array} layoutData - mapLayout.layoutData
 * @returns {boolean} true if there is overlap within layoutData itself
 */
function layoutDataItemsOverlap(layoutData) {
  if (!Array.isArray(layoutData)) return false;
  const occupied = new Set();
  for (const item of layoutData) {
    for (const cell of getLayoutDataCells(item)) {
      const key = `${cell.row},${cell.col}`;
      if (occupied.has(key)) return true;
      occupied.add(key);
    }
  }
  return false;
}

/**
 * Validate exactly one entry and one exit in layoutData, each with span 2×2.
 * @param {Array} layoutData - mapLayout.layoutData
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
function validateEntryExit(layoutData) {
  if (!Array.isArray(layoutData)) return { ok: false, reason: "layoutData must be an array" };
  const entries = layoutData.filter((item) => item && item.type === "entry");
  const exits = layoutData.filter((item) => item && item.type === "exit");
  if (entries.length === 0) return { ok: false, reason: "layoutData must contain exactly one entry" };
  if (entries.length > 1) return { ok: false, reason: "layoutData must contain exactly one entry" };
  if (exits.length === 0) return { ok: false, reason: "layoutData must contain exactly one exit" };
  if (exits.length > 1) return { ok: false, reason: "layoutData must contain exactly one exit" };
  const entry = entries[0];
  const exit = exits[0];
  const spanOk = (item) => item.span && item.span.rows === 2 && item.span.cols === 2;
  if (!spanOk(entry)) return { ok: false, reason: "entry must have span { rows: 2, cols: 2 }" };
  if (!spanOk(exit)) return { ok: false, reason: "exit must have span { rows: 2, cols: 2 }" };
  return { ok: true };
}

/**
 * Check if any layoutData cell overlaps any slot cell.
 * @param {Array} layoutData - mapLayout.layoutData
 * @param {Array} slots - mapLayout.slots
 * @returns {boolean} true if there is overlap
 */
function layoutDataConflictsWithSlots(layoutData, slots) {
  if (!Array.isArray(layoutData) || !Array.isArray(slots)) return false;
  const layoutCells = new Set();
  for (const item of layoutData) {
    for (const cell of getLayoutDataCells(item)) {
      layoutCells.add(`${cell.row},${cell.col}`);
    }
  }
  for (const slot of slots) {
    for (const cell of getSlotCells(slot)) {
      if (layoutCells.has(`${cell.row},${cell.col}`)) return true;
    }
  }
  return false;
}

/**
 * Check if any two slots share a grid cell.
 * @param {Array} slots - mapLayout.slots
 * @returns {boolean} true if at least one pair overlaps
 */
function slotsOverlap(slots) {
  if (!Array.isArray(slots)) return false;
  for (let i = 0; i < slots.length; i++) {
    const cellsI = new Set(getSlotCells(slots[i]).map((c) => `${c.row},${c.col}`));
    for (let j = i + 1; j < slots.length; j++) {
      for (const cell of getSlotCells(slots[j])) {
        if (cellsI.has(`${cell.row},${cell.col}`)) return true;
      }
    }
  }
  return false;
}

/**
 * Validate slotNumber format: digits only (e.g. "1", "2", "12").
 * Business rule: zone letter (A,B,C) comes from zone; slot stores only the number.
 * @param {string} slotNumber - Trimmed slot number
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
function validateSlotNumber(slotNumber) {
  if (typeof slotNumber !== "string" || !slotNumber) {
    return { ok: false, reason: "slotNumber is required" };
  }
  if (!/^\d+$/.test(slotNumber)) {
    return { ok: false, reason: "slotNumber must contain digits only (e.g. 1, 2, 12)" };
  }
  return { ok: true };
}

/**
 * Check if slotNumber already exists in zone (case-sensitive).
 * @param {object} zone - Zone with mapLayout.slots
 * @param {string} slotNumber - Slot number to check
 * @param {number} [excludeIndex] - Optional index to exclude (for update flows)
 * @returns {boolean}
 */
function hasDuplicateSlotNumberInZone(zone, slotNumber, excludeIndex) {
  const slots = (zone.mapLayout && zone.mapLayout.slots) || [];
  const trimmed = String(slotNumber || "").trim();
  if (!trimmed) return false;
  return slots.some((s, i) => {
    if (excludeIndex !== undefined && i === excludeIndex) return false;
    return (s.slotNumber || "").toString().trim() === trimmed;
  });
}

/**
 * Check if a new slot can be added to the zone: lot capacity, no duplicate grid position, no duplicate slotNumber.
 * Per-zone capacity = slot count in zone bounded by lot capacity (total slots in lot must not exceed lot.capacity).
 * @param {object} lot - Lot document (with zones)
 * @param {object} zone - Zone object (from getZoneFromLot)
 * @param {{ row: number, column: number }} position - Normalized position
 * @param {string} [slotNumber] - Slot number; if provided, must be unique within zone
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
function canAddSlotToZone(lot, zone, position, slotNumber) {
  if (!lot || !zone) return { ok: false, reason: "Lot or zone not found" };
  const capacity = typeof lot.capacity === "number" && Number.isInteger(lot.capacity) ? lot.capacity : 0;
  const slotsInLot = (lot.zones || []).reduce(
    (sum, z) => sum + ((z.mapLayout && z.mapLayout.slots) || []).length,
    0
  );
  if (slotsInLot >= capacity) {
    return { ok: false, reason: "Lot capacity reached" };
  }
  const existingSlots = (zone.mapLayout && zone.mapLayout.slots) || [];
  const hasPositionConflict = existingSlots.some(
    (s) => s.position && s.position.row === position.row && s.position.column === position.column
  );
  if (hasPositionConflict) {
    return { ok: false, reason: "Slot already exists at this grid position in the zone" };
  }
  if (slotNumber != null && slotNumber !== "") {
    const trimmed = String(slotNumber).trim();
    if (trimmed && hasDuplicateSlotNumberInZone(zone, trimmed)) {
      return { ok: false, reason: "Slot number already exists in this zone" };
    }
  }
  return { ok: true };
}

module.exports = {
  LAYOUT_DATA_TYPES,
  getZoneFromLot,
  getGateFromLot,
  getSlotFromZone,
  resolveLotZoneSlot,
  resolveLotZone,
  effectiveZoneId,
  effectiveSlotId,
  resolveZoneFloor,
  normalizeSlotPosition,
  canAddSlotToZone,
  validateSlotNumber,
  hasDuplicateSlotNumberInZone,
  getSlotCells,
  getLayoutDataCells,
  validateLayoutData,
  validateEntryExit,
  layoutDataItemsOverlap,
  layoutDataConflictsWithSlots,
  slotsOverlap,
};
