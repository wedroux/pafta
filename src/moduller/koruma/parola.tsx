import { useEffect, useState } from 'react';
import { useBaglam } from '../../modul';
import { Alan, Pencere } from '../../ortak/Pencere';
import { kisitDenetle, KISITLI, motorda } from './belge';
import { TUM_IZINLER } from '../../ortak/pdflib';

export function ParolaKoy({ kapat }: { kapat: () => void }) {
  const b = useBaglam();
  const [bir, setBir] = useState('');
  const [iki, setIki] = useState('');
  const yap = async () => {
    if (bir !== iki) throw 'İki parola aynı değil.';
    const veri = await kisitDenetle(b);
    const { PDFDocument } = await import('@cantoo/pdf-lib');
    const doc = await PDFDocument.load(veri, { password: b.dosya.sifre, updateMetadata: false });
    // Sahip parolası da aynı; açan herkes tam yetkili olur, yalnız parolasız açılamaz.
    doc.encrypt({ userPassword: bir, ownerPassword: bir, algorithm: 'AES-256', permissions: TUM_IZINLER });
    b.yeniBelge(`${b.ad}-parolali`, await doc.save({ updateFieldAppearances: false }), bir);
    b.bildir('Parolalı yeni belge hazır, kaydet.');
  };
  return (
    <Pencere baslik="Parola koy" ne="AES-256 ile. Parolayı unutursan belge bir daha açılamaz." kapat={kapat} dugme="Parolalı kopya oluştur" yap={yap} pasif={!bir || !iki}>
      <Alan ad="Parola">
        <input type="password" autoFocus autoComplete="new-password" value={bir} onChange={(e) => setBir(e.target.value)} />
      </Alan>
      <Alan ad="Parola (yeniden)">
        <input type="password" autoComplete="new-password" value={iki} onChange={(e) => setIki(e.target.value)} />
      </Alan>
    </Pencere>
  );
}

type Durum = 'bakiliyor' | 'yok' | 'kaldirilir' | 'sahip-gerek';

export function ParolaKaldir({ kapat }: { kapat: () => void }) {
  const b = useBaglam();
  const [durum, setDurum] = useState<Durum>('bakiliyor');
  const [sahip, setSahip] = useState('');
  const incele = (veri: Uint8Array, sifre: string | undefined) =>
    motorda(veri, sifre, async (d) => {
      const s = d.security.state;
      if (s.encryption.state !== 'encrypted') return 'yok' as const;
      return s.permissions.known && s.permissions.allAllowed ? ('kaldirilir' as const) : ('sahip-gerek' as const);
    });
  useEffect(() => {
    void b
      .veri()
      .then((v) => incele(v, b.dosya.sifre))
      .then(setDurum, () => setDurum('yok'));
  }, []);

  const yap = async () => {
    const veri = await b.veri();
    const parola = durum === 'sahip-gerek' ? sahip : b.dosya.sifre;
    if (durum === 'sahip-gerek' && (await incele(veri, sahip).catch(() => 'sahip-gerek')) !== 'kaldirilir') throw 'Bu, sahip parolası değil. Kısıtlar duruyor.';
    const { PDFDocument } = await import('@cantoo/pdf-lib');
    const doc = await PDFDocument.load(veri, { password: parola ?? '', updateMetadata: false });
    b.yeniBelge(`${b.ad}-parolasiz`, await doc.save({ updateFieldAppearances: false }));
    b.bildir('Parolasız yeni belge hazır, kaydet.');
  };
  const acik = durum === 'kaldirilir' || durum === 'sahip-gerek';
  return (
    <Pencere
      baslik="Parolayı kaldır"
      kapat={kapat}
      dugme="Parolasız kopya oluştur"
      yap={acik ? yap : undefined}
      pasif={durum === 'sahip-gerek' && !sahip}
    >
      {durum === 'bakiliyor' && <p role="status">Belgeye bakılıyor…</p>}
      {durum === 'yok' && <p>Bu belge parolalı değil.</p>}
      {durum === 'kaldirilir' && <p>Parolasız bir kopya açılır. Özgün dosya parolalı kalır.</p>}
      {durum === 'sahip-gerek' && (
        <>
          <p>{KISITLI} Sahip parolasını biliyorsan yaz.</p>
          <Alan ad="Sahip parolası">
            <input type="password" autoFocus value={sahip} onChange={(e) => setSahip(e.target.value)} />
          </Alan>
        </>
      )}
    </Pencere>
  );
}
