import { analyzePosition } from "../physics/coach.mjs";
import { chooseShot } from "../physics/bot.mjs";
import { advisePosition } from "../physics/system-advisor.mjs";
self.onmessage = ({ data }) => {
  const onProgress = (progress) =>
    self.postMessage({ type: "progress", ...progress });
  try {
    const { type, ...context } = data;
    const result =
      type === "bot"
        ? chooseShot(context)
        : type === "advise"
          ? advisePosition({ ...context, onProgress })
          : analyzePosition({ ...context, limit: 48, onProgress });
    self.postMessage({ type: "result", result });
  } catch {
    self.postMessage({
      type: "error",
      message:
        "Không phân tích được thế bi. Kiểm tra vị trí các bi rồi thử lại.",
    });
  }
};
