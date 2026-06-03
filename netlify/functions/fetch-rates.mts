import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";

export default async (req: Request) => {
  const { next_run } = await req.json();
  console.log("Fetching GBP exchange rates. Next run:", next_run);

  try {
    // Uses the free open.er-api.com — no API key required, updates daily
    const response = await fetch("https://open.er-api.com/v6/latest/GBP");
    if (!response.ok) throw new Error(`API error: ${response.status}`);

    const data = await response.json();

    if (data.result !== "success") {
      throw new Error("Exchange rate API returned non-success result");
    }

    const rates = data.rates as Record<string, number>;
    const timestamp = data.time_last_update_utc || new Date().toUTCString();

    // Invert rates: data gives GBP per 1 unit of each currency.
    // We want: how many units of currency per 1 GBP.
    const ratesPerGBP: Record<string, number> = {};
    for (const [currency, rate] of Object.entries(rates)) {
      if (currency !== "GBP") {
        ratesPerGBP[currency] = rate;
      }
    }

    const store = getStore("exchange-rates");
    await store.setJSON("gbp-rates", {
      timestamp,
      fetchedAt: new Date().toISOString(),
      rates: ratesPerGBP,
    });

    console.log(
      `Stored ${Object.keys(ratesPerGBP).length} exchange rates successfully.`
    );
  } catch (err) {
    console.error("Failed to fetch exchange rates:", err);
  }
};

export const config: Config = {
  schedule: "0 9 * * *", // 9am UTC daily
};
