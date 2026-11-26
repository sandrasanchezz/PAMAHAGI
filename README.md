# PAMAHAGI – Disaster Relief Inventory Management System

PAMAHAGI is a web-based system designed to help relief workers manage donations, relief goods, inventory, and distributions. It provides a centralized database for monitoring available supplies, recording aid distribution, identifying low-stock or expiring items, and preparing reports.

## Features

- Dashboard with inventory summaries, stock alerts, and recent activities
- Donation and distribution records with add, edit, delete, search, and filter functions
- Automatic stock calculations and prevention of negative stock
- Unclaimed relief monitoring and claim status updates
- Low-stock and expiration alerts
- Activity logs for inventory operations and stock settings changes
- CSV exports and Excel-compatible report exports
- Admin and Staff accounts with session-based authentication
- Butuan City weather monitoring using the Open-Meteo API, including temperature, humidity, wind speed, and daily rain probability

## Technologies Used

| Component | Technology |
| --- | --- |
| Frontend | HTML, CSS, JavaScript |
| Backend | Node.js, Express.js |
| Database | PostgreSQL |
| Database connection | node-postgres (`pg`) |
| Authentication | express-session, bcryptjs |
| Security middleware | Helmet, express-rate-limit |
| Configuration | dotenv |
| API testing | Postman |
| External API | Open-Meteo Weather API |

## Project Structure

```text
PAMAHAGI/
├── public/
│   ├── images/
│   ├── index.html
│   ├── styles.css
│   └── script.js
├── postman/
├── PAMAHAGI API.postman_collection.json
├── createAdmin.js
├── database.sql
├── db.js
├── routes.js
├── server.js
├── package.json
├── package-lock.json
├── .env.example
├── .gitignore
├── README.md
└── API_DOCUMENTATION.md
```

## Prerequisites

- Node.js 22 or newer and npm
- A Neon PostgreSQL database or PostgreSQL running locally
- pgAdmin or another PostgreSQL client
- A web browser
- Postman (optional, for API testing)
- Internet connection for weather monitoring (the inventory system can operate locally without live weather data)

## Installation and Setup

### 1. Open the project

Extract the PAMAHAGI project and open its main folder in Visual Studio Code. Open the terminal and make sure you are in the folder containing `package.json`.

### 2. Install dependencies

```bash
npm ci
```

### 3. Set up the database

1. Open pgAdmin and connect to your PostgreSQL server.
2. Create a new database named `pamahagi`.
3. Right-click the new database and select **Query Tool**.
4. Open `database.sql`, copy its contents into the Query Tool, and execute the script once on the new database.

For Neon, open the SQL Editor for the intended project, branch, and database instead of pgAdmin, then run the same script once if the database is empty.

The script creates the six tables, three views, and default low-stock setting. It is intended for a fresh database, not one where these objects already exist. Do not drop existing tables or rerun the initial schema over an existing database.

### 4. Configure environment variables

Create a file named `.env` in the main project folder by copying `.env.example`. Use the following configuration and replace the placeholders with your own values:

```dotenv
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=YOUR_POSTGRESQL_PASSWORD
DB_NAME=pamahagi
DATABASE_URL=
PORT=3000
SESSION_SECRET=YOUR_RANDOM_SESSION_SECRET

ADMIN_PASSWORD=YOUR_STRONG_ADMIN_PASSWORD
NODE_ENV=development
```

When using Neon, paste the full Neon connection string into `DATABASE_URL` (retain its SSL options). This takes priority over the local database settings. Keep `NODE_ENV=development` when running on HTTP localhost.

Choose a strong admin password of at least 12 characters and at most 72 bytes. Never commit or share your actual `.env` file. Keep `.env.example` as a template without real secrets.

Generate a random session secret using the following command and paste its output into your local `.env` file:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 5. Create the administrator account

```bash
node createAdmin.js
```

The script initializes the `admin` account using the password in `ADMIN_PASSWORD`. Running it again updates the existing admin password.

### 6. Start the server

```bash
npm start
```

Open [http://localhost:3000](http://localhost:3000) in your browser. Keep the terminal running while using the system.

To verify the database connection, open [http://localhost:3000/api/test](http://localhost:3000/api/test).

The original logo and background images were not included in the supplied project files. Copy your existing `logo.png` and `background.png` into `public/images/` to restore the original design.

## Deploy on Vercel

1. Push the corrected project to GitHub without your `.env` file.
2. Import the repository into Vercel as an Express project, with the folder containing `server.js` as its root.
3. In Vercel Project Settings → Environment Variables, set `DATABASE_URL` to the Neon connection string and `SESSION_SECRET` to a strong random value. Set `NODE_ENV=production` for the production deployment.
4. With the same Neon database configured in your local `.env`, run `node createAdmin.js` once to create or update the admin account.
5. Redeploy and open the HTTPS website. Sign in using username `admin` and the password you chose locally.
6. If login fails, open `/api/test` on the deployed domain and check the Vercel runtime logs.

Use the same Neon database and branch for local setup and deployment. The server exports its Express app for Vercel, while `npm start` works for local development. User sessions remain in PostgreSQL.

## User Roles

| Feature | Admin | Staff |
| --- | --- | --- |
| View dashboard, inventory, reports and logs | Yes | Yes |
| View and refresh weather information | Yes | Yes |
| Manage donations and distributions | Yes | Yes |
| Mark pending relief as claimed | Yes | Yes |
| Change the low-stock threshold | Yes | No |
| View and create user accounts | Yes | No |
| Remove Staff accounts | Yes | No |

Sign in using the administrator account created during setup. Admin users can create Staff accounts from the **Users** tab.

## Database Design

| Table | Purpose |
| --- | --- |
| `users` | Stores user accounts, password hashes, and roles |
| `items` | Stores relief item names, categories, and units |
| `donations` | Records received relief goods |
| `distributions` | Records distributed or reserved relief goods |
| `activity_logs` | Records inventory-related actions |
| `settings` | Stores the low-stock threshold |

The `inventory`, `unclaimed_relief`, and `stock_alerts` views provide calculated stock levels, pending relief records, and stock statuses.

## API Documentation

See [API_DOCUMENTATION.md](API_DOCUMENTATION.md) for endpoint descriptions, request bodies, response examples, and status codes.

## External API Integration

PAMAHAGI uses the Open-Meteo Weather API to display weather information for Butuan City. This helps relief workers consider weather conditions when planning distributions.

- The dashboard requests weather data through `GET /api/weather` after login.
- Users can refresh weather information using the dashboard's weather button.
- The server limits weather requests to 30 per minute and sets an eight-second timeout for the external request.
- If the weather service is unavailable, the system displays an error message and keeps the main inventory functions available.

## Security and Data Reliability

- Passwords are hashed using bcryptjs.
- Session-based authentication and role checks protect restricted operations.
- Helmet and request rate limits provide additional protection.
- Parameterized database queries and input validation are used in database operations.
- Inventory changes use database transactions to prevent negative stock and roll back failed operations.
- The current session storage is intended for local development; production hosting requires additional configuration.

## API Testing

1. Open Postman and import `PAMAHAGI API.postman_collection.json`.
2. Start PostgreSQL and the PAMAHAGI server.
3. Use `http://localhost:3000/api` as the API base URL.
4. Update the login request with your own test account credentials and send it first.
5. Keep the session cookie for authenticated requests.
6. Add any endpoints missing from the imported collection, including `GET /api/weather`.
7. Compare responses with the API documentation and record actual results using fictional test data.

## Basic Workflow

1. Sign in to the system.
2. Record received items in **Donations**.
3. Record relief allocations in **Distributions**.
4. Monitor remaining stock and alerts in **Inventory** and **Dashboard**.
5. Mark pending distributions as claimed in **Unclaimed Relief**.
6. Review and export reports from **Reports**.
7. Check the weather panel on the dashboard when planning relief distributions.

## Troubleshooting

| Problem | Solution |
| --- | --- |
| Database connection failed | Check that PostgreSQL is running and the `.env` database settings are correct. |
| Port already in use | Stop the other local server or update `PORT` in `.env` and use the matching browser URL. |
| Cannot log in | Confirm that `createAdmin.js` was run successfully and use the configured password. |
| Cannot find a module | Run `npm ci` inside the main project folder. |
| Weather information unavailable | Check the internet connection and try refreshing the weather panel later. |

## Current Scope

The current version is configured for local use and includes live weather integration. Production deployment and formal testing results are not included in this submission. The application is intended for authorized relief management personnel. Weather information supports planning and should not replace official emergency advisories.
