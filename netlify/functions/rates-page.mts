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
    const lines = ["Currency ISO Code,Rate to GBP,GBP to CCY"];
    lines.push("GBP,1.000000,1.000000");
    for (const currency of sortedCurrencies) {
      const rate = data.rates[currency];
      const inverse = rate !== 0 ? (1 / rate).toFixed(6) : "N/A";
      lines.push(currency + "," + inverse + "," + rate.toFixed(6));
    }
    return new Response(lines.join("\r\n"), {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": 'attachment; filename="gbp-rates-' + new Date().toISOString().slice(0, 10) + '.csv"',
      },
    });
  }

  if (format === "json") {
    return new Response(JSON.stringify(data, null, 2), {
      headers: { "Content-Type": "application/json" },
    });
  }

  const gbpRow =
    '<tr class="gbp-row"><td class="currency">GBP</td><td class="rate inverse">1.000000</td><td class="rate">1.000000</td></tr>';

  const tableRows = gbpRow + sortedCurrencies
    .map((currency) => {
      const rate = data!.rates[currency];
      const inverse = rate !== 0 ? (1 / rate).toFixed(6) : "N/A";
      return '<tr><td class="currency">' + currency + '</td><td class="rate inverse">' + inverse + '</td><td class="rate">' + rate.toFixed(6) + '</td></tr>';
    })
    .join("");

  const ratesJson = JSON.stringify({ GBP: 1, ...data.rates });

  const ccyOptions = sortedCurrencies.map((c) => '<option value="' + c + '">' + c + '</option>').join("");

  const html = '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="UTF-8" />\n<meta name="viewport" content="width=device-width, initial-scale=1.0" />\n<title>GBP Exchange Rates</title>\n<link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">\n<style>\n*,*::before,*::after{box-sizing:border-box;margin:0;padding:0;}\n:root{--bg:#f4f6f9;--surface:#ffffff;--surface2:#eef1f6;--border:#dde2ea;--accent:#2563eb;--accent-dim:rgba(37,99,235,0.08);--text:#1a2033;--text-mid:#4b5772;--text-dim:#8894aa;--mono:"IBM Plex Mono",monospace;--sans:"Inter",sans-serif;--radius:8px;--shadow:0 1px 3px rgba(0,0,0,0.08);--shadow-md:0 4px 12px rgba(0,0,0,0.08);}\nbody{background:var(--bg);color:var(--text);font-family:var(--sans);min-height:100vh;padding:2rem 1.5rem 4rem;}\nheader{max-width:900px;margin:0 auto 1.5rem;display:flex;justify-content:space-between;align-items:flex-end;gap:1rem;flex-wrap:wrap;}\n.title-block h1{font-size:1.5rem;font-weight:600;color:var(--text);letter-spacing:-0.02em;}\n.title-block p{margin-top:0.25rem;font-size:0.78rem;color:var(--text-dim);font-family:var(--mono);}\n.actions{display:flex;gap:0.5rem;flex-wrap:wrap;}\n.btn{font-family:var(--mono);font-size:0.72rem;padding:0.4rem 0.85rem;border-radius:6px;border:1px solid var(--border);background:var(--surface);color:var(--text-mid);text-decoration:none;cursor:pointer;transition:all 0.15s;box-shadow:var(--shadow);}\n.btn:hover{border-color:var(--accent);color:var(--accent);background:var(--accent-dim);}\n.converter{max-width:900px;margin:0 auto 1.5rem;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);box-shadow:var(--shadow-md);padding:1.25rem 1.5rem;}\n.converter h2{font-size:0.78rem;font-weight:600;text-transform:uppercase;letter-spacing:0.07em;color:var(--text-dim);margin-bottom:1rem;}\n.converter-grid{display:grid;grid-template-columns:1fr 1fr 1fr 1fr auto;gap:0.75rem;align-items:end;}\n@media(max-width:700px){.converter-grid{grid-template-columns:1fr 1fr;}}\n.field label{display:block;font-size:0.72rem;font-weight:500;color:var(--text-dim);margin-bottom:0.35rem;text-transform:uppercase;letter-spacing:0.05em;}\n.field select,.field input{width:100%;background:var(--surface);border:1px solid var(--border);border-radius:6px;padding:0.55rem 0.75rem;font-family:var(--mono);font-size:0.85rem;color:var(--text);outline:none;transition:border-color 0.15s,box-shadow 0.15s;box-shadow:var(--shadow);}\n.field select:focus,.field input:focus{border-color:var(--accent);box-shadow:0 0 0 3px rgba(37,99,235,0.12);}\n.result-box{background:var(--accent-dim);border:1px solid rgba(37,99,235,0.2);border-radius:6px;padding:0.55rem 0.75rem;font-family:var(--mono);font-size:0.95rem;font-weight:600;color:var(--accent);min-height:38px;display:flex;align-items:center;}\n.result-label{font-size:0.72rem;font-weight:500;color:var(--text-dim);margin-bottom:0.35rem;text-transform:uppercase;letter-spacing:0.05em;}\n.search-bar{max-width:900px;margin:0 auto 0.75rem;}\n#search{width:100%;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:0.6rem 1rem;font-family:var(--mono);font-size:0.85rem;color:var(--text);outline:none;transition:border-color 0.15s,box-shadow 0.15s;box-shadow:var(--shadow);}\n#search:focus{border-color:var(--accent);box-shadow:0 0 0 3px rgba(37,99,235,0.12);}\n#search::placeholder{color:var(--text-dim);}\n.table-wrapper{max-width:900px;margin:0 auto;border:1px solid var(--border);border-radius:var(--radius);overflow:hidden;box-shadow:var(--shadow);}\ntable{width:100%;border-collapse:collapse;font-family:var(--mono);font-size:0.83rem;}\nthead{background:var(--surface2);position:sticky;top:0;z-index:10;}\nthead th{padding:0.8rem 1.2rem;text-align:left;font-size:0.68rem;text-transform:uppercase;letter-spacing:0.08em;color:var(--text-dim);border-bottom:1px solid var(--border);font-weight:600;}\nthead th:not(:first-child){text-align:right;}\ntbody tr{background:var(--surface);border-bottom:1px solid var(--border);transition:background 0.1s;}\ntbody tr:last-child{border-bottom:none;}\ntbody tr:hover{background:var(--accent-dim);}\ntbody tr.hidden{display:none;}\ntr.gbp-row td{color:var(--text-dim);font-style:italic;}\ntd{padding:0.6rem 1.2rem;}\ntd.currency{font-weight:500;color:var(--text);letter-spacing:0.03em;}\ntd.rate{text-align:right;color:var(--text-mid);}\ntd.inverse{text-align:right;color:var(--accent);font-weight:500;}\n.count{max-width:900px;margin:0.6rem auto 0;font-size:0.72rem;color:var(--text-dim);font-family:var(--mono);text-align:right;}\n.pill{display:inline-block;background:var(--accent-dim);color:var(--accent);border:1px solid rgba(37,99,235,0.2);border-radius:4px;padding:0.1rem 0.45rem;font-size:0.68rem;font-family:var(--mono);margin-left:0.5rem;vertical-align:middle;font-weight:500;}\nfooter{max-width:900px;margin:2rem auto 0;padding-top:1rem;border-top:1px solid var(--border);font-size:0.72rem;font-family:var(--mono);color:var(--text-dim);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;}\nfooter a{color:var(--accent);text-decoration:none;}\nfooter a:hover{text-decoration:underline;}\n</style>\n</head>\n<body>\n<header><div class="title-block"><h1>GBP Exchange Rates <span class="pill">LIVE</span></h1><p>Updated: ' + data.timestamp + '</p></div><div class="actions"><a class="btn" href="?format=csv">CSV</a><a class="btn" href="?format=json">JSON</a></div></header>\n<div class="converter"><h2>Currency Converter</h2><div class="converter-grid"><div class="field"><label>Currency</label><select id="conv-ccy"><option value="">Select...</option><option value="GBP">GBP</option>' + ccyOptions + '</select></div><div class="field"><label>Direction</label><select id="conv-dir"><option value="to-gbp">Rate to GBP</option><option value="from-gbp">GBP to CCY</option></select></div><div class="field"><label>Rate</label><input id="conv-rate" type="text" readonly placeholder="-" tabindex="-1" style="background:var(--surface2);color:var(--text-dim);" /></div><div class="field"><label>Amount</label><input id="conv-amount" type="number" placeholder="e.g. 10000" min="0" /></div><div><div class="result-label">Result</div><div class="result-box" id="conv-result">-</div></div></div></div>\n<div class="search-bar"><input id="search" type="text" placeholder="Filter by currency code (e.g. USD, EUR)..." autocomplete="off" /></div>\n<div class="table-wrapper"><table id="rates-table"><thead><tr><th>Currency ISO Code</th><th style="text-align:right">Rate to GBP</th><th style="text-align:right">GBP to CCY</th></tr></thead><tbody>' + tableRows + '</tbody></table></div>\n<div class="count" id="count">' + (sortedCurrencies.length + 1) + ' currencies</div>\n<footer><span>Data source: <a href="https://open.er-api.com" target="_blank" rel="noopener">open.er-api.com</a> - exchange rates updated daily</span><span>Rates shown per 1 GBP</span></footer>\n<script>\nvar search=document.getElementById("search");var rows=document.querySelectorAll("#rates-table tbody tr");var countEl=document.getElementById("count");\nsearch.addEventListener("input",function(){var q=search.value.trim().toUpperCase();var visible=0;rows.forEach(function(row){var currency=row.querySelector(".currency").textContent.trim();var show=!q||currency.includes(q);row.classList.toggle("hidden",!show);if(show)visible++;});countEl.textContent=visible+" currencies";});\nvar allRates=' + ratesJson + ';\nvar ccySel=document.getElementById("conv-ccy");var dirSel=document.getElementById("conv-dir");var rateBox=document.getElementById("conv-rate");var amtBox=document.getElementById("conv-amount");var resultEl=document.getElementById("conv-result");\nfunction getRate(){var ccy=ccySel.value;var dir=dirSel.value;if(!ccy||!allRates[ccy])return null;var gbpToCcy=allRates[ccy];if(dir==="to-gbp"){return gbpToCcy!==0?1/gbpToCcy:null;}else{return gbpToCcy;}}\nfunction updateConverter(){var rate=getRate();var amt=parseFloat(amtBox.value);var ccy=ccySel.value;var dir=dirSel.value;if(rate===null){rateBox.value="-";resultEl.textContent="-";return;}rateBox.value=rate.toFixed(6);if(!isNaN(amt)&&amtBox.value!==""){var result=amt*rate;var formatted=result.toLocaleString("en-GB",{minimumFractionDigits:2,maximumFractionDigits:2});var toLabel=dir==="to-gbp"?"GBP":ccy;resultEl.textContent=formatted+" "+toLabel;}else{resultEl.textContent="-";}}\nccySel.addEventListener("change",updateConverter);dirSel.addEventListener("change",updateConverter);amtBox.addEventListener("input",updateConverter);\n</script>\n</body>\n</html>';

  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
};

export const config: Config = {
  path: "/",
};
