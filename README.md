<<<<<<< HEAD
# stock_project
=======
# Stock Lookup

An application for looking up U.S. stocks by ticker, comparing valuation metrics, and saving favorites by industry. 

## Project Guidelines
Users of this application should be able to perform:
- A stock lookup: User can enter a real ticker and display its company name, industry, year-over-year net income growth, trailing P/E, and PEG. It should also show a popup for an unknown ticker

- Favorite a stock: User can save a stock and its industry in DynamoDB. It should show saved stocks and their metrics after a refresh, and have the ability to filter by industry and switch back to All Industries

## Team Responsibilities

Ellington Hughes was in charge of the application implementation and stock lookup. He also wrote the application code with the help of Shanterrian Walker. Shanterrian also was in charge of testing the favorites, persistence, and industry filtering. He also verifies the workflow from a fresh clone and contributes the test results or demo notes through a pull request.


## Getting Started

You’ll need Git, Node.js 22 or later, npm, and Docker Desktop with Docker Compose. Clone the project and run these commands from the repository root:

```bash
npm install --include=dev
npm --prefix server install
docker compose up -d dynamodb
```

Start Express in one terminal:

```bash
cd server
node server.js
```

In a second terminal, from the repository root, start Vite:

```bash
npm run dev
```

Open the **Local** URL printed by Vite, usually `http://localhost:5173/`. Express runs on port `3001`. Vite proxies `/api` requests to Express. DynamoDB Local is mapped to `127.0.0.1:8002` and uses a named Docker volume. An internet connection is required for Yahoo Finance lookups.

## Project Structure

| File | Purpose |
| --- | --- |
| `src/App.jsx` | Search form, stock metrics, favorites sidebar, and industry filter |
| `vite.config.js` | Development proxy for API requests |
| `server/server.js` | Express routes, Yahoo Finance integration, and metric calculations |
| `server/db.js` | DynamoDB client, table setup, and favorites reads and writes |
| `compose.yaml` | DynamoDB Local service and persistent storage |

## API Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/health` | Check that Express is running |
| GET | `/api/stocks/:ticker` | Fetch company information and metrics for a ticker |
| GET | `/api/favorites` | Load saved stocks |
| POST | `/api/favorites` | Save a stock with a JSON body such as `{"ticker":"AAPL"}` |

The backend calculates growth using the latest two annual net income values returned by Yahoo Finance. It subtracts prior-year income from current-year income, divides by prior-year income, and multiplies by 100. The app calculates PEG by dividing trailing P/E by the growth rate expressed as a percentage number. A growth rate of 20% uses 20 in that calculation.

DynamoDB stores the ticker, company name, industry, and metrics in the `StockFavorites` table. The ticker is the primary key, so saving the same ticker again updates the same record. React filters the loaded favorites by industry.

## Testing and Demo

1. Search for `AAPL`. Confirm the result includes its company name, industry, and metrics.
2. Save `AAPL` and a stock from a different industry, such as `JPM`. Confirm that each appears once in Favorites.
3. Refresh the page. Verify that both favorites appear before you search again.
4. Select one stock’s industry. Verify that only matching favorites are visible. Select **All Industries** to restore the list.
5. Search for `ZZZZINVALID` and confirm the invalid-ticker popup appears.
6. After metric formatting is complete, verify that available metrics show two decimals and unavailable values show **N/A**.

## Troubleshooting

If Express stalls during table startup, check the database logs from the repository root:

```bash
docker compose ps
docker compose logs --tail=60 dynamodb
```

If the logs show SQLite’s `unable to open database file` error and you are using the project’s named volume, give the DynamoDB container user ownership of its mounted data directory:

```bash
db_owner=$(docker compose exec -T dynamodb sh -c 'echo "$(id -u):$(id -g)"') &&
docker compose exec -T --user root dynamodb \
  chown -R "$db_owner" /home/dynamodblocal/data
```

Restart Express and check `http://localhost:3001/health`.

## Stopping the Project

Press **Ctrl+C** in the Express and Vite terminals. From the repository root, run `docker compose down`. The named volume retains saved favorites.

## Technologies Used

React, Vite, Node.js, Express, `yahoo-finance2`, AWS SDK for JavaScript v3, DynamoDB Local, Docker Compose, and GitHub.
>>>>>>> partner/main
