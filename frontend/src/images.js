// Store a bounded PNG with the board so collaborators and exports share the same pixels.
export async function importImage(file) {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type))
    throw Error("Choose a PNG, JPG or WebP image.");
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(bitmap.width * scale));
    c.height = Math.max(1, Math.round(bitmap.height * scale));
    c.getContext("2d").drawImage(bitmap, 0, 0, c.width, c.height);
    const src = c.toDataURL("image/png");
    if (src.length > 950000)
      throw Error("Choose a smaller image (under 700 KB as PNG).");
    return { src, width: c.width, height: c.height };
  } finally {
    bitmap.close();
  }
}

export function loadImage(src) {
  const image = new Image();
  image.src = src;
  return image.decode().then(() => image);
}
