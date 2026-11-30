export function jobIDFromURL(raw) {
  try {
    const url = new URL(raw);
    if (url.origin !== "https://www.linkedin.com" || !url.pathname.startsWith("/jobs/")) return null;
    const direct = url.pathname.match(/^\/jobs\/view\/(?:[^/]+-)?([1-9]\d{0,19})\/?$/)?.[1];
    const selected = url.searchParams.getAll("currentJobId");
    if (selected.length > 1 || (direct && selected.length && selected[0] !== direct)) return null;
    const id = direct ?? selected[0];
    return /^[1-9]\d{0,19}$/.test(id ?? "") ? id : null;
  } catch {
    return null;
  }
}

// Chrome serializes this function and executes it in the active LinkedIn tab.
export async function extractLinkedInJob(expectedID) {
  const origin = "https://www.linkedin.com";
  const postingID = (path) => path.match(/^\/jobs\/view\/(?:[^/]+-)?([1-9]\d{0,19})\/?$/)?.[1];
  const current = () => {
    const url = new URL(location.href);
    const direct = postingID(url.pathname);
    const selected = url.searchParams.getAll("currentJobId");
    if (url.origin !== origin || !url.pathname.startsWith("/jobs/") || selected.length > 1 ||
        (direct && selected.length && selected[0] !== direct)) return null;
    const id = direct ?? selected[0];
    return /^[1-9]\d{0,19}$/.test(id ?? "") ? { id, direct, path: url.pathname } : null;
  };
  const initial = current();
  if (!initial || initial.id !== expectedID) return null;

  const clean = (value, limit = 200) => typeof value === "string"
    ? value.normalize("NFC").replace(/[\s\u0000-\u001f\u007f]+/gu, " ").trim()
      .slice(0, limit).replace(/[\uD800-\uDBFF]$/u, "").trimEnd()
    : "";
  const visible = (node) => Boolean(node?.getClientRects().length && getComputedStyle(node).visibility === "visible");
  const linkedID = (link) => link?.origin === origin ? postingID(link.pathname) : undefined;
  const titleSelector = "h1, .jobs-unified-top-card__job-title, .job-details-jobs-unified-top-card__job-title, .top-card-layout__title";
  const companySelector = ".job-details-jobs-unified-top-card__company-name, .jobs-unified-top-card__company-name, .topcard__org-name-link";
  const headerSelector = ".jobs-unified-top-card, .job-details-jobs-unified-top-card__container--two-pane, .job-details-jobs-unified-top-card__container--right-rail, .job-details-jobs-unified-top-card__primary-description-container, .top-card-layout__entity-info";

  function read() {
    const {id, direct, path} = initial;
    const observedUrl = direct ? `${origin}/jobs/view/${id}/` : `${origin}${path}?currentJobId=${id}`;
    let header;
    let company = "";
    let title = "";
    let locationText = "";
    const tabTitle = document.title.match(/^(.+) \| ([^|]+) \| LinkedIn$/);

    for (const label of document.querySelectorAll('[aria-label^="Company,"]')) {
      const keyID = label.getAttribute("componentkey")?.match(/-(\d{5,})$/)?.[1];
      if (keyID ? keyID !== id : !direct) continue;
      const link = label.matches("a[href]") ? label : label.querySelector('a[href*="/company/"]');
      if (!visible(link) || link.origin !== origin || !link.pathname.startsWith("/company/")) continue;
      const name = clean(link.textContent) || clean(label.getAttribute("aria-label").replace(/^Company,\s*/i, "").replace(/\.$/, ""));
      const expectedTitle = clean(tabTitle?.[1]);
      if (name !== clean(tabTitle?.[2]) || !expectedTitle) continue;
      let card = label.parentElement;
      for (let level = 0; card && level < 5; ++level, card = card.parentElement) {
        const heading = [...card.querySelectorAll('h1, h2, p, [role="heading"]')]
          .find(el => visible(el) && clean(el.textContent) === expectedTitle);
        if (!heading) continue;
        header = card;
        company = name;
        title = expectedTitle;
        locationText = [...card.querySelectorAll("p")].filter(visible).map(el => clean(el.textContent))
          .find(text => / · (?:reposted )?(?:\d+\s|just now)/i.test(text))?.split(" · ")[0] ?? "";
        break;
      }
      if (header) break;
      if (direct) { header = label; company = name; title = expectedTitle; break; }
    }

    if (!header) for (const candidate of document.querySelectorAll(headerSelector)) {
      if (!visible(candidate)) continue;
      const heading = candidate.querySelector(titleSelector);
      const idFromLink = linkedID(heading?.closest("a[href]") ?? heading?.querySelector("a[href]"));
      if (idFromLink ? idFromLink !== id : !direct) continue;
      header = candidate;
      title = clean(heading?.textContent);
      company = clean(candidate.querySelector(companySelector)?.textContent);
      locationText = clean(candidate.querySelector(".jobs-unified-top-card__bullet, .topcard__flavor--bullet")?.textContent);
      if (title || company) break;
    }

    const canonicalID = direct ? linkedID(document.querySelector?.('link[rel="canonical"]')) : null;
    let structured;
    for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const data = JSON.parse(script.textContent);
        for (const entry of data?.["@graph"] ?? [].concat(data)) {
          if (![].concat(entry?.["@type"]).includes("JobPosting")) continue;
          const reference = entry.url ?? entry["@id"];
          if (typeof reference === "string" ? linkedID(new URL(reference, origin)) === id : canonicalID === id) {
            structured = entry;
            break;
          }
        }
      } catch { /* Ignore unrelated malformed metadata. */ }
      if (structured) break;
    }

    const companyJSON = clean(structured?.hiringOrganization?.name);
    const titleJSON = clean(structured?.title);
    const metadataMatches = (!companyJSON || !company || companyJSON === company) && (!titleJSON || !title || titleJSON === title);
    if (!header && !structured) return null;
    const address = [].concat(structured?.jobLocation ?? [])[0]?.address;
    const locationJSON = metadataMatches
      ? clean([address?.addressLocality, address?.addressRegion, address?.addressCountry].filter(v => typeof v === "string").join(", "))
      : "";
    return {
      id,
      company: company || (metadataMatches ? companyJSON : "") || null,
      title: title || (metadataMatches ? titleJSON : "") || null,
      location: locationText || locationJSON || null,
      url: `${origin}/jobs/view/${id}/`,
      observedUrl,
      conflictingMetadata: !metadataMatches
    };
  }

  return await new Promise(resolve => {
    let timer;
    let observer;
    const finish = (result) => { clearTimeout(timer); observer?.disconnect(); resolve(result); };
    const unchanged = () => {
      const now = current();
      return now?.id === initial.id && now.path === initial.path;
    };
    const check = () => {
      if (!unchanged()) return finish(null);
      const captured = read();
      if (captured?.company && captured.title) finish(captured);
    };
    observer = new MutationObserver(check);
    observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    timer = setTimeout(() => finish(unchanged() ? read() : null), 5000);
    check();
  });
}
