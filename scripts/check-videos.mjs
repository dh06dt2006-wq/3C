/**
 * Hỏi YouTube xem các video trong data/videos.json còn mở được không.
 * Cần mạng nên tách khỏi build: npm run check:videos
 */
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

/** @returns danh sách { youtubeId, title, problem } của video hỏng */
export async function checkVideos(videos, request = fetch) {
  const results = await Promise.all(
    videos.map(async ({ youtubeId, title }) => {
      const page = encodeURIComponent(
        `https://www.youtube.com/watch?v=${youtubeId}`,
      );
      try {
        const response = await request(
          `https://www.youtube.com/oembed?format=json&url=${page}`,
        );
        // 404: đã xóa hoặc sai mã; 401 và 403: riêng tư hoặc cấm nhúng.
        return response.ok
          ? null
          : { youtubeId, title, problem: `YouTube trả ${response.status}` };
      } catch (error) {
        return { youtubeId, title, problem: `không kết nối: ${error.message}` };
      }
    }),
  );
  return results.filter(Boolean);
}
if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const { videos } = JSON.parse(
    await readFile(new URL("../data/videos.json", import.meta.url), "utf8"),
  );
  const broken = await checkVideos(videos);
  for (const { youtubeId, title, problem } of broken)
    console.error(`${youtubeId} · ${title}: ${problem}`);
  console.log(
    `${videos.length - broken.length}/${videos.length} video mở được`,
  );
  process.exitCode = broken.length ? 1 : 0;
}
