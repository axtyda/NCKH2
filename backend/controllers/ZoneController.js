const Lot = require("../models/Lot");
const Device = require("../models/Device");
const {
  getZoneFromLot,
  getSlotFromZone,
  effectiveZoneId,
  effectiveSlotId,
  resolveZoneFloor,
  normalizeSlotPosition,
  canAddSlotToZone,
  validateSlotNumber,
  hasDuplicateSlotNumberInZone,
  getSlotCells,
  validateLayoutData,
  validateEntryExit,
  layoutDataItemsOverlap,
  layoutDataConflictsWithSlots,
  slotsOverlap,
} = require("../lib/lotHelpers");
const { saveLotWithRetry, ConcurrentModificationError, slotArrayFilters } = require("../lib/lotConcurrency");
const auditLog = require("../lib/auditLog");

function toPlain(obj) {
  return obj && typeof obj.toObject === "function" ? obj.toObject() : (obj != null ? { ...obj } : obj);
}

const SLOT_TYPES = ["regular", "compact", "electric", "disabled", "VIP", "motorcycle"];

const ALLOWED_FLOOR_INTENTS = ["auto-next-upper", "auto-next-lower"];
const ARCHIVED_LOT_MUTATION_MESSAGE = "Lot is archived and cannot be modified";
const DEFAULT_GRID_ROWS = 10;
const DEFAULT_GRID_COLUMNS = 20;
const MAX_GRID_DIMENSION = 100;

function rejectArchivedLotMutation(res, lot) {
  if (lot && lot.status === "archived") {
    res.status(409).json({ message: ARCHIVED_LOT_MUTATION_MESSAGE });
    return true;
  }
  return false;
}

function validateZoneName(zoneName) {
  if (zoneName === undefined) return null;
  if (typeof zoneName !== "string" || zoneName.trim() === "") {
    return "zoneName must be a non-empty string";
  }
  return null;
}

function validateZoneFloor(floor) {
  if (floor === undefined) return null;
  const parsedFloor = Number(floor);
  if (!Number.isFinite(parsedFloor) || !Number.isInteger(parsedFloor)) {
    return "Invalid floor: must be an integer number";
  }
  return parsedFloor;
}

function validateZoneTotalSpace(totalSpace) {
  if (totalSpace === undefined) return null;
  const parsed = Number(totalSpace);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 0) {
    return "totalSpace must be an integer greater than or equal to 0";
  }
  return parsed;
}

function validateGridDimensions(rows, cols) {
  if (!Number.isInteger(rows) || !Number.isInteger(cols)) {
    return `row and column must be integers between 1 and ${MAX_GRID_DIMENSION}`;
  }
  if (rows < 1 || cols < 1) {
    return "row and column must be at least 1";
  }
  if (rows > MAX_GRID_DIMENSION || cols > MAX_GRID_DIMENSION) {
    return `row and column must be at most ${MAX_GRID_DIMENSION}`;
  }
  return null;
}

function buildStableSlotId(zoneId, slot, index) {
  if (slot && typeof slot.slot_id === "string" && slot.slot_id.trim()) {
    return slot.slot_id.trim();
  }
  const slotNumber = slot && slot.slotNumber != null ? String(slot.slotNumber).trim() : "";
  if (slotNumber) {
    return `SLOT-${zoneId}-${slotNumber}`;
  }
  return `SLOT-${zoneId}-${index + 1}`;
}

function mergeIncomingSlotsWithExisting(existingSlots, incomingSlots, zoneId) {
  const existingBySlotId = new Map();
  const existingBySlotNumber = new Map();
  (existingSlots || []).forEach((slot) => {
    if (slot && typeof slot.slot_id === "string" && slot.slot_id.trim()) {
      existingBySlotId.set(slot.slot_id.trim(), slot);
    }
    const slotNumber = slot && slot.slotNumber != null ? String(slot.slotNumber).trim() : "";
    if (slotNumber) {
      existingBySlotNumber.set(slotNumber, slot);
    }
  });

  return (incomingSlots || []).map((slot, index) => {
    const slotId = slot && typeof slot.slot_id === "string" ? slot.slot_id.trim() : "";
    const slotNumber = slot && slot.slotNumber != null ? String(slot.slotNumber).trim() : "";
    const existing =
      (slotId && existingBySlotId.get(slotId)) ||
      (slotNumber && existingBySlotNumber.get(slotNumber)) ||
      null;

    return {
      ...slot,
      slot_id: buildStableSlotId(zoneId, existing || slot, index),
      slotID: existing?.slotID || slot.slotID,
      status: existing?.status || slot.status || "available",
      isOccupied: existing ? existing.isOccupied === true : slot.isOccupied === true,
      reserved_until: existing?.reserved_until ?? slot.reserved_until,
      reserved_session_id: existing?.reserved_session_id ?? slot.reserved_session_id,
    };
  });
}

/**
 * Get zone letter by index: 0→A, 1→B, … 25→Z, 26→AA, 27→AB, etc. (Excel-style column naming)
 */
function getZoneLetterByIndex(index) {
  if (typeof index !== "number" || index < 0 || !Number.isInteger(index)) return "A";
  if (index < 26) return String.fromCharCode(65 + index);
  return getZoneLetterByIndex(Math.floor(index / 26) - 1) + String.fromCharCode(65 + (index % 26));
}

/**
 * Normalize and validate mapLayout payload (row, column, layoutData, slots). Same rules as createZone.
 * @returns {{ ok: true, mapLayout } | { ok: false, reason: string }}
 */
function normalizeAndValidateMapLayout(raw) {
  const rows = Math.floor(Number(raw?.row));
  const cols = Math.floor(Number(raw?.column));
  const layoutData = Array.isArray(raw?.layoutData) ? raw.layoutData : [];
  const slots = Array.isArray(raw?.slots)
    ? raw.slots.map((s) => ({
        ...s,
        status: s.status || "available",
        isOccupied: s.isOccupied === true,
        slot_type: s.slot_type || "regular",
        position: s.position || { row: 0, column: 0 },
        span: s.span && (s.span.rows != null || s.span.cols != null)
          ? { rows: s.span.rows ?? 1, cols: s.span.cols ?? 2 }
          : { rows: 1, cols: 2 },
      }))
    : [];

  const gridError = validateGridDimensions(rows, cols);
  if (gridError) return { ok: false, reason: gridError };

  const layoutCheck = validateLayoutData(layoutData, rows, cols);
  if (!layoutCheck.ok) return { ok: false, reason: layoutCheck.reason };
  if (layoutDataItemsOverlap(layoutData)) {
    return { ok: false, reason: "layoutData items overlap each other" };
  }
  if (layoutData.length > 0) {
    const entryExitCheck = validateEntryExit(layoutData);
    if (!entryExitCheck.ok) return { ok: false, reason: entryExitCheck.reason };
  }
  for (let i = 0; i < slots.length; i++) {
    const cells = getSlotCells(slots[i]);
    for (const cell of cells) {
      if (cell.row < 1 || cell.row > rows || cell.col < 1 || cell.col > cols) {
        return {
          ok: false,
          reason: `Slot at position (${slots[i].position?.row},${slots[i].position?.column}) has cell (${cell.row},${cell.col}) out of bounds [1,${rows}]x[1,${cols}]`,
        };
      }
    }
  }
  if (layoutDataConflictsWithSlots(layoutData, slots))
    return { ok: false, reason: "layoutData overlaps slot cells" };
  if (slotsOverlap(slots)) return { ok: false, reason: "Slots overlap each other" };
  for (let i = 0; i < slots.length; i++) {
    const sn = (slots[i].slotNumber != null ? String(slots[i].slotNumber) : "").trim();
    const formatCheck = validateSlotNumber(sn);
    if (!formatCheck.ok) {
      return { ok: false, reason: `Slot at index ${i}: ${formatCheck.reason}` };
    }
    for (let j = i + 1; j < slots.length; j++) {
      const sn2 = (slots[j].slotNumber != null ? String(slots[j].slotNumber) : "").trim();
      if (sn && sn2 && sn === sn2) {
        return { ok: false, reason: "Duplicate slot numbers in zone" };
      }
    }
  }
  return { ok: true, mapLayout: { row: rows, column: cols, layoutData, slots } };
}

async function detachDevicesFromZone(lotId, zoneId) {
  if (!lotId || !zoneId) return;

  await Device.updateMany(
    {
      "target.lot_id": lotId,
      "target.zone_id": zoneId,
    },
    {
      $set: {
        target: {
          kind: "lot",
          lot_id: lotId,
        },
      },
      $unset: {
        grid_position: 1,
      },
    }
  );
}

/** Build a new zone object from request body and current lot (for createZone). */
function buildNewZone(lot, body) {
  const layout = body.mapLayout || {
    row: body.dimensions?.rows ?? DEFAULT_GRID_ROWS,
    column: body.dimensions?.cols ?? DEFAULT_GRID_COLUMNS,
    layoutData: [],
    slots: [],
  };
  const zoneId =
    body.zone_id || `ZONE-${(lot.zones || []).length + 1}-${Date.now().toString(36)}`;
  const slots = Array.isArray(layout.slots)
    ? layout.slots.map((s, index) => ({
        ...s,
        status: s.status || "available",
        isOccupied: s.isOccupied === true,
        slot_type: s.slot_type || "regular",
        position: s.position || { row: 0, column: 0 },
        span: s.span && (s.span.rows != null || s.span.cols != null)
          ? { rows: s.span.rows ?? 1, cols: s.span.cols ?? 2 }
          : { rows: 1, cols: 2 },
        slot_id: buildStableSlotId(zoneId, s, index),
      }))
    : [];
  const zones = lot.zones || [];
  return {
    zone_id: zoneId,
    zoneName: body.zoneName != null && String(body.zoneName).trim() !== ""
      ? String(body.zoneName).trim()
      : getZoneLetterByIndex(zones.length),
    floor: resolveZoneFloor(lot, body),
    totalSpace: body.totalSpace ?? (slots.length || 0),
    mapLayout: {
      row: layout.row ?? 0,
      column: layout.column ?? 0,
      layoutData: layout.layoutData || [],
      slots,
    },
    gates: body.gates || [],
    lastUpdated: new Date(),
  };
}

/**
 * GET /api/lots/:lot_id/zones
 */
const getZones = async (req, res) => {
  try {
    const { lot_id } = req.params;
    const lot = await Lot.findOne({ lot_id }).lean();
    if (!lot)
      return res.status(404).json({ message: "Lot not found" });
    const zones = (lot.zones || []).map((z) => ({
      ...z,
      zone_id: effectiveZoneId(z) || z.zone_id,
    }));
    return res.status(200).json({ message: "Zones retrieved", data: zones });
  } catch (error) {
    console.error("Get zones error:", error);
    return res.status(500).json({ message: "Error retrieving zones", error: error.message });
  }
};

/**
 * POST /api/lots/:lot_id/zones
 */
const createZone = async (req, res) => {
  try {
    const { lot_id } = req.params;
    const body = req.body || {};

    // Validate and normalize floor if provided.
    const floorValidation = validateZoneFloor(body.floor);
    if (typeof floorValidation === "string") {
      return res.status(400).json({ message: floorValidation });
    }
    if (floorValidation !== null) {
      body.floor = floorValidation;
    }

    // Validate floorIntent if provided.
    if (body.floorIntent !== undefined) {
      if (typeof body.floorIntent !== "string" || !ALLOWED_FLOOR_INTENTS.includes(body.floorIntent)) {
        return res
          .status(400)
          .json({ message: `Invalid floorIntent: must be one of ${ALLOWED_FLOOR_INTENTS.join(", ")}` });
      }
    }
    const zoneNameError = validateZoneName(body.zoneName);
    if (zoneNameError && body.zoneName !== undefined && String(body.zoneName).trim() !== "") {
      return res.status(400).json({ message: zoneNameError });
    }
    const totalSpaceValidation = validateZoneTotalSpace(body.totalSpace);
    if (typeof totalSpaceValidation === "string") {
      return res.status(400).json({ message: totalSpaceValidation });
    }
    if (totalSpaceValidation !== null) {
      body.totalSpace = totalSpaceValidation;
    }
    const lot = await Lot.findOne({ lot_id });
    if (!lot)
      return res.status(404).json({ message: "Lot not found" });
    if (rejectArchivedLotMutation(res, lot)) return;

    const newZone = buildNewZone(lot, body);
    if (!body.zone_id) {
      body.zone_id = newZone.zone_id;
    }
    const mapLayout = newZone.mapLayout || {};
    const layoutData = Array.isArray(mapLayout.layoutData) ? mapLayout.layoutData : [];
    const slots = mapLayout.slots || [];
    const rows = Math.max(0, Math.floor(Number(mapLayout.row)) || 0);
    const cols = Math.max(0, Math.floor(Number(mapLayout.column)) || 0);

    const gridError = validateGridDimensions(rows, cols);
    if (gridError) {
      return res.status(400).json({ message: gridError });
    }

    const layoutCheck = validateLayoutData(layoutData, rows, cols);
    if (!layoutCheck.ok)
      return res.status(400).json({ message: layoutCheck.reason });
    if (layoutDataItemsOverlap(layoutData))
      return res.status(400).json({ message: "layoutData items overlap each other" });

    if (layoutData.length > 0) {
      const entryExitCheck = validateEntryExit(layoutData);
      if (!entryExitCheck.ok)
        return res.status(400).json({ message: entryExitCheck.reason });
    }

    for (let i = 0; i < slots.length; i++) {
      const cells = getSlotCells(slots[i]);
      for (const cell of cells) {
        if (cell.row < 1 || cell.row > rows || cell.col < 1 || cell.col > cols) {
          return res.status(400).json({
            message: `Slot at position (${slots[i].position?.row},${slots[i].position?.column}) has cell (${cell.row},${cell.col}) out of bounds [1,${rows}]x[1,${cols}]`,
          });
        }
      }
    }

    if (layoutDataConflictsWithSlots(layoutData, slots))
      return res.status(400).json({ message: "layoutData overlaps slot cells" });

    if (slotsOverlap(slots))
      return res.status(400).json({ message: "Slots overlap each other" });

    for (let i = 0; i < slots.length; i++) {
      const sn = (slots[i].slotNumber != null ? String(slots[i].slotNumber) : "").trim();
      const formatCheck = validateSlotNumber(sn);
      if (!formatCheck.ok) {
        return res.status(400).json({ message: `Slot at index ${i}: ${formatCheck.reason}` });
      }
      for (let j = i + 1; j < slots.length; j++) {
        const sn2 = (slots[j].slotNumber != null ? String(slots[j].slotNumber) : "").trim();
        if (sn && sn2 && sn === sn2) {
          return res.status(400).json({ message: "Duplicate slot numbers in zone" });
        }
      }
    }

    if (!lot.zones) lot.zones = [];
    lot.zones.push(newZone);

    await saveLotWithRetry(lot, (fresh) => {
      const reapplyZone = buildNewZone(fresh, body);
      if (!fresh.zones) fresh.zones = [];
      fresh.zones.push(reapplyZone);
    });

    await auditLog.record(req, "create", "zone", null, toPlain(newZone));

    return res.status(201).json({
      message: "Zone created",
      data: newZone,
    });
  } catch (error) {
    if (error instanceof ConcurrentModificationError)
      return res.status(409).json({ message: error.message });
    console.error("Create zone error:", error);
    return res.status(500).json({ message: "Error creating zone", error: error.message });
  }
};

/**
 * GET /api/lots/:lot_id/zones/:zone_id
 */
const getZoneById = async (req, res) => {
  try {
    const { lot_id, zone_id } = req.params;
    const lot = await Lot.findOne({ lot_id }).lean();
    if (!lot) return res.status(404).json({ message: "Lot not found" });
    const zone = getZoneFromLot(lot, zone_id);
    if (!zone) return res.status(404).json({ message: "Zone not found" });
    return res.status(200).json({
      message: "Zone retrieved",
      data: { ...zone, zone_id: effectiveZoneId(zone) },
    });
  } catch (error) {
    console.error("Get zone error:", error);
    return res.status(500).json({ message: "Error retrieving zone", error: error.message });
  }
};

/**
 * PUT /api/lots/:lot_id/zones/:zone_id
 */
const updateZone = async (req, res) => {
  try {
    const { lot_id, zone_id } = req.params;
    const updateData = req.body || {};
    const zoneNameError = validateZoneName(updateData.zoneName);
    if (zoneNameError) {
      return res.status(400).json({ message: zoneNameError });
    }
    const floorValidation = validateZoneFloor(updateData.floor);
    if (typeof floorValidation === "string") {
      return res.status(400).json({ message: floorValidation });
    }
    if (floorValidation !== null) {
      updateData.floor = floorValidation;
    }
    const totalSpaceValidation = validateZoneTotalSpace(updateData.totalSpace);
    if (typeof totalSpaceValidation === "string") {
      return res.status(400).json({ message: totalSpaceValidation });
    }
    if (totalSpaceValidation !== null) {
      updateData.totalSpace = totalSpaceValidation;
    }
    const lot = await Lot.findOne({ lot_id });
    if (!lot) return res.status(404).json({ message: "Lot not found" });
    if (rejectArchivedLotMutation(res, lot)) return;
    const zIndex = (lot.zones || []).findIndex(
      (z) =>
        (z.zone_id && z.zone_id === zone_id) ||
        (z.zoneID && z.zoneID.toString() === zone_id)
    );
    if (zIndex < 0) return res.status(404).json({ message: "Zone not found" });

    const oldZonePlain = toPlain(lot.zones[zIndex]);
    const allowed = ["zoneName", "floor", "totalSpace", "gates"];
    allowed.forEach((key) => {
      if (updateData[key] !== undefined) lot.zones[zIndex][key] = updateData[key];
    });
    lot.zones[zIndex].lastUpdated = new Date();
    lot.markModified('zones');

    await saveLotWithRetry(lot, (fresh) => {
      const fzIndex = (fresh.zones || []).findIndex(
        (z) =>
          (z.zone_id && z.zone_id === zone_id) ||
          (z.zoneID && z.zoneID.toString() === zone_id)
      );
      if (fzIndex < 0) return;
      allowed.forEach((key) => {
        if (updateData[key] !== undefined) fresh.zones[fzIndex][key] = updateData[key];
      });
      fresh.zones[fzIndex].lastUpdated = new Date();
      fresh.markModified('zones');
    });

    const newZonePlain = toPlain(lot.zones[zIndex]);
    await auditLog.record(req, "update", "zone", oldZonePlain, newZonePlain);

    return res.status(200).json({
      message: "Zone updated",
      data: { ...lot.zones[zIndex].toObject(), zone_id: effectiveZoneId(lot.zones[zIndex]) },
    });
  } catch (error) {
    if (error instanceof ConcurrentModificationError)
      return res.status(409).json({ message: error.message });
    console.error("Update zone error:", error);
    return res.status(500).json({ message: "Error updating zone", error: error.message });
  }
};

/**
 * PATCH /api/lots/:lot_id/zones/:zone_id/layout
 * Full replacement of zone mapLayout (row, column, layoutData, slots). Admin-only. Same validation as createZone.
 */
const updateZoneLayout = async (req, res) => {
  try {
    const { lot_id, zone_id } = req.params;
    const body = req.body || {};

    const lot = await Lot.findOne({ lot_id });
    if (!lot) return res.status(404).json({ message: "Lot not found" });
    if (rejectArchivedLotMutation(res, lot)) return;
    const zIndex = (lot.zones || []).findIndex(
      (z) =>
        (z.zone_id && z.zone_id === zone_id) ||
        (z.zoneID && z.zoneID.toString() === zone_id)
    );
    if (zIndex < 0) return res.status(404).json({ message: "Zone not found" });

    const result = normalizeAndValidateMapLayout({
      row: body.row,
      column: body.column,
      layoutData: body.layoutData,
      slots: body.slots,
    });
    if (!result.ok)
      return res.status(400).json({ message: result.reason });

    const oldLayoutPlain = toPlain(lot.zones[zIndex].mapLayout);
    const zoneIdEffective = effectiveZoneId(lot.zones[zIndex]) || zone_id;
    const mergedSlots = mergeIncomingSlotsWithExisting(
      lot.zones[zIndex].mapLayout?.slots || [],
      result.mapLayout.slots,
      zoneIdEffective
    );

    lot.zones[zIndex].mapLayout.row = result.mapLayout.row;
    lot.zones[zIndex].mapLayout.column = result.mapLayout.column;
    lot.zones[zIndex].mapLayout.layoutData = result.mapLayout.layoutData;
    lot.zones[zIndex].mapLayout.slots = mergedSlots;
    lot.zones[zIndex].lastUpdated = new Date();
    lot.markModified('zones');

    await saveLotWithRetry(lot, (fresh) => {
      const fzIndex = (fresh.zones || []).findIndex(
        (z) =>
          (z.zone_id && z.zone_id === zone_id) ||
          (z.zoneID && z.zoneID.toString() === zone_id)
      );
      if (fzIndex < 0) return;
      const freshZoneIdEffective = effectiveZoneId(fresh.zones[fzIndex]) || zone_id;
      const freshMergedSlots = mergeIncomingSlotsWithExisting(
        fresh.zones[fzIndex].mapLayout?.slots || [],
        result.mapLayout.slots,
        freshZoneIdEffective
      );
      fresh.zones[fzIndex].mapLayout.row = result.mapLayout.row;
      fresh.zones[fzIndex].mapLayout.column = result.mapLayout.column;
      fresh.zones[fzIndex].mapLayout.layoutData = result.mapLayout.layoutData;
      fresh.zones[fzIndex].mapLayout.slots = freshMergedSlots;
      fresh.zones[fzIndex].lastUpdated = new Date();
      fresh.markModified('zones');
    });

    await auditLog.record(req, "update", "zone", { zone_id: zoneIdEffective, mapLayout: oldLayoutPlain }, { zone_id: zoneIdEffective, mapLayout: { ...result.mapLayout, slots: mergedSlots } });

    return res.status(200).json({
      message: "Zone layout updated",
      data: { ...lot.zones[zIndex].toObject(), zone_id: effectiveZoneId(lot.zones[zIndex]) },
    });
  } catch (error) {
    if (error instanceof ConcurrentModificationError)
      return res.status(409).json({ message: error.message });
    console.error("Update zone layout error:", error);
    return res.status(500).json({ message: "Error updating zone layout", error: error.message });
  }
};

/**
 * DELETE /api/lots/:lot_id/zones/:zone_id
 */
const deleteZone = async (req, res) => {
  try {
    const { lot_id, zone_id } = req.params;
    const lot = await Lot.findOne({ lot_id });
    if (!lot) return res.status(404).json({ message: "Lot not found" });
    if (rejectArchivedLotMutation(res, lot)) return;
    const zIndex = (lot.zones || []).findIndex(
      (z) =>
        (z.zone_id && z.zone_id === zone_id) ||
        (z.zoneID && z.zoneID.toString() === zone_id)
    );
    if (zIndex < 0) return res.status(404).json({ message: "Zone not found" });
    const deletedZonePlain = toPlain(lot.zones[zIndex]);
    const deletedZoneId = effectiveZoneId(lot.zones[zIndex]) || zone_id;
    lot.zones.splice(zIndex, 1);

    await saveLotWithRetry(lot, (fresh) => {
      const fzIndex = (fresh.zones || []).findIndex(
        (z) =>
          (z.zone_id && z.zone_id === zone_id) ||
          (z.zoneID && z.zoneID.toString() === zone_id)
      );
      if (fzIndex >= 0) fresh.zones.splice(fzIndex, 1);
    });
    await detachDevicesFromZone(lot_id, deletedZoneId);

    await auditLog.record(req, "delete", "zone", deletedZonePlain, null);

    return res.status(200).json({ message: "Zone deleted" });
  } catch (error) {
    if (error instanceof ConcurrentModificationError)
      return res.status(409).json({ message: error.message });
    console.error("Delete zone error:", error);
    return res.status(500).json({ message: "Error deleting zone", error: error.message });
  }
};

/**
 * GET /api/lots/:lot_id/zones/:zone_id/slots
 */
const getSlots = async (req, res) => {
  try {
    const { lot_id, zone_id } = req.params;
    const lot = await Lot.findOne({ lot_id }).lean();
    if (!lot) return res.status(404).json({ message: "Lot not found" });
    const zone = getZoneFromLot(lot, zone_id);
    if (!zone) return res.status(404).json({ message: "Zone not found" });
    const slots = (zone.mapLayout && zone.mapLayout.slots) || [];
    const data = slots.map((s) => ({
      ...s,
      slot_id: effectiveSlotId(s),
      slot_type: s.slot_type || "regular",
    }));
    return res.status(200).json({ message: "Slots retrieved", data });
  } catch (error) {
    console.error("Get slots error:", error);
    return res.status(500).json({ message: "Error retrieving slots", error: error.message });
  }
};

/**
 * POST /api/lots/:lot_id/zones/:zone_id/slots
 * Create a single slot in the zone (admin only). Position via body.position as { x, y } or { row, column }.
 */
const createSlotStandalone = async (req, res) => {
  try {
    const { lot_id, zone_id } = req.params;
    const body = req.body || {};

    const slotNumber = typeof body.slotNumber === "string" ? body.slotNumber.trim() : "";
    const slotNumberCheck = validateSlotNumber(slotNumber);
    if (!slotNumberCheck.ok) {
      return res.status(400).json({ message: slotNumberCheck.reason });
    }
    const SLOT_NUMBER_MAX_LENGTH = 64;
    if (slotNumber.length > SLOT_NUMBER_MAX_LENGTH) {
      return res.status(400).json({ message: `slotNumber must be at most ${SLOT_NUMBER_MAX_LENGTH} characters` });
    }

    const position = normalizeSlotPosition(body);
    if (!position) {
      return res.status(400).json({ message: "position is required and must be { x, y } or { row, column } (integers)" });
    }

    if (body.slot_type !== undefined && !SLOT_TYPES.includes(body.slot_type)) {
      return res.status(400).json({ message: `slot_type must be one of: ${SLOT_TYPES.join(", ")}` });
    }
    if (body.status !== undefined && !["available", "unavailable", "reserved"].includes(body.status)) {
      return res.status(400).json({ message: "status must be one of: available, unavailable, reserved" });
    }

    const lot = await Lot.findOne({ lot_id });
    if (!lot) return res.status(404).json({ message: "Lot not found" });
    if (rejectArchivedLotMutation(res, lot)) return;

    const zone = getZoneFromLot(lot, zone_id);
    if (!zone) return res.status(404).json({ message: "Zone not found" });

    const check = canAddSlotToZone(lot, zone, position, slotNumber);
    if (!check.ok) {
      return res.status(400).json({ message: check.reason });
    }

    const slots = zone.mapLayout && Array.isArray(zone.mapLayout.slots) ? zone.mapLayout.slots : [];
    const zoneIdStable = effectiveZoneId(zone) || zone_id;
    const newSlot = {
      slotNumber,
      slot_type: body.slot_type || "regular",
      status: body.status || "available",
      isOccupied: false,
      position,
      slot_id: `SLOT-${zoneIdStable}-${slots.length}-${Date.now().toString(36)}`,
    };

    const zIndex = (lot.zones || []).findIndex(
      (z) =>
        (z.zone_id && z.zone_id === zone_id) ||
        (z.zoneID && z.zoneID.toString() === zone_id)
    );
    if (zIndex < 0) return res.status(404).json({ message: "Zone not found" });
    if (!lot.zones[zIndex].mapLayout) lot.zones[zIndex].mapLayout = { row: 0, column: 0, layoutData: [], slots: [] };
    if (!Array.isArray(lot.zones[zIndex].mapLayout.slots)) lot.zones[zIndex].mapLayout.slots = [];
    lot.zones[zIndex].mapLayout.slots.push(newSlot);
    lot.zones[zIndex].lastUpdated = new Date();

    await saveLotWithRetry(lot, (fresh) => {
      const fzIndex = (fresh.zones || []).findIndex(
        (z) =>
          (z.zone_id && z.zone_id === zone_id) ||
          (z.zoneID && z.zoneID.toString() === zone_id)
      );
      if (fzIndex < 0) return;
      if (!fresh.zones[fzIndex].mapLayout) fresh.zones[fzIndex].mapLayout = { row: 0, column: 0, layoutData: [], slots: [] };
      if (!Array.isArray(fresh.zones[fzIndex].mapLayout.slots)) fresh.zones[fzIndex].mapLayout.slots = [];
      fresh.zones[fzIndex].mapLayout.slots.push(newSlot);
      fresh.zones[fzIndex].lastUpdated = new Date();
    });

    const slotPayload = { ...newSlot, slot_id: effectiveSlotId(newSlot) || newSlot.slot_id, zone_id: zoneIdStable };
    await auditLog.record(req, "create", "slot", null, slotPayload);

    return res.status(201).json({
      message: "Slot created",
      data: slotPayload,
    });
  } catch (error) {
    if (error instanceof ConcurrentModificationError) {
      return res.status(409).json({ message: error.message });
    }
    console.error("Create slot error:", error);
    return res.status(500).json({ message: "Error creating slot", error: error.message });
  }
};

/**
 * PATCH /api/lots/:lot_id/zones/:zone_id/slots/:slot_id
 * Update slot status or slot_type (atomic update to avoid TOCTOU).
 */
const updateSlot = async (req, res) => {
  try {
    const { lot_id, zone_id, slot_id } = req.params;
    const { status, slot_type, isOccupied } = req.body || {};
    const lot = await Lot.findOne({ lot_id }).lean();
    if (!lot) return res.status(404).json({ message: "Lot not found" });
    if (rejectArchivedLotMutation(res, lot)) return;
    const zone = getZoneFromLot(lot, zone_id);
    if (!zone) return res.status(404).json({ message: "Zone not found" });
    const slot = getSlotFromZone(zone, slot_id);
    if (!slot) return res.status(404).json({ message: "Slot not found" });

    const $set = { "zones.$[z].lastUpdated": new Date() };
    if (status && ["available", "unavailable", "reserved"].includes(status))
      $set["zones.$[z].mapLayout.slots.$[s].status"] = status;
    if (slot_type && SLOT_TYPES.includes(slot_type))
      $set["zones.$[z].mapLayout.slots.$[s].slot_type"] = slot_type;
    if (typeof isOccupied === "boolean")
      $set["zones.$[z].mapLayout.slots.$[s].isOccupied"] = isOccupied;
    const effectiveId = effectiveSlotId(slot) || slot_id;
    $set["zones.$[z].mapLayout.slots.$[s].slot_id"] = effectiveId;

    const result = await Lot.updateOne(
      { lot_id },
      { $set },
      { arrayFilters: slotArrayFilters(zone_id, slot_id) }
    );
    if (result.matchedCount === 0) return res.status(404).json({ message: "Lot not found" });
    if (result.modifiedCount === 0) {
      return res.status(200).json({
        message: "Slot updated",
        data: { ...slot, slot_id: effectiveId, status: status ?? slot.status, slot_type: slot_type ?? slot.slot_type, isOccupied: typeof isOccupied === "boolean" ? isOccupied : slot.isOccupied },
      });
    }

    const updated = await Lot.findOne({ lot_id }).lean();
    const updatedZone = getZoneFromLot(updated, zone_id);
    const updatedSlot = updatedZone && getSlotFromZone(updatedZone, slot_id);
    const newSlotData = { ...(updatedSlot || slot), slot_id: effectiveSlotId(updatedSlot) || effectiveId };
    await auditLog.record(req, "update", "slot", { ...slot, slot_id: effectiveId }, newSlotData);
    return res.status(200).json({
      message: "Slot updated",
      data: newSlotData,
    });
  } catch (error) {
    console.error("Update slot error:", error);
    return res.status(500).json({ message: "Error updating slot", error: error.message });
  }
};

module.exports = {
  getZones,
  createZone,
  getZoneById,
  updateZone,
  updateZoneLayout,
  deleteZone,
  getSlots,
  createSlotStandalone,
  updateSlot,
};
