import type { Context, Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";

interface RatesData {
  timestamp: string;
  fetchedAt: string;
  rates: Record<string, number>;
}

export default async (req: Request, context: Context) => {
  const url = new URL(req.url);
  const format = url.searchParams.get("format") || "html";

  let data: RatesData | null = null;

  try {
    const store = getStore("exchange-rates");
    data = await store.get("gbp-rates", { type: "json" });
  } catch (err) {
    console.error("Error reading from Blobs:", err);
  }

  if (!data) {
    try {
      const response = await fetch("https://open.er-api.com/v6/latest/GBP");
      const json = await response.json();
      if (json.result === "success") {
        const rates = { ...json.rates };
        delete rates["GBP"];
        data = {
          timestamp: json.time_last_update_utc || new Date().toUTCString(),
          fetchedAt: new Date().toISOString(),
          rates,
        };
      }
    } catch (err) {
      console.error("Fallback fetch failed:", err);
    }
  }

  if (!data) {
    return new Response("Exchange rate data unavailable.", { status: 503 });
  }

  const sortedCurrencies = Object.keys(data.rates).sort();

  if (format === "csv") {
    const lines = ["Currency ISO Code,GBP to CCY,Rate to GBP"];
    lines.push("GBP,1.000000,1.000000");
    for (const currency of sortedCurrencies) {
      const rate = data.rates[currency];
      const inverse = rate !== 0 ? (1 / rate).toFixed(6) : "N/A";
      lines.push(`${currency},${rate.toFixed(6)},${inverse}`);
    }
    return new Response(lines.join("\r\n"), {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="gbp-rates-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    });
  }

  if (format === "json") {
    return new Response(JSON.stringify(data, null, 2), {
      headers: { "Content-Type": "application/json" },
    });
  }

  const gbpRow = `
      <tr class="gbp-row">
        <td class="currency">GBP</td>
        <td class="rate inverse">1.000000</td>
        <td class="rate">1.000000</td>
      </tr>`;

  const tableRows = gbpRow + sortedCurrencies
    .map((currency) => {
      const rate = data!.rates[currency];
      const inverse = rate !== 0 ? (1 / rate).toFixed(6) : "N/A";
      return `
      <tr>
        <td class="currency">${currency}</td>
        <td class="rate inverse">${inverse}</td>
        <td class="rate">${rate.toFixed(6)}</td>
      </tr>`;
    })
    .join("");
const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>GBP Exchange Rates</title>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@300;400;500&display=swap" rel="stylesheet">
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    :root {
      --bg: #0f0f0f; --surface: #161616; --border: #2a2a2a;
      --accent: #00c896; --accent-dim: rgba(0,200,150,0.12);
      --text: #e8e8e8; --text-dim: #888;
      --mono: 'IBM Plex Mono', monospace; --sans: 'IBM Plex Sans', sans-serif;
    }
    body { background: var(--bg); color: var(--text); font-family: var(--sans); min-height: 100vh; padding: 2rem 1.5rem 4rem; }
    header { max-width: 860px; margin: 0 auto 2.5rem; border-bottom: 1px solid var(--border); padding-bottom: 1.5rem; display: flex; justify-content: space-between; align-items: flex-end; gap: 1rem; flex-wrap: wrap; }
    .title-block h1 { font-family: var(--mono); font-size: 1.5rem; font-weight: 600; letter-spacing: -0.02em; color: var(--accent); }
    .title-block p { margin-top: 0.35rem; font-size: 0.82rem; color: var(--text-dim); font-family: var(--mono); }
    .actions { display: flex; gap: 0.6rem; flex-wrap: wrap; }
    .btn { font-family: var(--mono); font-size: 0.75rem; padding: 0.45rem 0.9rem; border-radius: 3px; border: 1px solid var(--border); background: var(--surface); color: var(--text-dim); text-decoration: none; transition: border-color 0.15s, color 0.15s, background 0.15s; }
    .btn:hover { border-color: var(--accent); color: var(--accent); background: var(--accent-dim); }
    .search-bar { max-width: 860px; margin: 0 auto 1rem; }
    #search { width: 100%; background: var(--surface); border: 1px solid var(--border); border-radius: 3px; padding: 0.6rem 1rem; font-family: var(--mono); font-size: 0.85rem; color: var(--text); outline: none; transition: border-color 0.15s; }
    #search:focus { border-color: var(--accent); }
    #search::placeholder { color: var(--text-dim); }
    .table-wrapper { max-width: 860px; margin: 0 auto; border: 1px solid var(--border); border-radius: 4px; overflow: hidden; }
    table { width: 100%; border-collapse: collapse; font-family: var(--mono); font-size: 0.85rem; }
    thead { background: var(--surface); position: sticky; top: 0; z-index: 10; }
    thead th { padding: 0.9rem 1.2rem; text-align: left; font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--text-dim); border-bottom: 1px solid var(--border); font-weight: 500; }
    thead th:not(:first-child) { text-align: right; }
    tbody tr { border-bottom: 1px solid var(--border); transition: background 0.1s; }
    tbody tr:last-child { border-bottom: none; }
    tbody tr:hover { background: var(--accent-dim); }
    tbody tr.hidden { display: none; }
    tr.gbp-row td { opacity: 0.5; }
    td { padding: 0.65rem 1.2rem; }
    td.currency { font-weight: 500; color: var(--text); letter-spacing: 0.04em; }
    td.rate { text-align: right; color: var(--accent); }
    td.inverse { color: var(--text-dim); }
    .count { max-width: 860px; margin: 0.75rem auto 0; font-size: 0.75rem; color: var(--text-dim); font-family: var(--mono); text-align: right; }
    .pill { display: inline-block; background: var(--accent-dim); color: var(--accent); border: 1px solid rgba(0,200,150,0.3); border-radius: 2px; padding: 0.1rem 0.4rem; font-size: 0.7rem; font-family: var(--mono); margin-left: 0.5rem; vertical-align: middle; }
    footer { max-width: 860px; margin: 2.5rem auto 0; padding-top: 1.25rem; border-top: 1px solid var(--border); font-size: 0.75rem; font-family: var(--mono); color: var(--text-dim); display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem; }
    footer a { color: var(--accent); text-decoration: none; }
    footer a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <header>
    <div class="title-block">
      <h1>GBP Exchange Rates <span class="pill">LIVE</span></h1>
      <p>Updated: ${data.timestamp}</p>
    </div>
    <div class="actions">
      <a class="btn" href="?format=csv">⬇ CSV</a>
      <a class="btn" href="?format=json">⬇ JSON</a>
    </div>
  </header>
  <div class="search-bar">
    <input id="search" type="text" placeholder="Filter by currency code (e.g. USD, EUR)…" autocomplete="off" />
  </div>
  <div class="table-wrapper">
    <table id="rates-table">
      <thead>
        <tr>
          <th>Currency ISO Code</th>
          <th style="text-align:right">Rate to GBP</th>
          <th style="text-align:right">GBP to CCY</th>
        </tr>
      </thead>
      <tbody>
        ${tableRows}
      </tbody>
    </table>
  </div>
  <div class="count" id="count">${sortedCurrencies.length + 1} currencies</div>
  <footer>
    <span>Data source: <a href="https://open.er-api.com" target="_blank" rel="noopener">open.er-api.com</a> — exchange rates updated daily</span>
    <span>Rates shown per 1 GBP</span>
  </footer>
  <script>
    const search = document.getElementById('search');
    const rows = document.querySelectorAll('#rates-table tbody tr');
    const count = document.getElementById('count');
    search.addEventListener('input', () => {
      const q = search.value.trim().toUpperCase();
      let visible = 0;
      rows.forEach(row => {
        const currency = row.querySelector('.currency').textContent;
        const show = !q || currency.includes(q);
        row.classList.toggle('hidden', !show);
        if (show) visible++;
      });
      count.textContent = visible + ' currencies';
    });
  </script>
</body>
</html>`;

  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
};

export const config: Config = {
  path: "/",
};