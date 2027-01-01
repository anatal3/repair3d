export function downloadFile(
  content: BlobPart | Blob,
  name: string,
  type: string,
) {
  const blob =
    content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export const filename = (name: string) =>
  name.replace(/[<>:"/\\|?*\x00-\x1F]/g, "").slice(0, 70) || "shirt-mueller";
