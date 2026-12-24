/** "1-3, 7" → [1, 2, 3, 7]. Boş ya da "hepsi" tüm sayfalar. Yazılan sırayı korur; anlaşılmazsa Türkçe hata fırlatır. */
export function sayfaAraligi(metin: string, toplam: number): number[] {
  const m = metin.trim().toLocaleLowerCase('tr');
  if (!m || m === 'hepsi' || m === 'tümü') return Array.from({ length: toplam }, (_, i) => i + 1);
  const l: number[] = [];
  for (const p of m.split(/[,;\s]+(?![-–])/).filter(Boolean)) {
    const e = /^(\d+)(?:\s*[-–]\s*(\d+)?)?$/.exec(p);
    if (!e) throw `"${p}" anlaşılmadı. Örnek: 1-3, 7`;
    const a = +e[1];
    const b = e[2] ? +e[2] : /[-–]/.test(p) ? toplam : a;
    if (a < 1 || b < 1 || a > toplam || b > toplam) throw `Bu belgede ${toplam} sayfa var.`;
    for (let i = a; a <= b ? i <= b : i >= b; i += a <= b ? 1 : -1) if (!l.includes(i)) l.push(i);
  }
  return l;
}
