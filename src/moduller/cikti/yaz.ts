// Çıkarılan yapıyı dosyaya çevirir: Markdown, düz metin, CSV, Excel.
import { duzMetin, type Blok, type Parca } from './yapi';

export type Cikan = { ad: string; veri: Uint8Array };

const utf8 = (s: string) => new TextEncoder().encode(s);
/** XML'e girmeyen denetim karakterleri Word ve Excel dosyasını açılmaz yapar. */
export const temiz = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '');

export const tablolar = (bloklar: Blok[]) => bloklar.flatMap((b) => (b.tur === 'tablo' ? [b.satirlar] : []));

const mdKacis = (s: string) => s.replace(/[\\`*_[\]<>]/g, '\\$&');

function mdSatir(parcalar: Parca[]) {
  return parcalar
    .map(({ m, k, i }) => {
      const ara = m.trim();
      if (!ara) return m;
      const im = (k ? '**' : '') + (i ? '*' : '');
      // İmler boşluğun içinde kalırsa biçim tanınmaz.
      return `${m.slice(0, m.indexOf(ara))}${im}${mdKacis(ara)}${[...im].reverse().join('')}${m.slice(m.indexOf(ara) + ara.length)}`;
    })
    .join('')
    .trim();
}

/** Satır başındaki imler başlık ya da liste sanılmasın. */
const mdBas = (s: string) => s.replace(/^([#+-])/, '\\$1').replace(/^(\d+)([.)])(\s)/, '$1\\$2$3');

const mdHucre = (s: string) => mdKacis(s).replaceAll('|', '\\|');

export function markdown(bloklar: Blok[], ad: string): Cikan[] {
  const resimler: Cikan[] = [];
  let onceki: Blok['tur'] | '' = '';
  let md = '';
  for (const b of bloklar) {
    let s: string;
    if (b.tur === 'baslik') s = `${'#'.repeat(b.duzey)} ${mdSatir(b.parcalar)}`;
    else if (b.tur === 'paragraf') s = mdBas(mdSatir(b.parcalar));
    else if (b.tur === 'madde') {
      const im = !b.sirali ? '-' : /^\d+$/.test(b.isaret) ? `${b.isaret}.` : `- ${b.isaret})`;
      s = `${'   '.repeat(b.duzey)}${im} ${mdSatir(b.parcalar)}`;
    } else if (b.tur === 'tablo') {
      const satir = (l: string[]) => `| ${l.map(mdHucre).join(' | ')} |`;
      const [bas, ...kalan] = b.satirlar;
      s = [satir(bas), satir(bas.map(() => '---')).replaceAll('\\', ''), ...kalan.map(satir)].join('\n');
    } else {
      const dosya = `${ad}-resim-${resimler.length + 1}.${b.uzanti}`;
      resimler.push({ ad: dosya, veri: b.veri });
      s = `![Sayfa ${b.sayfa}, resim ${resimler.length}](<${dosya}>)`;
    }
    md += (!md ? '' : onceki === 'madde' && b.tur === 'madde' ? '\n' : '\n\n') + s;
    onceki = b.tur;
  }
  return [{ ad: `${ad}.md`, veri: utf8(md + '\n') }, ...resimler];
}

export function duzYazi(bloklar: Blok[], ad: string): Cikan[] {
  let onceki = '';
  let m = '';
  for (const b of bloklar) {
    if (b.tur === 'resim') continue;
    const s =
      b.tur === 'tablo'
        ? b.satirlar.map((l) => l.join('\t')).join('\n')
        : b.tur === 'madde'
          ? `${'   '.repeat(b.duzey)}${b.sirali ? `${b.isaret}.` : '•'} ${duzMetin(b.parcalar).trim()}`
          : duzMetin(b.parcalar).trim();
    m += (!m ? '' : onceki === 'madde' && b.tur === 'madde' ? '\n' : '\n\n') + s;
    onceki = b.tur;
  }
  return [{ ad: `${ad}.txt`, veri: utf8(`${m}\n`.replaceAll('\n', '\r\n')) }];
}

/** Excel'de formül sayılacak hücre metin kalsın: yabancı PDF'ten formül çalışmamalı. */
const formulsuz = (s: string) => (/^([=@\t]|[+-](?![\d\s.,]*$))/.test(s) ? `'${s}` : s);

/** Ayraç noktalı virgül: Türkçe Excel'in beklediği budur, ondalık virgülü bozmaz. */
export function csv(bloklar: Blok[], ad: string): Cikan[] {
  const l = tablolar(bloklar);
  return l.map((t, i) => ({
    ad: l.length > 1 ? `${ad}-tablo-${i + 1}.csv` : `${ad}.csv`,
    veri: utf8(
      '\ufeff' +
        t.map((satir) => satir.map((h) => formulsuz(h)).map((h) => (/[;"\n]/.test(h) ? `"${h.replaceAll('"', '""')}"` : h)).join(';')).join('\r\n') +
        '\r\n',
    ),
  }));
}

/** Yalnız tek anlama gelen yazılışlar sayı olur; "007" ya da "1.234" metin kalır. */
function sayiMi(s: string): number | null {
  const m = s.trim().replace('−', '-');
  if (/^-?(0|[1-9]\d{0,14})$/.test(m)) return +m;
  if (/^-?(0|[1-9]\d*),\d+$/.test(m)) return +m.replace(',', '.');
  if (/^-?[1-9]\d{0,2}(\.\d{3})+,\d+$/.test(m)) return +m.replaceAll('.', '').replace(',', '.');
  if (/^-?(0|[1-9]\d*)\.(\d{1,2}|\d{4,})$/.test(m)) return +m;
  return null;
}

const xml = (s: string) => temiz(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const sutunAdi = (i: number): string => (i >= 26 ? sutunAdi(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));

/** Her tablo ayrı sayfada. Kütüphane yerine dosyanın gereken en küçük parçaları elle yazılır. */
export async function xlsx(bloklar: Blok[], ad: string): Promise<Cikan[]> {
  const { zipSync, strToU8 } = await import('fflate');
  const l = tablolar(bloklar);
  const bas = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const ana = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const tur = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const dosyalar: Record<string, string> = {
    '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${tur}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${tur}.styles+xml"/>${l.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${tur}.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook xmlns="${ana}" xmlns:r="${rel}"><sheets>${l.map((_, i) => `<sheet name="Tablo ${i + 1}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${l.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${l.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `<styleSheet xmlns="${ana}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>`,
  };
  l.forEach((t, i) => {
    const genislik = t[0].map((_, k) => Math.min(60, Math.max(8, ...t.map((s) => (s[k]?.length ?? 0) + 2))));
    const satirlar = t
      .map((satir, y) => {
        const hucreler = satir.map((h, x) => {
          const r = `r="${sutunAdi(x)}${y + 1}"${y ? '' : ' s="1"'}`;
          const n = sayiMi(h);
          return n === null ? `<c ${r} t="inlineStr"><is><t xml:space="preserve">${xml(h)}</t></is></c>` : `<c ${r}><v>${n}</v></c>`;
        });
        return `<row r="${y + 1}">${hucreler.join('')}</row>`;
      })
      .join('');
    dosyalar[`xl/worksheets/sheet${i + 1}.xml`] =
      `<worksheet xmlns="${ana}"><cols>${genislik.map((g, k) => `<col min="${k + 1}" max="${k + 1}" width="${g}" customWidth="1"/>`).join('')}</cols><sheetData>${satirlar}</sheetData></worksheet>`;
  });
  return [{ ad: `${ad}.xlsx`, veri: zipSync(Object.fromEntries(Object.entries(dosyalar).map(([k, v]) => [k, strToU8(bas + v)]))) }];
}
