import { useEffect, useState } from "react";

export default function App() {
  const [ticker, setTicker] = useState("");
  const [stock, setStock] = useState(null);
  const [isSearching, setIsSearching] = useState(false);

  const [favorites, setFavorites] = useState([]);
  const [isLoadingFavorites, setIsLoadingFavorites] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedIndustry, setSelectedIndustry] = useState("");

  // Authentication state
  const [user, setUser] = useState(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [authMode, setAuthMode] = useState("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authMessage, setAuthMessage] = useState("");
  const [isAuthSubmitting, setIsAuthSubmitting] = useState(false);

  // Check whether the browser already has a login session
  useEffect(() => {
    async function checkSession() {
      try {
        const response = await fetch("/api/auth/me", {
          credentials: "include",
        });

        if (response.ok) {
          const data = await response.json();
          setUser(data.user);
        }
      } catch (error) {
        console.error("Couldn't check login session:", error);
      } finally {
        setIsCheckingSession(false);
      }
    }

    checkSession();
  }, []);

  // Load favorites only after a user is logged in
  useEffect(() => {
    if (isCheckingSession) return;

    if (!user) {
      setFavorites([]);
      setIsLoadingFavorites(false);
      return;
    }

    async function loadFavorites() {
      setIsLoadingFavorites(true);

      try {
        const response = await fetch("/api/favorites", {
          credentials: "include",
        });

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
  }, [user, isCheckingSession]);

  async function handleAuthSubmit(event) {
    event.preventDefault();

    if (isAuthSubmitting) return;

    setIsAuthSubmitting(true);
    setAuthMessage("");

    const endpoint =
      authMode === "register"
        ? "/api/auth/register"
        : "/api/auth/login";

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: authEmail,
          password: authPassword,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setAuthMessage(data.message || "Authentication failed.");
        return;
      }

      setUser(data.user);
      setAuthPassword("");
      setAuthMessage("");
    } catch (error) {
      console.error("Authentication error:", error);
      setAuthMessage("Couldn't connect to the server. Please try again.");
    } finally {
      setIsAuthSubmitting(false);
    }
  }

  async function handleLogout() {
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Logout failed");
      }

      setUser(null);
      setFavorites([]);
      setStock(null);
      setSelectedIndustry("");
      setAuthMessage("");
    } catch (error) {
      console.error("Couldn't log out:", error);
      window.alert("Couldn't log out. Please try again.");
    }
  }

  async function handleSearch(event) {
    event.preventDefault();

    const symbol = ticker.trim().toUpperCase();

    if (!symbol || isSearching) return;

    setIsSearching(true);
    setStock(null);

    try {
      const response = await fetch(
        `/api/stocks/${encodeURIComponent(symbol)}`
      );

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
    if (!user) {
      setAuthMessage("Please log in to save favorites.");
      return;
    }

    setIsSaving(true);

    try {
      const response = await fetch("/api/favorites", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ticker: stockToSave.ticker,
        }),
      });

      if (response.status === 401) {
        setUser(null);
        setFavorites([]);
        setAuthMessage("Your session expired. Please log in again.");
        return;
      }

      if (!response.ok) {
        throw new Error(`Favorite save failed: ${response.status}`);
      }

      const savedStock = await response.json();

      setFavorites((currentFavorites) => [
        ...currentFavorites.filter(
          (favorite) => favorite.ticker !== savedStock.ticker
        ),
        savedStock,
      ]);
    } catch (error) {
      console.error("Couldn't save favorite:", error);
      window.alert("Couldn't save this stock. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  const isFavorite =
    stock &&
    favorites.some((favorite) => favorite.ticker === stock.ticker);

  const industries = [
    ...new Set(favorites.map((favorite) => favorite.industry)),
  ].sort();

  const visibleFavorites = selectedIndustry
    ? favorites.filter(
        (favorite) => favorite.industry === selectedIndustry
      )
    : favorites;

  return (
    <main>
      <h1>Stock Lookup</h1>

      {/* Login and registration */}
      <section>
        {isCheckingSession ? (
          <p>Checking login session...</p>
        ) : user ? (
          <>
            <p>
              Logged in as <strong>{user.email}</strong>
            </p>

            <button type="button" onClick={handleLogout}>
              Log Out
            </button>
          </>
        ) : (
          <>
            <h2>
              {authMode === "login" ? "Log In" : "Create Account"}
            </h2>

            <form onSubmit={handleAuthSubmit}>
              <div>
                <label htmlFor="auth-email">Email</label>{" "}
                <input
                  id="auth-email"
                  type="email"
                  value={authEmail}
                  onChange={(event) =>
                    setAuthEmail(event.target.value)
                  }
                  required
                  autoComplete="email"
                />
              </div>

              <div>
                <label htmlFor="auth-password">Password</label>{" "}
                <input
                  id="auth-password"
                  type="password"
                  value={authPassword}
                  onChange={(event) =>
                    setAuthPassword(event.target.value)
                  }
                  required
                  minLength={authMode === "register" ? 8 : undefined}
                  autoComplete={
                    authMode === "register"
                      ? "new-password"
                      : "current-password"
                  }
                />
              </div>

              <button
                type="submit"
                disabled={isAuthSubmitting}
              >
                {isAuthSubmitting
                  ? "Please wait..."
                  : authMode === "login"
                    ? "Log In"
                    : "Register"}
              </button>
            </form>

            <p>
              {authMode === "login"
                ? "Don't have an account?"
                : "Already have an account?"}{" "}
              <button
                type="button"
                onClick={() => {
                  setAuthMode(
                    authMode === "login" ? "register" : "login"
                  );
                  setAuthMessage("");
                }}
              >
                {authMode === "login"
                  ? "Register"
                  : "Log In"}
              </button>
            </p>

            {authMessage && <p>{authMessage}</p>}
          </>
        )}
      </section>

      {/* Stock search */}
      <form onSubmit={handleSearch}>
        <label htmlFor="ticker">Ticker symbol</label>{" "}
        <input
          id="ticker"
          value={ticker}
          onChange={(event) => setTicker(event.target.value)}
          placeholder="Enter a ticker"
        />{" "}
        <button
          type="submit"
          disabled={!ticker.trim() || isSearching}
        >
          {isSearching ? "Searching..." : "Search"}
        </button>
      </form>

      {stock && (
        <section>
          <h2>
            {stock.companyName} ({stock.ticker})
          </h2>

          <p>Industry: {stock.industry}</p>
          <p>
            Year-over-year net income growth: {stock.growthRate}%
          </p>
          <p>P/E ratio: {stock.peRatio}</p>
          <p>PEG ratio: {stock.pegRatio}</p>

          <button
            type="button"
            onClick={() => addFavorite(stock)}
            disabled={
              !user ||
              isFavorite ||
              isLoadingFavorites ||
              isSaving
            }
          >
            {!user
              ? "Log In to Save"
              : isFavorite
                ? "Saved to Favorites"
                : isSaving
                  ? "Saving..."
                  : "Add to Favorites"}
          </button>
        </section>
      )}

      {/* Favorites */}
      <aside>
        <h2>Favorites</h2>

        {!user ? (
          <p>Log in to view and save your favorites.</p>
        ) : isLoadingFavorites ? (
          <p>Loading favorites...</p>
        ) : (
          <>
            <label htmlFor="industry">Industry</label>{" "}
            <select
              id="industry"
              value={selectedIndustry}
              onChange={(event) =>
                setSelectedIndustry(event.target.value)
              }
            >
              <option value="">All Industries</option>

              {industries.map((industry) => (
                <option key={industry} value={industry}>
                  {industry}
                </option>
              ))}
            </select>

            {favorites.length === 0 && (
              <p>No favorites yet.</p>
            )}

            <ul>
              {visibleFavorites.map((favorite) => (
                <li key={favorite.ticker}>
                  <strong>
                    {favorite.ticker} — {favorite.companyName}
                  </strong>

                  <div>{favorite.industry}</div>

                  <div>
                    Growth: {favorite.growthRate}% · P/E:{" "}
                    {favorite.peRatio} · PEG: {favorite.pegRatio}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </aside>
    </main>
  );
}
