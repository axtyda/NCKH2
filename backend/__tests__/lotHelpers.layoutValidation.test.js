const {
  getLayoutDataCells,
  getSlotCells,
  validateLayoutData,
  validateEntryExit,
  layoutDataConflictsWithSlots,
  slotsOverlap,
} = require("../lib/lotHelpers");

describe("getLayoutDataCells", () => {
  test("returns one cell for road at (row, column)", () => {
    expect(getLayoutDataCells({ row: 1, column: 2, type: "road" })).toEqual([{ row: 1, col: 2 }]);
  });

  test("returns one cell for wall", () => {
    expect(getLayoutDataCells({ row: 3, column: 4, type: "wall" })).toEqual([{ row: 3, col: 4 }]);
  });

  test("returns four cells for entry with span 2x2", () => {
    const cells = getLayoutDataCells({ row: 1, column: 1, type: "entry", span: { rows: 2, cols: 2 } });
    expect(cells).toHaveLength(4);
    expect(cells).toEqual(
      expect.arrayContaining([
        { row: 1, col: 1 },
        { row: 1, col: 2 },
        { row: 2, col: 1 },
        { row: 2, col: 2 },
      ])
    );
  });

  test("returns four cells for exit with span 2x2", () => {
    const cells = getLayoutDataCells({ row: 2, column: 3, type: "exit", span: { rows: 2, cols: 2 } });
    expect(cells).toHaveLength(4);
    expect(cells).toEqual(
      expect.arrayContaining([
        { row: 2, col: 3 },
        { row: 2, col: 4 },
        { row: 3, col: 3 },
        { row: 3, col: 4 },
      ])
    );
  });

  test("entry without 2x2 span returns one cell (anchor only)", () => {
    expect(getLayoutDataCells({ row: 1, column: 1, type: "entry" })).toEqual([{ row: 1, col: 1 }]);
  });

  test("returns empty array for invalid item", () => {
    expect(getLayoutDataCells(null)).toEqual([]);
    expect(getLayoutDataCells({})).toEqual([]);
    expect(getLayoutDataCells({ row: 1 })).toEqual([]);
    expect(getLayoutDataCells({ column: 1 })).toEqual([]);
  });
});

describe("getSlotCells", () => {
  test("default span 1x2 returns two horizontal cells", () => {
    expect(getSlotCells({ position: { row: 1, column: 2 } })).toEqual([
      { row: 1, col: 2 },
      { row: 1, col: 3 },
    ]);
  });

  test("explicit span 1x2 returns two horizontal cells", () => {
    expect(getSlotCells({ position: { row: 2, column: 5 }, span: { rows: 1, cols: 2 } })).toEqual([
      { row: 2, col: 5 },
      { row: 2, col: 6 },
    ]);
  });

  test("span 2x1 returns two vertical cells", () => {
    expect(getSlotCells({ position: { row: 3, column: 4 }, span: { rows: 2, cols: 1 } })).toEqual([
      { row: 3, col: 4 },
      { row: 4, col: 4 },
    ]);
  });

  test("returns empty array for invalid slot", () => {
    expect(getSlotCells(null)).toEqual([]);
    expect(getSlotCells({})).toEqual([]);
    expect(getSlotCells({ position: {} })).toEqual([]);
  });
});

describe("validateLayoutData", () => {
  test("empty array is valid", () => {
    expect(validateLayoutData([], 6, 8)).toEqual({ ok: true });
  });

  test("non-array returns error", () => {
    expect(validateLayoutData(null, 6, 8)).toEqual({ ok: false, reason: "layoutData must be an array" });
    expect(validateLayoutData({}, 6, 8)).toEqual({ ok: false, reason: "layoutData must be an array" });
  });

  test("item without row/column returns error", () => {
    expect(validateLayoutData([{ type: "road" }], 6, 8)).toEqual({
      ok: false,
      reason: "layoutData[0] must have integer row and column",
    });
  });

  test("invalid type returns error", () => {
    expect(validateLayoutData([{ row: 1, column: 1, type: "invalid" }], 6, 8)).toMatchObject({
      ok: false,
      reason: expect.stringContaining("type must be one of"),
    });
  });

  test("entry without span 2x2 returns error", () => {
    expect(validateLayoutData([{ row: 1, column: 1, type: "entry" }], 6, 8)).toEqual({
      ok: false,
      reason: "layoutData[0] entry/exit must have span { rows: 2, cols: 2 }",
    });
  });

  test("cell out of bounds returns error", () => {
    expect(validateLayoutData([{ row: 1, column: 10, type: "road" }], 6, 8)).toMatchObject({
      ok: false,
      reason: expect.stringContaining("out of bounds"),
    });
  });

  test("valid road and wall pass", () => {
    expect(
      validateLayoutData(
        [
          { row: 1, column: 1, type: "road" },
          { row: 2, column: 2, type: "wall" },
        ],
        6,
        8
      )
    ).toEqual({ ok: true });
  });

  test("valid entry and exit with 2x2 span pass", () => {
    expect(
      validateLayoutData(
        [
          { row: 1, column: 1, type: "entry", span: { rows: 2, cols: 2 } },
          { row: 5, column: 7, type: "exit", span: { rows: 2, cols: 2 } },
        ],
        6,
        8
      )
    ).toEqual({ ok: true });
  });
});

describe("validateEntryExit", () => {
  test("non-array returns error", () => {
    expect(validateEntryExit(null)).toEqual({ ok: false, reason: "layoutData must be an array" });
  });

  test("no entry returns error", () => {
    expect(validateEntryExit([{ row: 1, column: 1, type: "exit", span: { rows: 2, cols: 2 } }])).toEqual({
      ok: false,
      reason: "layoutData must contain exactly one entry",
    });
  });

  test("no exit returns error", () => {
    expect(validateEntryExit([{ row: 1, column: 1, type: "entry", span: { rows: 2, cols: 2 } }])).toEqual({
      ok: false,
      reason: "layoutData must contain exactly one exit",
    });
  });

  test("two entries returns error", () => {
    const layoutData = [
      { row: 1, column: 1, type: "entry", span: { rows: 2, cols: 2 } },
      { row: 3, column: 1, type: "entry", span: { rows: 2, cols: 2 } },
      { row: 5, column: 1, type: "exit", span: { rows: 2, cols: 2 } },
    ];
    expect(validateEntryExit(layoutData)).toEqual({
      ok: false,
      reason: "layoutData must contain exactly one entry",
    });
  });

  test("entry without 2x2 span returns error", () => {
    const layoutData = [
      { row: 1, column: 1, type: "entry" },
      { row: 5, column: 1, type: "exit", span: { rows: 2, cols: 2 } },
    ];
    expect(validateEntryExit(layoutData)).toEqual({
      ok: false,
      reason: "entry must have span { rows: 2, cols: 2 }",
    });
  });

  test("exactly one entry and one exit with 2x2 span pass", () => {
    const layoutData = [
      { row: 1, column: 1, type: "entry", span: { rows: 2, cols: 2 } },
      { row: 5, column: 7, type: "exit", span: { rows: 2, cols: 2 } },
    ];
    expect(validateEntryExit(layoutData)).toEqual({ ok: true });
  });
});

describe("layoutDataConflictsWithSlots", () => {
  test("returns false when no layoutData or no slots", () => {
    expect(layoutDataConflictsWithSlots([], [{ position: { row: 1, column: 1 } }])).toBe(false);
    expect(layoutDataConflictsWithSlots([{ row: 1, column: 1, type: "road" }], [])).toBe(false);
    expect(layoutDataConflictsWithSlots([], [])).toBe(false);
  });

  test("returns true when road overlaps slot cell", () => {
    const layoutData = [{ row: 1, column: 2, type: "road" }];
    const slots = [{ position: { row: 1, column: 2 } }]; // default span (1,2) -> cells (1,2),(1,3)
    expect(layoutDataConflictsWithSlots(layoutData, slots)).toBe(true);
  });

  test("returns false when road and slot do not overlap", () => {
    const layoutData = [{ row: 1, column: 1, type: "road" }];
    const slots = [{ position: { row: 1, column: 3 } }]; // cells (1,3),(1,4)
    expect(layoutDataConflictsWithSlots(layoutData, slots)).toBe(false);
  });

  test("returns true when entry 2x2 overlaps slot", () => {
    const layoutData = [{ row: 1, column: 1, type: "entry", span: { rows: 2, cols: 2 } }];
    const slots = [{ position: { row: 2, column: 2 } }]; // (2,2),(2,3) - (2,2) is in entry
    expect(layoutDataConflictsWithSlots(layoutData, slots)).toBe(true);
  });
});

describe("slotsOverlap", () => {
  test("returns false for empty or single slot", () => {
    expect(slotsOverlap([])).toBe(false);
    expect(slotsOverlap([{ position: { row: 1, column: 1 } }])).toBe(false);
  });

  test("returns true when two slots share a cell (default 1x2 span)", () => {
    const slots = [
      { position: { row: 1, column: 1 } }, // (1,1),(1,2)
      { position: { row: 1, column: 2 } }, // (1,2),(1,3) -> (1,2) shared
    ];
    expect(slotsOverlap(slots)).toBe(true);
  });

  test("returns false when two slots do not overlap", () => {
    const slots = [
      { position: { row: 1, column: 1 } }, // (1,1),(1,2)
      { position: { row: 1, column: 3 } }, // (1,3),(1,4)
    ];
    expect(slotsOverlap(slots)).toBe(false);
  });

  test("returns true when vertical slot overlaps horizontal", () => {
    const slots = [
      { position: { row: 1, column: 2 }, span: { rows: 1, cols: 2 } }, // (1,2),(1,3)
      { position: { row: 1, column: 3 }, span: { rows: 2, cols: 1 } }, // (1,3),(2,3) -> (1,3) shared
    ];
    expect(slotsOverlap(slots)).toBe(true);
  });
});
