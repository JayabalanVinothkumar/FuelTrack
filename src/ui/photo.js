// Full-size view of a photo you sent, with "Save to Photos" (iOS share sheet → Save Image).
import { h, icon, toast } from "./dom.js";
import { openSheet } from "./sheet.js";

export async function savePhoto(dataUrl, label = "meal") {
  try {
    const blob = await (await fetch(dataUrl)).blob();
    const name = `FuelTrack-${String(label).replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "meal"}-${new Date().toISOString().slice(0, 10)}.jpg`;
    const file = new File([blob], name, { type: blob.type || "image/jpeg" });
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; }
    const a = h("a", { href: URL.createObjectURL(file), download: name }); document.body.append(a); a.click(); a.remove();
    toast("Saved to Downloads");
  } catch (e) { if (e.name !== "AbortError") toast("Couldn't save: " + e.message); }
}

export function openPhoto(src, label) {
  openSheet((body, sheet) => body.append(
    h("img", { class: "photo-full", src, alt: "" }),
    h("p", { class: "muted center" }, "On iPhone, choose “Save Image” to keep it in Photos."),
    h("div", { class: "actions" }, h("button", { class: "btn", onclick: () => sheet.close() }, "Close"), h("button", { class: "btn primary", onclick: () => savePhoto(src, label) }, icon("download"), "Save to Photos"))));
}

/** The photo the user sent with the message that produced an entry (if any). */
export function photoForEntry(store, e) {
  const list = store.messages(e.date);
  const i = list.findIndex((m) => m.id === e.msgId);
  for (let j = i - 1; j >= 0 && j >= i - 2; j--) if (list[j].role === "user") return list[j].imageData || list[j].imageThumb || null;
  return null;
}
