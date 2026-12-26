// Photo from the camera or library → small JPEGs. Used by Studio's composer and Plate's camera button.
/** Resize a photo to 768 px (JPEG 75%) for the AI, plus a small thumbnail for the thread. */
export async function shrink(file) {
  const url = URL.createObjectURL(file);
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  const draw = (max, q) => {
    const s = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas"); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", q);
  };
  const out = { data: draw(768, 0.75), thumb: draw(360, 0.72) };
  URL.revokeObjectURL(url);
  return out;
}
