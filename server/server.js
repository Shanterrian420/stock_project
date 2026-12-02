const express = require("express");
const bcrypt = require("bcryptjs");
const cookieSession = require("cookie-session");
const { randomUUID } = require("crypto");

const {
  ensureFavoritesTable,
  ensureAuthTables,
  createUser,
  findUserByEmail,
  saveUserFavorite,
  listUserFavorites,
} = require("./db");

const YahooFinance = require("yahoo-finance2").default;
const yahooFinance = new YahooFinance();

const app = express();
const port = 3001;

app.use(express.json());

app.use(
  cookieSession({
    name: "stock_session",
    keys: [process.env.SESSION_SECRET || "development-secret-change-me"],
    httpOnly: true,
    sameSite: "lax",
    secure: false, // Local development over HTTP
    maxAge: 24 * 60 * 60 * 1000,
  })
);

/api/auth/register
/api/auth/login
/api/auth/me
/api/auth/logout

// Require a logged-in user for protected routes
function requireLogin(req, res, next) {
  if (!req.session?.user) {
    return res.status(401).json({ message: "Please log in first." });
  }

  next();
}

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

// Register a new account
app.post("/api/auth/register", async (req, res) => {
  const email =
    typeof req.body?.email === "string"
      ? req.body.email.trim().toLowerCase()
      : "";

  const password =
    typeof req.body?.password === "string"
      ? req.body.password
      : "";

  if (!email || !password) {
    return res.status(400).json({
      message: "Email and password are required.",
    });
  }

  if (password.length < 8) {
    return res.status(400).json({
      message: "Password must be at least 8 characters.",
    });
  }

  try {
    const existingUser = await findUserByEmail(email);

    if (existingUser) {
      return res.status(409).json({
        message: "An account with that email already exists.",
      });
    }

    const user = {
      userId: randomUUID(),
      email,
      passwordHash: await bcrypt.hash(password, 12),
    };

    await createUser(user);

    // Log the new user in automatically
    req.session.user = {
      userId: user.userId,
      email: user.email,
    };

    res.status(201).json({
      user: req.session.user,
    });
  } catch (error) {
    console.error("Registration failed:", error);
    res.status(500).json({
      message: "Couldn't create your account.",
    });
  }
});

// Log in to an existing account
app.post("/api/auth/login", async (req, res) => {
  const email =
    typeof req.body?.email === "string"
      ? req.body.email.trim().toLowerCase()
      : "";

  const password =
    typeof req.body?.password === "string"
      ? req.body.password
      : "";

  if (!email || !password) {
    return res.status(400).json({
      message: "Email and password are required.",
    });
  }

  try {
    const user = await findUserByEmail(email);

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({
        message: "Invalid email or password.",
      });
    }

    req.session.user = {
      userId: user.userId,
      email: user.email,
    };

    res.json({
      user: req.session.user,
    });
  } catch (error) {
    console.error("Login failed:", error);
    res.status(500).json({
      message: "Couldn't log in. Please try again.",
    });
  }
});

// Check the current login session
app.get("/api/auth/me", (req, res) => {
  if (!req.session?.user) {
    return res.status(401).json({
      message: "Not logged in.",
    });
  }

  res.json({
    user: req.session.user,
  });
});

// Log out
app.post("/api/auth/logout", (req, res) => {
  req.session = null;
  res.json({ message: "Logged out." });
});

// Look up a stock
async function findStock(ticker) {
  let summary;

  try {
    summary = await yahooFinance.quoteSummary(ticker, {
      modules: ["price", "assetProfile", "summaryDetail"],
    });
  } catch (error) {
    if (
      /^(not found|quote not found\b|no fundamentals data found\b)/i.test(
        error.message
      )
    ) {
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
    Number.isFinite(currentIncome) &&
    Number.isFinite(priorIncome) &&
    priorIncome > 0
      ? ((currentIncome - priorIncome) / priorIncome) * 100
      : null;

  const trailingPE = summary.summaryDetail?.trailingPE;
  const peRatio =
    Number.isFinite(trailingPE) && trailingPE > 0
      ? trailingPE
      : null;

  const pegRatio =
    peRatio !== null && growthRate > 0
      ? peRatio / growthRate
      : null;

  return {
    ticker: summary.price.symbol,
    companyName:
      summary.price.longName ||
      summary.price.shortName ||
      ticker,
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
      return res.status(404).json({
        message: `Ticker ${ticker} wasn't found.`,
      });
    }

    res.json(stock);
  } catch (error) {
    console.error("Stock lookup failed:", error);
    res.status(502).json({
      message: "Couldn't load stock data. Try again.",
    });
  }
});

// Load favorites for the logged-in user
app.get("/api/favorites", requireLogin, async (req, res) => {
  try {
    const userId = req.session.user.userId;
    res.json(await listUserFavorites(userId));
  } catch (error) {
    console.error("Couldn't load favorites:", error);
    res.status(500).json({
      message: "Couldn't load favorites.",
    });
  }
});

// Save a favorite for the logged-in user
app.post("/api/favorites", requireLogin, async (req, res) => {
  const input = req.body?.ticker;

  if (typeof input !== "string" || !input.trim()) {
    return res.status(400).json({
      message: "A ticker is required.",
    });
  }

  const ticker = input.trim().toUpperCase();

  try {
    const stock = await findStock(ticker);

    if (!stock) {
      return res.status(404).json({
        message: `Ticker ${ticker} wasn't found.`,
      });
    }

    await saveUserFavorite(req.session.user.userId, stock);
    res.json(stock);
  } catch (error) {
    console.error("Favorite save failed:", error);
    res.status(500).json({
      message: "Couldn't save the favorite.",
    });
  }
});

// Start the server after all tables are ready
Promise.all([ensureFavoritesTable(), ensureAuthTables()])
  .then(() => {
    app.listen(port, () => {
      console.log(`Stock server listening on port ${port}`);
    });
  })
  .catch((error) => {
    console.error("Could not start the stock server:", error);
    process.exitCode = 1;
  });
