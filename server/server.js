const express = require("express");

const app = express();
app.use(express.json())
const port = 3001;
const { ensureFavoritesTable, saveFavorite, listFavorites } = require("./db");
const YahooFinance = require("yahoo-finance2").default;
const yahooFinance = new YahooFinance();

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});



async function findStock(ticker) {
  let summary;

  try {
    summary = await yahooFinance.quoteSummary(ticker, {
      modules: ["price", "assetProfile", "summaryDetail"],
    });
  } catch (error) {
    if (/^(not found|quote not found\b|no fundamentals data found\b)/i.test(error.message)) {
      return null;
    }
    throw error;
  }

  if (!summary?.price?.symbol) return null;

  const annualReports = await yahooFinance.fundamentalsTimeSeries(ticker, {
    period1: `${new Date().getFullYear() - 4}-01-01`,
    type: "annual",
    module: "financials",
  });

  const [latest, previous] = annualReports
    .filter((report) => report.periodType === "12M")
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  const currentIncome = latest?.netIncome;
  const priorIncome = previous?.netIncome;
  const growthRate =
    Number.isFinite(currentIncome) && Number.isFinite(priorIncome) && priorIncome > 0
      ? ((currentIncome - priorIncome) / priorIncome) * 100
      : null;

  const trailingPE = summary.summaryDetail?.trailingPE;
  const peRatio = Number.isFinite(trailingPE) && trailingPE > 0 ? trailingPE : null;
  const pegRatio = peRatio !== null && growthRate > 0 ? peRatio / growthRate : null;

  return {
    ticker: summary.price.symbol,
    companyName: summary.price.longName || summary.price.shortName || ticker,
    industry: summary.assetProfile?.industry || "Unknown",
    growthRate,
    peRatio,
    pegRatio,
  };
}

app.get("/api/stocks/:ticker", async (req, res) => {
  const ticker = req.params.ticker.trim().toUpperCase();

  try {
    const stock = await findStock(ticker);

    if (!stock) {
      return res.status(404).json({ message: `Ticker ${ticker} wasn't found.` });
    }

    res.json(stock);
  } catch (error) {
    console.error("Stock lookup failed:", error);
    res.status(502).json({ message: "Couldn't load stock data. Try again." });
  }
});

app.get("/api/favorites", async (req, res) => {
try {
  res.json(await listFavorites());
} catch (error) {
  console.error(error);
  res.status(500).json({ message: "Couldn't load favorites." });
}
});

app.post("/api/favorites", async (req, res) => {
const input = req.body?.ticker;
if (typeof input !== "string" || !input.trim()) {
  return res.status(400).json({ message: "A ticker is required." });
}
  
    const ticker = input.trim().toUpperCase();

    try {
      const stock = await findStock(ticker);

      if (!stock) {
        return res.status(404).json({ message: `Ticker ${ticker} wasn't found.` });
      }

      await saveFavorite(stock);
      res.json(stock);
    } catch (error) {
      console.error("Favorite save failed:", error);
      res.status(500).json({ message: "Couldn't save the favorite." });
    }
  });



ensureFavoritesTable()
  .then(() => {
    app.listen(port, () => {
      console.log(`Stock server listening on port ${port}`);
    });
  })
  .catch((error) => {
    console.error("Could not start the stock server:", error);
    process.exitCode = 1;
  });