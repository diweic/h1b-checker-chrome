export function researchStage(elapsedMilliseconds) {
  if (elapsedMilliseconds < 8_000) return "Searching sources…";
  if (elapsedMilliseconds < 18_000) return "Reviewing evidence…";
  return "Preparing result…";
}

export function normalizeResult(value) {
  if (!value || !["yes", "no", "unsure"].includes(value.answer) || typeof value.summary !== "string") {
    throw new Error("Invalid research result");
  }
  const filings = Array.isArray(value.recentFilings) ? value.recentFilings.filter(item =>
    Number.isInteger(item?.year) && item.year >= 1990 && item.year <= 2200 &&
    Number.isInteger(item?.count) && item.count >= 0 && typeof item.label === "string") : [];
  const evidence = Array.isArray(value.evidence) ? value.evidence.filter(item => {
    try {
      const url = new URL(item?.url);
      return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password &&
        typeof item.title === "string" && typeof item.note === "string";
    } catch { return false; }
  }) : [];
  const limitations = Array.isArray(value.limitations) ? value.limitations.filter(item => typeof item === "string") : [];
  return { answer: value.answer, summary: value.summary.trim(), recentFilings: filings, evidence, limitations };
}

function addList(target, values, build) {
  target.replaceChildren(...values.map(value => {
    const item = document.createElement("li");
    build(item, value);
    return item;
  }));
}

export function renderResult(raw, doc = document) {
  const result = normalizeResult(raw);
  const verdict = doc.getElementById("verdict");
  verdict.className = `badge ${result.answer}`;
  verdict.textContent = result.answer;
  doc.getElementById("summary").textContent = result.summary;

  const rows = doc.getElementById("filing-rows");
  rows.replaceChildren(...result.recentFilings.map(item => {
    const row = doc.createElement("tr");
    const description = doc.createElement("th");
    description.textContent = `${item.year} · ${item.label}`;
    const count = doc.createElement("td");
    count.textContent = new Intl.NumberFormat().format(item.count);
    row.append(description, count);
    return row;
  }));
  doc.getElementById("filings").hidden = !result.recentFilings.length;

  addList(doc.getElementById("evidence-list"), result.evidence, (item, source) => {
    const link = doc.createElement("a");
    link.href = source.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = source.title;
    item.append(link, ` — ${source.note}`);
  });
  doc.getElementById("evidence").hidden = !result.evidence.length;
  addList(doc.getElementById("limitation-list"), result.limitations, (item, text) => { item.textContent = text; });
  doc.getElementById("limitations").hidden = !result.limitations.length;
  doc.getElementById("answer").hidden = false;
  return result;
}
