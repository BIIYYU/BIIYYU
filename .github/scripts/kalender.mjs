// Membuat gambar kalender kontribusi (seperti di halaman profil GitHub) ke folder dist/.
// Dengan token pribadi (secret PROFILE_TOKEN, scope read:user) kontribusi di repo privat ikut terhitung.
// Tanpa itu, hanya kontribusi publik yang terlihat.
import { mkdirSync, writeFileSync } from 'node:fs';

const USER  = process.env.GH_USER || 'BIIYYU';
const TOKEN = process.env.GH_TOKEN;

const TEMA = {
  light: { teks: '#57606a', level: ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39'] },
  dark:  { teks: '#8b949e', level: ['#161b22', '#0e4429', '#006d32', '#26a641', '#39d353'] },
};
const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

async function ambil() {
  if (process.env.MOCK) {
    // Data acak untuk mencoba tampilan tanpa token.
    const weeks = [];
    const mulai = new Date(Date.UTC(2025, 11, 21));
    for (let w = 0; w < 53; w++) {
      const contributionDays = [];
      for (let d = 0; d < 7; d++) {
        const n = Math.random() < 0.2 ? Math.ceil(Math.random() * 8) : 0;
        contributionDays.push({
          date: new Date(mulai.getTime() + (w * 7 + d) * 864e5).toISOString().slice(0, 10), weekday: d, contributionCount: n,
          contributionLevel: Object.keys(LEVEL)[n === 0 ? 0 : Math.min(4, Math.ceil(n / 2))],
        });
      }
      weeks.push({ contributionDays });
    }
    return { totalContributions: weeks.flatMap((w) => w.contributionDays).reduce((a, d) => a + d.contributionCount, 0), weeks };
  }

  if (!TOKEN) throw new Error('GH_TOKEN belum diisi.');

  const query = `query($login: String!) { user(login: $login) { contributionsCollection { contributionCalendar {
    totalContributions weeks { contributionDays { date weekday contributionCount contributionLevel } } } } } }`;
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${TOKEN}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-calendar' },
    body: JSON.stringify({ query, variables: { login: USER } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error('GitHub API: ' + JSON.stringify(json.errors || json));
  return json.data.user.contributionsCollection.contributionCalendar;
}

function gambar({ totalContributions, weeks }, tema) {
  const SEL = 11, JARAK = 3, KIRI = 34, ATAS = 44, LANGKAH = SEL + JARAK;
  const lebar = KIRI + weeks.length * LANGKAH + 8;
  const tinggi = ATAS + 7 * LANGKAH + 30;
  const font = `font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif"`;
  let isi = '';

  isi += `<text x="${KIRI}" y="16" ${font} font-size="14" font-weight="600" fill="${tema.teks}">${totalContributions} contributions in the last year</text>`;

  // Label bulan: ditulis pada minggu pertama setiap bulan.
  let bulanLalu = -1, xLalu = -100;
  weeks.forEach((w, i) => {
    const b = new Date(w.contributionDays[0].date + 'T00:00:00Z').getUTCMonth();
    const x = KIRI + i * LANGKAH;
    if (b !== bulanLalu && x - xLalu > 26) {
      isi += `<text x="${x}" y="${ATAS - 8}" ${font} font-size="10" fill="${tema.teks}">${BULAN[b]}</text>`;
      xLalu = x;
    }
    bulanLalu = b;
  });

  [['Mon', 1], ['Wed', 3], ['Fri', 5]].forEach(([nama, hari]) => {
    isi += `<text x="0" y="${ATAS + hari * LANGKAH + 9}" ${font} font-size="10" fill="${tema.teks}">${nama}</text>`;
  });

  weeks.forEach((w, i) => w.contributionDays.forEach((d) => {
    isi += `<rect x="${KIRI + i * LANGKAH}" y="${ATAS + d.weekday * LANGKAH}" width="${SEL}" height="${SEL}" rx="2" fill="${tema.level[LEVEL[d.contributionLevel] ?? 0]}"><title>${d.contributionCount} on ${d.date}</title></rect>`;
  }));

  // Legenda
  const yLeg = ATAS + 7 * LANGKAH + 8, xLeg = lebar - 8 - 5 * LANGKAH - 62;
  isi += `<text x="${xLeg}" y="${yLeg + 9}" ${font} font-size="10" fill="${tema.teks}">Less</text>`;
  tema.level.forEach((warna, i) => { isi += `<rect x="${xLeg + 28 + i * LANGKAH}" y="${yLeg}" width="${SEL}" height="${SEL}" rx="2" fill="${warna}"/>`; });
  isi += `<text x="${xLeg + 28 + 5 * LANGKAH + 2}" y="${yLeg + 9}" ${font} font-size="10" fill="${tema.teks}">More</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${lebar}" height="${tinggi}" viewBox="0 0 ${lebar} ${tinggi}" role="img" aria-label="${totalContributions} contributions in the last year"><!-- sumber: ${process.env.TOKEN_PRIBADI === 'true' ? 'token pribadi' : 'token bawaan'} -->${isi}</svg>\n`;
}

const data = await ambil();
mkdirSync('dist', { recursive: true });
writeFileSync('dist/contributions.svg', gambar(data, TEMA.light));
writeFileSync('dist/contributions-dark.svg', gambar(data, TEMA.dark));
console.log(`Token: ${process.env.TOKEN_PRIBADI === 'true' ? 'PROFILE_TOKEN (pribadi)' : 'bawaan GitHub Actions, hanya kontribusi publik'}`);
console.log(`${USER}: ${data.totalContributions} kontribusi, ${data.weeks.length} minggu`);
