import fs from 'node:fs';
import path from 'node:path';

const LOGIN = process.env.GITHUB_LOGIN || 'Sinfinal';
const TOKEN = process.env.GITHUB_TOKEN || '';
const LOCAL_JSON = process.env.CONTRIB_JSON || '';

async function fetchCalendar() {
  if (LOCAL_JSON && fs.existsSync(LOCAL_JSON)) {
    const raw = JSON.parse(fs.readFileSync(LOCAL_JSON, 'utf8'));
    return raw.data.user.contributionsCollection.contributionCalendar;
  }
  if (!TOKEN) {
    throw new Error('Missing GITHUB_TOKEN or CONTRIB_JSON');
  }
  const query = `
    query($login: String!) {
      user(login: $login) {
        contributionsCollection {
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                date
                contributionCount
              }
            }
          }
        }
      }
    }
  `;
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/json',
      'User-Agent': 'sinfinal-profile-activity',
    },
    body: JSON.stringify({ query, variables: { login: LOGIN } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) {
    throw new Error(JSON.stringify(json.errors || json));
  }
  return json.data.user.contributionsCollection.contributionCalendar;
}

function renderSvg(calendar, theme) {
  const isDark = theme === 'dark';
  const bg = isDark ? '#0E0D0C' : '#F7F5F0';
  const border = isDark ? '#262320' : '#DFD9CF';
  const ink = isDark ? '#F2EFE9' : '#181614';
  const muted = isDark ? '#8C857B' : '#6F6960';
  const levels = isDark
    ? ['#1A1816', '#3A2E24', '#6E4C2A', '#B8762E', '#C83E2B']
    : ['#EAE5DC', '#E2C9A8', '#D6A164', '#C67432', '#C83E2B'];

  const weeks = calendar.weeks.slice(-52);
  const allDays = weeks.flatMap((w) => w.contributionDays);
  const maxDay = Math.max(1, ...allDays.map((d) => d.contributionCount));
  const activeDays = allDays.filter((d) => d.contributionCount > 0).length;

  const cell = 11;
  const gap = 3.5;
  const startX = 46;
  const startY = 44;

  const bucket = (count) => {
    if (count <= 0) return 0;
    const ratio = count / Math.max(4, maxDay);
    if (ratio <= 0.25) return 1;
    if (ratio <= 0.5) return 2;
    if (ratio <= 0.78) return 3;
    return 4;
  };

  let rects = '';
  weeks.forEach((week, wi) => {
    week.contributionDays.forEach((day, di) => {
      const x = (startX + wi * (cell + gap)).toFixed(1);
      const y = (startY + di * (cell + gap)).toFixed(1);
      const fill = levels[bucket(day.contributionCount)];
      rects += `  <rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2" fill="${fill}"><title>${day.date}: ${day.contributionCount}</title></rect>\n`;
    });
  });

  const legendStart = 708;
  let legend = '';
  levels.forEach((c, idx) => {
    legend += `  <rect x="${legendStart + idx * 14}" y="150" width="10" height="10" rx="2" fill="${c}"/>\n`;
  });

  const firstDate = allDays[0]?.date || '';
  const lastDate = allDays[allDays.length - 1]?.date || '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="840" height="176" viewBox="0 0 840 176" fill="none" role="img" aria-label="${calendar.totalContributions} GitHub contributions in the last year">
  <rect width="840" height="176" rx="10" fill="${bg}"/>
  <rect x="0.5" y="0.5" width="839" height="175" rx="9.5" stroke="${border}"/>

  <circle cx="48" cy="24" r="3" fill="#C83E2B"/>
  <text x="60" y="28" fill="${ink}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11" letter-spacing="1.2">EXPOSURE LOG · ${calendar.totalContributions} CONTRIBUTIONS</text>
  <text x="794" y="28" text-anchor="end" fill="${muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10.5" letter-spacing="0.8">${activeDays} ACTIVE DAYS · PEAK ${maxDay}</text>

${rects}
  <text x="46" y="159" fill="${muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10" letter-spacing="0.6">${firstDate} — ${lastDate}</text>
  <text x="698" y="159" text-anchor="end" fill="${muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10">LESS</text>
${legend}  <text x="782" y="159" fill="${muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10">MORE</text>
</svg>
`;
}

const outDir = path.resolve('assets');
fs.mkdirSync(outDir, { recursive: true });
const calendar = await fetchCalendar();
fs.writeFileSync(path.join(outDir, 'activity-dark.svg'), renderSvg(calendar, 'dark'));
fs.writeFileSync(path.join(outDir, 'activity-light.svg'), renderSvg(calendar, 'light'));
console.log(`Generated activity SVGs (${calendar.totalContributions} contributions).`);
