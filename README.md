# PAMAHAGI – Disaster Relief Inventory Management System

PAMAHAGI is a web-based system that helps relief workers manage donations, relief goods, inventory, and distributions. It provides a centralized platform for monitoring supplies, tracking aid distribution, identifying low-stock or expiring items, and preparing reports.

## Live Demo

- Website: `https://pamahagi.vercel.app/`
- API base URL: `https://pamahagi.vercel.app/api`

## Features

- Dashboard with inventory summaries, stock alerts, and recent activities
- Donation and distribution management with search and filters
- Automatic stock calculations and prevention of negative stock
- Unclaimed relief monitoring and claim status updates
- Low-stock and expiration alerts
- Activity logs
- CSV and Excel-compatible report exports
- Admin and Staff accounts
- Butuan City weather monitoring through the Open-Meteo API

## Technologies Used

| Component | Technology |
| --- | --- |
| Frontend | HTML, CSS, JavaScript |
| Backend | Node.js, Express.js |
| Database | PostgreSQL |
| Cloud database | Neon PostgreSQL |
| Web hosting | Vercel |
| Version control | Git and GitHub |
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
├── server.js
├── routes.js
├── db.js
├── createAdmin.js
├── database.sql
├── session-setup.sql
├── package.json
├── package-lock.json
├── .env.example
├── .gitignore
├── PAMAHAGI API.postman_collection.json
├── API_DOCUMENTATION.md
└── README.md
```

## Installation and Local Setup

### 1. Prepare the project

Install Node.js 22 or newer and npm. Open the project folder in Visual Studio Code and run:

```bash
npm ci
```

### 2. Set up the database

Use PostgreSQL locally through pgAdmin or use Neon PostgreSQL through its SQL Editor. Run `database.sql` once on a new, empty database. For an existing PAMAHAGI database, run `session-setup.sql` to create the login session table without deleting existing records. Do not rerun the initial schema on a database that already contains the application tables.

### 3. Configure environment variables

Copy `.env.example` to `.env` in the main project folder and fill in the required values.

For Neon:

```dotenv
DATABASE_URL=YOUR_NEON_CONNECTION_STRING
SESSION_SECRET=YOUR_RANDOM_SESSION_SECRET
ADMIN_PASSWORD=YOUR_STRONG_ADMIN_PASSWORD
PORT=3000
NODE_ENV=development
```

For local PostgreSQL, leave `DATABASE_URL` empty and configure `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` instead.

Keep the SSL options in the Neon connection string. Generate a random session secret using:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 4. Create an administrator account

Choose a strong admin password of at least 12 characters and at most 72 bytes. If an administrator account does not already exist in the intended database, run:

```bash
node createAdmin.js
```

The username is `admin`. Running this script again updates the existing admin password.

### 5. Start the server

```bash
npm start
```

Open [http://localhost:3000](http://localhost:3000) and test the database connection at [http://localhost:3000/api/test](http://localhost:3000/api/test).

Place the original `logo.png` and `background.png` in `public/images/` if they are missing.

## Vercel Deployment

PAMAHAGI uses Vercel for web hosting and Neon PostgreSQL for cloud database storage.

1. Push the project to GitHub without the `.env` file.
2. Import the GitHub repository into Vercel as an Express project.
3. Set the root directory to the folder containing `package.json` and `server.js`. Keep the default build and output settings.
4. Add the following environment variables in Vercel:

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | Neon PostgreSQL connection string |
   | `SESSION_SECRET` | Strong random secret |
   | `NODE_ENV` | `production` |

5. Ensure the Neon database schema and session table are ready, and an authorized user account exists.
6. Click Deploy and open the assigned HTTPS domain.

Use the intended Neon database and branch when setting up accounts. Redeploy after changing environment variables. Verify the database connection using `/api/test` on the deployed domain.

## User Roles

| Feature | Admin | Staff |
| --- | --- | --- |
| View dashboard, inventory, reports, logs, and weather | Yes | Yes |
| Manage donations and distributions | Yes | Yes |
| Mark pending relief as claimed | Yes | Yes |
| Change low-stock threshold | Yes | No |
| View and create user accounts | Yes | No |
| Remove Staff accounts | Yes | No |

Admin users can create Staff accounts through the Users tab.

## Database Design

| Table | Purpose |
| --- | --- |
| `users` | Stores user accounts, password hashes, and roles |
| `items` | Stores relief item names, categories, and units |
| `donations` | Records received relief goods |
| `distributions` | Records distributed or reserved relief goods |
| `activity_logs` | Records inventory-related actions |
| `settings` | Stores the low-stock threshold |
| `session` | Stores login sessions |

The `inventory`, `unclaimed_relief`, and `stock_alerts` views provide calculated stock levels, pending relief records, and stock statuses.

## API Documentation and Testing

See [API_DOCUMENTATION.md](API_DOCUMENTATION.md) for detailed endpoints, request bodies, and response examples.

To test the API using Postman:

1. Import `PAMAHAGI API.postman_collection.json` into Postman.
2. Use `http://localhost:3000/api` for local development or the deployed Vercel domain followed by `/api` for production.
3. Send `GET /api/test` to verify the database connection.
4. Send `POST /api/login` with valid test account credentials before accessing protected endpoints.
5. Keep Postman's session cookie enabled and use fictional test records when testing changes.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/test` | Check database connection |
| POST | `/api/login` | Sign in |
| GET | `/api/me` | Check current user |
| GET | `/api/donations` | View donations |
| GET | `/api/distributions` | View distributions |
| GET | `/api/inventory` | View inventory |
| GET | `/api/unclaimed` | View unclaimed relief |
| GET | `/api/alerts` | View stock alerts |
| GET | `/api/logs` | View activity logs |
| GET | `/api/weather` | View weather information |
| POST | `/api/logout` | Sign out |

## External API Integration

PAMAHAGI uses the Open-Meteo Weather API to display temperature, humidity, wind speed, and rain probability for Butuan City. Weather information supports relief distribution planning. The main inventory features remain available if the weather service is unavailable.

## Security and Data Reliability

- Passwords are hashed using bcryptjs.
- Session-based authentication and role checks protect restricted operations.
- Login sessions are stored in PostgreSQL.
- Helmet and request rate limits provide additional protection.
- Parameterized queries and input validation are used in database operations.
- Inventory changes use database transactions to prevent negative stock and roll back failed operations.
- Vercel environment variables keep deployment credentials outside the source code, and the hosted website uses HTTPS.

## Basic Workflow

1. Sign in to the system.
2. Record received items in Donations.
3. Record relief allocations in Distributions.
4. Monitor remaining stock and alerts in Inventory and Dashboard.
5. Mark pending distributions as claimed in Unclaimed Relief.
6. Review and export reports from Reports.
7. Check weather conditions when planning relief distribution.

## Troubleshooting

| Problem | Solution |
| --- | --- |
| Database connection failed | Check the Neon connection string or local PostgreSQL settings. |
| Cannot log in | Confirm that the account and session table exist in the intended database. |
| Internal server error on Vercel | Check environment variables and runtime logs, then redeploy if configuration changed. |
| Cannot find a module | Run `npm ci` inside the main project folder. |
| Weather information unavailable | Try refreshing the weather panel later. |

## Current Scope

PAMAHAGI supports local development and cloud deployment through Vercel and Neon. Deployment and API behavior should be verified before use with real relief records. The system is intended for authorized relief management personnel. Weather information should not replace official emergency advisories.
