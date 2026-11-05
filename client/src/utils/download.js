// Saves bytes / text as a file download in the browser.
export function downloadFile(data, filename, mime) {
  const url = URL.createObjectURL(new Blob([data], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const downloadPdf = (bytes, filename) => downloadFile(bytes, filename, 'application/pdf');
