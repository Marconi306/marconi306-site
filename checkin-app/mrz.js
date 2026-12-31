// Lettura della zona a lettura ottica (ICAO 9303) di passaporti e carte elettroniche.
// Si propongono solo dati le cui cifre di controllo tornano; l'ospite li verifica sempre.
const ISO = 'ANDAD AREAE AFGAF ATGAG ALBAL ARMAM AGOAO ARGAR AUTAT AUSAU AZEAZ BIHBA BRBBB BGDBD BELBE BFABF BGRBG BHRBH BDIBI BENBJ BRNBN BOLBO BRABR BHSBS BTNBT BWABW BLRBY BLZBZ CANCA CODCD CAFCF COGCG CHECH CIVCI CHLCL CMRCM CHNCN COLCO CRICR CUBCU CPVCV CYPCY CZECZ D<<DE DEUDE DJIDJ DNKDK DMADM DOMDO DZADZ ECUEC ESTEE EGYEG ERIER ESPES ETHET FINFI FJIFJ FSMFM FRAFR GABGA GBRGB GRDGD GEOGE GHAGH GMBGM GINGN GNQGQ GRCGR GTMGT GNBGW GUYGY HKGHK HNDHN HRVHR HTIHT HUNHU IDNID IRLIE ISRIL INDIN IRQIQ IRNIR ISLIS ITAIT JAMJM JORJO JPNJP KENKE KGZKG KHMKH KIRKI COMKM KNAKN PRKKP KORKR KWTKW KAZKZ LAOLA LBNLB LCALC LIELI LKALK LBRLR LSOLS LTULT LUXLU LVALV LBYLY MARMA MCOMC MDAMD MNEME MDGMG MHLMH MKDMK MLIML MMRMM MNGMN MACMO MRTMR MLTMT MUSMU MDVMV MWIMW MEXMX MYSMY MOZMZ NAMNA NERNE NGANG NICNI NLDNL NORNO NPLNP NRUNR NZLNZ OMNOM PANPA PERPE PNGPG PHLPH PAKPK POLPL PSEPS PRTPT PLWPW PRYPY QATQA ROURO SRBRS RUSRU RWARW SAUSA SLBSB SYCSC SDNSD SWESE SGPSG SVNSI SVKSK SLESL SMRSM SENSN SOMSO SURSR SSDSS STPST SLVSV SYRSY SWZSZ TCDTD TGOTG THATH TJKTJ TLSTL TKMTM TUNTN TONTO TURTR TTOTT TUVTV TWNTW TZATZ UKRUA UGAUG USAUS URYUY UZBUZ VATVA VCTVC VENVE VNMVN VUTVU WSMWS RKSXK XKXXK YEMYE ZAFZA ZMBZM ZWEZW';
const COUNTRY = Object.fromEntries(ISO.split(' ').map(item => [item.slice(0, 3), item.slice(3)]));

export function checkDigit(text) {
  let sum = 0;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i), value = c >= 48 && c <= 57 ? c - 48 : c >= 65 && c <= 90 ? c - 55 : 0;
    sum += value * [7, 3, 1][i % 3];
  }
  return String(sum % 10);
}
const digits = text => text.replace(/[OQD]/g, '0').replace(/[IL]/g, '1').replace(/Z/g, '2').replace(/S/g, '5').replace(/B/g, '8').replace(/G/g, '6');
const letters = text => text.replace(/0/g, 'O').replace(/1/g, 'I').replace(/5/g, 'S').replace(/8/g, 'B').replace(/2/g, 'Z');

function names(text) {
  // I riempitivi "<" finali vengono spesso letti come K, L, C, E o S.
  const [last, first = ''] = letters(text).replace(/<K</g, '<<').replace(/[<KL]{6,}.*$/, '').split(/<{3,}/)[0].replace(/<[<KLCES]{3,}$/, '').split('<<');
  const nice = part => part.replace(/</g, ' ').trim().toLowerCase().replace(/(^|[\s'-])\p{L}/gu, letter => letter.toUpperCase());
  return { lastName: nice(last), firstName: nice(first) };
}

function build(number, numberCheck, birth, birthCheck, sex, nationality, issuer, nameText) {
  const day = digits(birth);
  if (!/^\d{6}$/.test(day) || checkDigit(day) !== digits(birthCheck)) return null;
  // Gli zeri vengono spesso letti come O o Q: si accetta la versione che supera il controllo.
  number = [number, number.replace(/[OQ]/g, '0'), number.slice(0, 2) + number.slice(2).replace(/[OQ]/g, '0')].find(item => checkDigit(item) === digits(numberCheck));
  if (!number || !/^[A-Z0-9<]{9}$/.test(number)) return null;
  const now = new Date(), year = Number(day.slice(0, 2)), century = 2000 + year > now.getUTCFullYear() ? 1900 : 2000;
  return {
    ...names(nameText), docNumber: number.replace(/</g, ''), birthDate: `${century + year}-${day.slice(2, 4)}-${day.slice(4, 6)}`,
    sex: ['M', 'F'].includes(sex) ? sex : '', citizenship: COUNTRY[letters(nationality)] || '', issueCountry: COUNTRY[letters(issuer)] || ''
  };
}

export function parseMrz(text) {
  const rows = String(text).toUpperCase().split(/\n/).map(row => row.replace(/[«‹]/g, '<').replace(/[^A-Z0-9<]/g, '')).filter(row => row.length >= 18);
  // I riempitivi in fondo alla riga sono spesso contati male: contano solo le posizioni utili,
  // garantite dalle cifre di controllo.
  const fit = (row, useful, size) => row && row.length >= useful && row.length <= size + 8 ? row : null;
  for (let i = 0; i < rows.length; i += 1) {
    const [a, b] = [fit(rows[i], 30, 44), fit(rows[i + 1], 28, 44)];
    if (a?.startsWith('P') && b) {
      const found = build(b.slice(0, 9), b[9], b.slice(13, 19), b[19], b[20], b.slice(10, 13), a.slice(2, 5), a.slice(5));
      if (found) return found;
    }
    const [x, y, z] = [fit(rows[i], 18, 30), fit(rows[i + 1], 18, 30), fit(rows[i + 2], 18, 30)];
    if (x && /^[IAC1]/.test(x) && y && z) {
      const found = build(x.slice(5, 14), x[14], y.slice(0, 6), y[6], y[7], y.slice(15, 18), x.slice(2, 5), z);
      if (found) return found;
    }
  }
  return null;
}
