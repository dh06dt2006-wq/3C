// Chụp kết quả engine bản 1–5 làm mốc chống thay đổi (YC-18).
// Chỉ chạy lại khi cố ý thêm ca mẫu; không dùng để "sửa" test đang đỏ.
import { writeFile } from "node:fs/promises";
import { simulatePhysicsShot } from "../physics/engine.mjs";
import { WORLD_PHYSICS } from "../ui/replay-model.mjs";
import { legacyCases, summarizeShot } from "../tests/fixtures/legacy-cases.mjs";

const output = {};
for (const version of [1, 2, 3, 4, 5])
  for (const testCase of legacyCases(version))
    output[`v${version}-${testCase.id}`] = summarizeShot(
      simulatePhysicsShot({ ...testCase.input, ...WORLD_PHYSICS }),
    );
await writeFile(
  new URL("../tests/fixtures/legacy-physics.json", import.meta.url),
  JSON.stringify(output, null, 1) + "\n",
);
console.log(`Đã chụp ${Object.keys(output).length} cú mẫu`);
