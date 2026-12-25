// Equirectangular pigment map: the four spots are color on the same sphere,
// so their silhouettes and shadows cannot protrude from the ball.
export function ballSurfacePixels(baseColor, width = 512, height = 256) {
  const pixels = new Uint8Array(width * height * 4);
  const base = [
    (baseColor >> 16) & 255,
    (baseColor >> 8) & 255,
    baseColor & 255,
  ];
  const spot = [181, 32, 42];
  const outer = Math.cos(0.115),
    inner = Math.cos(0.095);
  for (let row = 0; row < height; row++) {
    const theta = (1 - (row + 0.5) / height) * Math.PI;
    for (let col = 0; col < width; col++) {
      const phi = ((col + 0.5) / width) * Math.PI * 2;
      const x = -Math.cos(phi) * Math.sin(theta);
      const y = Math.cos(theta),
        z = Math.sin(phi) * Math.sin(theta);
      const alignment = Math.max(Math.abs(x), y, z);
      const blend = Math.max(
        0,
        Math.min(1, (alignment - outer) / (inner - outer)),
      );
      const index = (row * width + col) * 4;
      for (let channel = 0; channel < 3; channel++)
        pixels[index + channel] = Math.round(
          base[channel] * (1 - blend) + spot[channel] * blend,
        );
      pixels[index + 3] = 255;
    }
  }
  return pixels;
}
