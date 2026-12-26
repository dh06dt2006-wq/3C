const layouts = {
  default: {
    cue: { x: 18, y: 52 },
    one: { x: 70, y: 34 },
    two: { x: 82, y: 70 },
  },
  corner: {
    cue: { x: 15, y: 85 },
    one: { x: 45, y: 20 },
    two: { x: 85, y: 75 },
  },
};
/** Same six shots for every legacy version; power scale follows the version. */
export function legacyCases(version) {
  const scale = version === 1 ? 20 : 100;
  const base = {
    physicsVersion: version,
    powerScale: scale,
    metersPerUnit: 1.42,
    runToRest: version !== 1,
  };
  const force = (value) => (value / 100) * scale;
  return [
    { id: "center", balls: layouts.default, force: force(60), cutAngle: 30 },
    {
      id: "right-spin",
      balls: layouts.default,
      force: force(80),
      cutAngle: -45,
      english: 4,
      delivery: "Xuyên cơ",
    },
    {
      id: "draw-red",
      balls: layouts.default,
      force: force(70),
      cutAngle: 15,
      targetBall: "two",
      vertical: -3,
      tableProfile: "club",
    },
    {
      id: "rail-first",
      balls: layouts.default,
      force: force(60),
      aimPoint: { x: 45, y: 0 },
      english: -2,
    },
    {
      id: "corner-power",
      balls: layouts.corner,
      force: force(100),
      aimPoint: { x: 60, y: 0 },
      english: 3,
    },
    {
      id: "soft-training",
      balls: layouts.corner,
      force: force(30),
      cutAngle: 0,
      delivery: "Mềm",
      tableProfile: "training",
    },
  ].map(({ id, ...input }) => ({ id, input: { ...base, ...input } }));
}
const round = (value) => Math.round(value * 1e6) / 1e6;
/** Compact, order-preserving summary: event shape plus rounded numbers. */
export function summarizeShot(shot) {
  return {
    durationMs: shot.durationMs,
    settled: shot.settled,
    frames: shot.frames.length,
    final: Object.fromEntries(
      Object.entries(shot.final).map(([id, p]) => [
        id,
        { x: round(p.x), y: round(p.y) },
      ]),
    ),
    events: shot.events.map((event) =>
      Object.fromEntries(
        Object.entries(event).map(([key, value]) => [
          key,
          typeof value === "number" ? round(value) : value,
        ]),
      ),
    ),
  };
}
