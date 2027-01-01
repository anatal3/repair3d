export function downloadFile(content: BlobPart | Blob, filename: string, type = "application/octet-stream") {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export const safeFilename = (name: string) => name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-").slice(0, 80) || "shirt-mueller";
