const baseUrl = process.env.QA_BASE_URL ?? 'http://127.0.0.1:3000';

const pages = [
  { path: '/journal', marker: 'UseRuah Journal' },
  { path: '/help-center', marker: 'Central de Ajuda' },
  { path: '/quem-somos', marker: 'Manifesto UseRuah' },
];

for (const { path, marker } of pages) {
  const url = new URL(path, baseUrl);
  const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(10_000) });
  if (response.status !== 200) {
    throw new Error(`${path}: expected HTTP 200, received ${response.status}`);
  }
  const html = await response.text();
  if (!html.includes(marker)) {
    throw new Error(`${path}: expected page marker was not rendered`);
  }
  console.log(`PASS ${path}`);
}
