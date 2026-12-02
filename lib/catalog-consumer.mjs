// Public catalog discovery only. Never use these results to authorize execution.
export function createCatalogConsumer({ external, internal, domainPacks, skills, workflows, profiles = [] }) {
  const index = new Map();
  const rows = [...external.shelves.flatMap(s => s.packages.map(p => ({...p, market:"external", shelf:s.id}))), ...internal.packages.map(p => ({...p, market:"internal"}))];
  for (const row of rows) {
    for (const id of [row.id, ...(row.aliases ?? [])]) {
      if (index.has(id)) throw new Error("Duplicate catalog identifier: " + id);
      index.set(id, row);
    }
  }
  const detail = new Map([...skills.packages, ...workflows.packages].map(p => [p.id,p]));
  const resolve = id => {
    const row = index.get(id);
    return row ? structuredClone({...row, ...detail.get(row.id)}) : null;
  };
  const profileDocuments = new Map(profiles.map(p => [p.profile, p]));
  const profileIndex = new Map();
  for (const [id, doc] of profileDocuments) {
    for (const packageId of doc.packages) {
      if (!profileIndex.has(packageId)) profileIndex.set(packageId, new Set());
      profileIndex.get(packageId).add(id);
    }
  }
  function search({ query = "", market, kind, domainId, shelf, profile, availableOnly = false } = {}) {
    if (profile !== undefined && !profileDocuments.has(profile)) throw new Error("Unknown consumption profile: " + profile);
    const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    return rows.filter(p =>
      (!market || p.market === market) && (!kind || p.kind === kind) &&
      (!domainId || p.domainId === domainId) && (!shelf || p.shelf === shelf) &&
      (!profile || profileIndex.get(p.id)?.has(profile)) &&
      (!availableOnly || (p.market === "external" && p.kind === "connector" && p.availability === "available")) &&
      words.every(w => [p.id,p.name,p.platformId,...(p.aliases ?? [])].filter(Boolean).join(" ").toLowerCase().includes(w))
    ).map(p => resolve(p.id));
  }
  function profile(id, { market, kind, category, domainId } = {}) {
    const doc = profileDocuments.get(id);
    if (!doc) return null;
    const rowsForProfile = doc.packages.map(resolve).filter(Boolean)
      .filter(p => (!market || p.market === market) && (!kind || p.kind === kind) &&
        (!category || p.category === category) && (!domainId || p.domainId === domainId));
    const { packages, ...metadata } = doc;
    return { ...structuredClone(metadata), packages: rowsForProfile, declared: packages.length };
  }
  function domain(id, { surfaceSlug } = {}) {
    const pack = domainPacks.packs.find(p => p.id === id);
    if (!pack) return null;
    if (surfaceSlug !== undefined && !pack.projectionSlugs.includes(surfaceSlug)) throw new Error("Unknown domain surface: " + surfaceSlug);
    const entries = ids => ids.map(ref => {
      const p = resolve(ref);
      if (!p) throw new Error("Missing package: " + ref);
      return p;
    }).filter(p => !p.surfaceSlug || p.surfaceSlug === surfaceSlug);
    return { ...structuredClone(pack), skills:entries(pack.skillIds), workflows:entries(pack.workflowIds), shared:structuredClone(domainPacks.shared), delivery:"catalog-template" };
  }
  return {resolve,search,domain,profile};
}
