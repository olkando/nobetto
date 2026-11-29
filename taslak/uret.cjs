// Ekip taslağı Excel dosyalarını üretir (iki dil). Çıktılar depoda durur; yalnız taslak değişince çalıştırılır:
//   npm i exceljs@4 --prefix <geçici klasör>   &&   node taslak/uret.cjs <geçici klasör>/node_modules/exceljs
// Etiketler sunucu/taslak.php içindeki TASLAK_ALAN, TASLAK_SUTUN ve TASLAK_ROL ile aynı olmalıdır.
const path = require('path');
const ExcelJS = require(process.argv[2] ? path.resolve(process.argv[2]) : 'exceljs');

const DILLER = {
  'nobet-ekip-taslagi.xlsx': {
    sayfa: 'Ekip', yardim: 'Nasıl doldurulur', baslik: 'Nobetto ekip taslağı',
    ipucu: 'Sarı kutuları doldurun, dosyayı yöneticinize gönderin. Yıldızlı alan zorunludur.',
    ekip: [['Ekip adı *', 'Örnek: Network'], ['Baktığı sistemler', 'Virgülle ayırın: VPN, DNS, Wi-Fi'], ['Aramadan önce not', 'Arayan kişi önce neye baksın?'],
      ['Ekip e-postası', 'Varsa'], ['Ulaşılamazsa aranacak kişi', 'Kimse açmazsa'], ['Onun telefonu', '']],
    siraBaslik: 'Nöbet sırası',
    sira: [['Devir sıklığı', 'Listeden seçin ya da gün sayısı yazın'], ['İlk devir günü', 'Sırası 1 olan kişinin başlayacağı gün (gg.aa.yyyy)'], ['Devir saati', 'Örnek: 09:00']],
    sikliklar: ['Günlük', 'Haftalık', 'İki haftalık'], haftalik: 'Haftalık',
    kisiBaslik: 'Ekipteki kişiler', sutunlar: ['Ad soyad', 'E-posta', 'Telefon', 'Rol', 'Sıra'], roller: ['Lider', 'Vekil', 'Üye'],
    uyari: ['Listeden seçin', 'Rol: Lider, Vekil ya da Üye', 'Sıra 1 ile 60 arasında bir sayı olmalı'],
    notlar: [
      'Her ekip kendi dosyasını doldurur. Bir dosyada tek ekip olur.',
      'E-postayı şirket hesabındakiyle aynı yazın: Microsoft ile giren kişi bu adresten tanınır.',
      'Rol: Lider ekibin nöbetini yönetir, Vekil lidere yardım eder, Üye yalnız nöbet tutar.',
      'Sıra: nöbet tutacaklara 1, 2, 3 diye numara verin. Nöbet tutmayacak kişinin kutusunu boş bırakın.',
      'Sonradan değişiklik olursa aynı dosyayı düzeltip yeniden gönderin. Ekip güncellenir, kimse kendiliğinden silinmez.',
    ],
    ornekBaslik: 'Doldurulmuş örnek',
    ornek: [['Ayşe Kaya', 'ayse.kaya@sirket.com', '0500 000 00 01', 'Lider', ''], ['Mert Demir', 'mert.demir@sirket.com', '0500 000 00 02', 'Üye', 1], ['Elif Şahin', 'elif.sahin@sirket.com', '0500 000 00 03', 'Üye', 2]],
  },
  'oncall-team-template.xlsx': {
    sayfa: 'Team', yardim: 'How to fill in', baslik: 'Nobetto team template',
    ipucu: 'Fill in the yellow boxes and send the file to your administrator. The starred field is required.',
    ekip: [['Team name *', 'Example: Network'], ['Systems', 'Comma separated: VPN, DNS, Wi-Fi'], ['Note before calling', 'What should the caller check first?'],
      ['Team email', 'If any'], ['Escalation contact', 'If nobody answers'], ['Their phone', '']],
    siraBaslik: 'Rotation',
    sira: [['Handover every', 'Choose from the list or type a number of days'], ['First handover day', 'The day person number 1 starts'], ['Handover time', 'Example: 09:00']],
    sikliklar: ['Daily', 'Weekly', 'Every two weeks'], haftalik: 'Weekly',
    kisiBaslik: 'People in the team', sutunlar: ['Full name', 'Email', 'Phone', 'Role', 'Order'], roller: ['Lead', 'Deputy', 'Member'],
    uyari: ['Choose from the list', 'Role: Lead, Deputy or Member', 'Order must be a number from 1 to 60'],
    notlar: [
      'Each team fills in its own file. One file holds one team.',
      'Write the email exactly as on the company account: people signing in with Microsoft are recognised by it.',
      'Role: the Lead manages the team’s shifts, the Deputy helps, a Member only takes shifts.',
      'Order: number the people who take shifts 1, 2, 3. Leave it empty for someone who does not.',
      'If something changes, correct the same file and send it again. The team is updated; nobody is removed automatically.',
    ],
    ornekBaslik: 'Filled-in example',
    ornek: [['Ann Carter', 'ann.carter@company.com', '+1 555 000 01', 'Lead', ''], ['Ben Moss', 'ben.moss@company.com', '+1 555 000 02', 'Member', 1], ['Cara Lee', 'cara.lee@company.com', '+1 555 000 03', 'Member', 2]],
  },
};

const sari = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF6D6' } };
const koyu = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0E0E10' } };
const cizgi = { style: 'thin', color: { argb: 'FFD9D9D9' } };
const cerceve = { top: cizgi, left: cizgi, bottom: cizgi, right: cizgi };

async function uret(dosya, d) {
  const k = new ExcelJS.Workbook();
  k.creator = 'Nobetto';
  const s = k.addWorksheet(d.sayfa, { views: [{ showGridLines: false }], pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToHeight: 0 } });
  s.columns = [{ width: 30 }, { width: 34 }, { width: 22 }, { width: 16 }, { width: 28 }];
  const baslikSatiri = (n, yazi) => { const h = s.getCell(n, 1); h.value = yazi; h.font = { bold: true, size: 13 }; };
  const girdi = (n, bas, son) => {
    for (let i = bas; i <= son; i++) { const h = s.getCell(n, i); h.fill = sari; h.border = cerceve; h.alignment = { vertical: 'middle', wrapText: true }; }
    if (son > bas) s.mergeCells(n, bas, n, son);
  };
  const alan = (n, [ad, ipucu]) => {
    const a = s.getCell(n, 1); a.value = ad; a.font = { bold: true }; a.alignment = { vertical: 'middle' };
    girdi(n, 2, 3);
    const i = s.getCell(n, 4); i.value = ipucu; i.font = { size: 9, color: { argb: 'FF707070' } }; i.alignment = { vertical: 'middle' };
    s.mergeCells(n, 4, n, 5);
    s.getRow(n).height = 20;
  };

  s.getCell('A1').value = d.baslik;
  s.getCell('A1').font = { bold: true, size: 18 };
  s.getRow(1).height = 28;
  s.getCell('A2').value = d.ipucu;
  s.getCell('A2').font = { color: { argb: 'FF707070' } };
  d.ekip.forEach((x, i) => alan(4 + i, x)); // 4..9
  s.getRow(6).height = 34;
  s.getCell('B9').numFmt = '@';
  baslikSatiri(11, d.siraBaslik);
  d.sira.forEach((x, i) => alan(12 + i, x)); // 12..14
  s.getCell('B12').value = d.haftalik;
  s.getCell('B12').dataValidation = { type: 'list', allowBlank: true, formulae: [`"${d.sikliklar.join(',')}"`], showErrorMessage: false };
  s.getCell('B13').numFmt = 'dd.mm.yyyy';
  s.getCell('B13').alignment = { horizontal: 'left', vertical: 'middle' };
  s.getCell('B14').numFmt = '@';
  s.getCell('B14').value = '09:00';

  baslikSatiri(16, d.kisiBaslik);
  d.sutunlar.forEach((ad, i) => {
    const h = s.getCell(17, i + 1); h.value = ad; h.fill = koyu; h.font = { bold: true, color: { argb: 'FFFFFFFF' } }; h.border = cerceve; h.alignment = { vertical: 'middle' };
  });
  s.getRow(17).height = 20;
  for (let n = 18; n <= 77; n++) {
    for (let i = 1; i <= 5; i++) {
      const h = s.getCell(n, i);
      h.border = cerceve;
      if (n <= 47) h.fill = sari;
    }
    s.getCell(n, 3).numFmt = '@'; // telefonun başındaki sıfır kaybolmasın
    s.getCell(n, 4).dataValidation = { type: 'list', allowBlank: true, formulae: [`"${d.roller.join(',')}"`], showErrorMessage: true, errorTitle: d.uyari[0], error: d.uyari[1] };
    s.getCell(n, 5).dataValidation = { type: 'whole', operator: 'between', allowBlank: true, formulae: [1, 60], showErrorMessage: true, error: d.uyari[2] };
    s.getCell(n, 5).alignment = { horizontal: 'center' };
  }

  const y = k.addWorksheet(d.yardim, { views: [{ showGridLines: false }] });
  y.columns = [{ width: 26 }, { width: 32 }, { width: 20 }, { width: 14 }, { width: 10 }];
  d.notlar.forEach((x, i) => {
    const h = y.getCell(i + 1, 1); h.value = x; h.alignment = { wrapText: true, vertical: 'top' };
    y.mergeCells(i + 1, 1, i + 1, 5);
    y.getRow(i + 1).height = 32;
  });
  y.getCell(7, 1).value = d.ornekBaslik;
  y.getCell(7, 1).font = { bold: true, size: 13 };
  [d.sutunlar, ...d.ornek].forEach((r, n) => r.forEach((v, i) => {
    const h = y.getCell(8 + n, i + 1); h.value = v === '' ? null : v; h.border = cerceve;
    if (!n) h.font = { bold: true };
  }));

  await k.xlsx.writeFile(path.join(__dirname, dosya));
  console.log('yazıldı', dosya);
}

(async () => { for (const [dosya, d] of Object.entries(DILLER)) await uret(dosya, d); })().catch((e) => { console.error(e); process.exit(1); });
