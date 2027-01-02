/**
 * Kiểm dữ liệu tới từ máy khác trước khi đưa lên màn hình: đúng kiểu, đúng
 * khoảng, không dài quá. Sai chỗ nào thì bỏ cả gói.
 */
export const num = (v) => typeof v === "number" && Number.isFinite(v);
export const whole = (v) => Number.isInteger(v);
export const flag = (v) => typeof v === "boolean";
export const text =
  (max = 200) =>
  (v) =>
    typeof v === "string" && v.length <= max;
export const oneOf = (list) => (v) => list.includes(v);
export const maybe = (shape) => (v) =>
  v === null || v === undefined || shape(v);
export const between = (low, high) => (v) => num(v) && v >= low && v <= high;
export const list =
  (shape, max = 200) =>
  (v) =>
    Array.isArray(v) && v.length <= max && v.every(shape);
/** Mọi trường nêu ở `fields` phải đúng; trường lạ thì từ chối. */
export const shape = (fields) => (v) =>
  Boolean(v) &&
  typeof v === "object" &&
  !Array.isArray(v) &&
  Object.keys(v).every((key) => key in fields) &&
  Object.entries(fields).every(([key, check]) => check(v[key]));
/** Trên bàn, hoặc trên thành băng quanh bàn. */
export const spotOnTable = shape({
  x: between(-20, 120),
  y: between(-30, 130),
});
export const ballSpot = shape({ x: between(0, 100), y: between(0, 100) });
export const trio = shape({ cue: ballSpot, one: ballSpot, two: ballSpot });
