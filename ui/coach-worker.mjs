import { analyzePosition } from "../physics/coach.mjs";
self.onmessage = ({ data }) => {
  try {
    const result = analyzePosition({
      ...data,
      limit: 48,
      onProgress: (progress) =>
        self.postMessage({ type: "progress", ...progress }),
    });
    self.postMessage({ type: "result", result });
  } catch {
    self.postMessage({
      type: "error",
      message:
        "Không phân tích được thế bi. Kiểm tra vị trí các bi rồi thử lại.",
    });
  }
};
