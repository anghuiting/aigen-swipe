// Progress backup file: a JSON copy of every swipe decision.

const localDate = (iso) => {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export function progressFile(doc) {
  return new File([JSON.stringify(doc)], `aigen-swipe-progress-${localDate(doc.exportedAt)}.json`, { type: 'application/json' });
}

export async function readProgressFile(file) {
  let doc;
  try {
    doc = JSON.parse(await file.text());
  } catch {
    doc = null;
  }
  if (doc?.v !== 1 || typeof doc.decisions !== 'object') throw new Error('不是这个 App 的进度文件');
  return doc;
}
