// Keep this rule in sync across the independently deployed API and worker app.
export function streetPreview(address?: string): string {
  const hidden = '****';
  const parts = (address ?? '').replace(/\*+$/, '').split(/[,，;\n]/);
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
  return hidden;
}
