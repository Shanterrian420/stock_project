import { useEffect, useState } from "react";

export default function App() {
  const [ticker, setTicker] = useState("");
  const [stock, setStock] = useState(null);
  const [isSearching, setIsSearching] = useState(false);
  const [favorites, setFavorites] = useState([]);
  const [isLoadingFavorites, setIsLoadingFavorites] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedIndustry, setSelectedIndustry] = useState("");

  useEffect(() => {
    async function loadFavorites() {
      try {
        const response = await fetch("/api/favorites");
        if (!response.ok) {
          throw new Error(`Favorites request failed: ${response.status}`);
        }
  
        setFavorites(await response.json());
      } catch (error) {
        console.error("Couldn't load favorites:", error);
      } finally {
        setIsLoadingFavorites(false);
      }
    }
  
    loadFavorites();
  }, []);


  async function handleSearch(event) {
    event.preventDefault();

    const symbol = ticker.trim();
    if (!symbol || isSearching) return;

    setIsSearching(true);
    setStock(null);

    try {
      const response = await fetch(`/api/stocks/${encodeURIComponent(symbol)}`);

      if (response.status === 404) {
        const { message } = await response.json();
        window.alert(`${message} Check the symbol and try again.`);
        return;
      }

      if (!response.ok) {
        throw new Error("Stock lookup failed");
      }

      setStock(await response.json());
    } catch {
      window.alert("Couldn't look up the stock. Please try again.");
    } finally {
      setIsSearching(false);
    }
  }

  async function addFavorite(stockToSave) {
    setIsSaving(true);
  
    try {
      const response = await fetch("/api/favorites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticker: stockToSave.ticker }),
      });
  
      if (!response.ok) {
        throw new Error(`Favorite save failed: ${response.status}`);
      }
  
      const savedStock = await response.json();
      setFavorites((currentFavorites) => [
        ...currentFavorites.filter((favorite) => favorite.ticker !== savedStock.ticker),
        savedStock,
      ]);
    } catch (error) {
      console.error("Couldn't save favorite:", error);
      window.alert("Couldn't save this stock. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }
  
  const isFavorite = stock && favorites.some(
    (favorite) => favorite.ticker === stock.ticker
  );

  const industries = [...new Set(favorites.map((favorite) => favorite.industry))].sort();

  const visibleFavorites = selectedIndustry
    ? favorites.filter((favorite) => favorite.industry === selectedIndustry)
    : favorites;

  return (
    <main>
      <h1>Stock Lookup</h1>

      <form onSubmit={handleSearch}>
        <label htmlFor="ticker">Ticker symbol</label>{" "}
        <input
          id="ticker"
          value={ticker}
          onChange={(event) => setTicker(event.target.value)}
          placeholder="Enter a ticker"
        />{" "}
        <button type="submit" disabled={!ticker.trim() || isSearching}>
          {isSearching ? "Searching…" : "Search"}
        </button>
      </form>

      {stock && (
        <section>
          <h2>{stock.companyName} ({stock.ticker})</h2>
          <p>Industry: {stock.industry}</p>
          <p>Year-over-year net income growth: {stock.growthRate}%</p>
          <p>P/E ratio: {stock.peRatio}</p>
          <p>PEG ratio: {stock.pegRatio}</p>
          <button
            type="button"
            onClick={() => addFavorite(stock)}
            disabled={isFavorite || isLoadingFavorites || isSaving}
          >
            {isFavorite ? "Saved to Favorites" : "Add to Favorites"}
          </button>
        </section>
      )}

        <aside>
            <h2>Favorites</h2>
            <label htmlFor="industry">Industry</label>{" "}
            <select
              id="industry"
              value={selectedIndustry}
              onChange={(event) => setSelectedIndustry(event.target.value)}
            >
              <option value="">All Industries</option>
              {industries.map((industry) => (
                <option key={industry} value={industry}>
                  {industry}
                </option>
              ))}
            </select>
            {favorites.length === 0 && <p>No favorites yet.</p>}

            <ul>
                {visibleFavorites.map((favorite) => (
                <li key={favorite.ticker}>
                    <strong>{favorite.ticker} — {favorite.companyName}</strong>
                    <div>{favorite.industry}</div>
                    <div>
                        Growth: {favorite.growthRate}% · P/E: {favorite.peRatio} · PEG: {favorite.pegRatio}
                    </div>
                </li>
                ))}
            </ul>
        </aside> 
    </main>
  );
}