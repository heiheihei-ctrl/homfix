// Keep this rule in sync across the independently deployed API and worker app.
export function streetPreview(address?: string): string {
  const hidden = '****';
  const value = (address ?? '').trim();
  const parts = value.replace(/\*+$/, '').split(/[,，;\n]/);
  for (const part of parts) {
    const line = part.trim();
    const chinese = line.match(/^[\p{Script=Han}]{1,32}?(?:街道|大道|大街|大路|公路|路|街|巷|道)/u);
    if (chinese) return chinese[0] + hidden;
    const road = line.match(/\b(?:Jalan|Jln\.?|Lorong|Persiaran|Lebuh(?:raya)?|Laluan|Lengkok|Solok)\s+[^,#;]+/i);
    if (road) {
      const name = road[0].split(/\s+(?:No\.?|Unit|Lot|Block|Blok|Apartment|Apt|Tower|Tingkat|Level|Suite|Floor|Flat|Pangsapuri|Kondominium|Rumah)\b|\s+\d{5}\b|[，号栋楼室]/i)[0];
      if (name && !/\p{Script=Han}/u.test(name)) return name.trim() + hidden;
    }
    const english = line.match(/^(?:\d+[a-z]?\s+)?([a-z][a-z .'-]*?\s+(?:Road|Street|Avenue|Lane|Drive|Boulevard|Rd|St|Ave|Ln|Dr))\b/i);
    if (english) return english[1] + hidden;
  }

  // Landmark addresses can contain commas but no road name. Ignore units and
  // stop at the postcode before the city and state appended by serviceAddress.
  const place: string[] = [];
  for (const part of parts) {
    const line = part.trim();
    if (/^\d{5,6}\b/.test(line)) break;
    if (
      !/^\p{Script=Latin}[\p{Script=Latin} .’'&-]*$/u.test(line) ||
      /\b(?:No|Unit|Lot|Block|Blok|Apt|Tingkat|Level|Suite|Floor|Flat|Room|Penthouse)\b/i.test(line) ||
      /^(?:Tower|Apartment)\s+[a-z]$/i.test(line)
    ) {
      if (place.length) break;
      continue;
    }
    place.push(line);
    if (place.length === 2) break;
  }
  const name = place.join(', ');
  if (!name || value.endsWith(hidden)) return name + hidden;
  // Hide four characters, or the whole final word if only a letter or two would remain.
  const prefix = name.replace(/\s+\S{1,6}$/u, '');
  const visible = prefix === name ? name.slice(0, -Math.min(4, Math.ceil(name.length / 2))) : prefix;
  return visible.replace(/[, ]+$/, '') + hidden;
}
