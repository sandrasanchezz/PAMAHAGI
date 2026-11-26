require("dotenv").config();

const express = require("express");
const bcrypt = require("bcryptjs");
const session = require("express-session");
const PgSession = require("connect-pg-simple")(session);
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const path = require("path");
const pool = require("./db");
const routes = require("./routes");

const app = express();
const production = process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
if (!process.env.SESSION_SECRET) {
    throw new Error("SESSION_SECRET must be configured.");
}
if (production) {
    app.set("trust proxy", 1);
}

app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            styleSrc: ["'self'", "'unsafe-inline'"]
        }
    }
}));

app.use(express.json());

app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});

app.use(session({
    store: new PgSession({
        pool: pool,
        tableName: "session",
        createTableIfMissing: true
    }),

    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    rolling: true,

    cookie: {
        httpOnly: true,
        secure: production,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 1000
    }
}));

app.use(express.static(
    path.join(__dirname, "public")
));

// Database connection test
app.get("/api/test", async (req, res) => {
    try {
        await pool.query("SELECT 1");

        res.json({
            message: "PostgreSQL connected successfully"
        });
    } catch (error) {
        res.status(500).json({
            message: "Database connection failed"
        });
    }
});

// Login protection
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10
});

// Login
app.post("/api/login", loginLimiter, async (req, res) => {
    try {
        const { username, password } = req.body;

        if (typeof username !== "string" ||
            typeof password !== "string") {
            return res.status(400).json({
                message: "Username and password required"
            });
        }

        const result = await pool.query(
            "SELECT * FROM users WHERE username = $1",
            [username]
        );

        const user = result.rows[0];

        if (!user || !await bcrypt.compare(
            password, user.password_hash
        )) {
            return res.status(401).json({
                message: "Invalid username or password"
            });
        }

        req.session.regenerate(error => {
            if (error) {
                return res.status(500).json({
                    message: "Login failed"
                });
            }

            req.session.user = {
                id: user.user_id,
                username: user.username,
                role: user.role
            };

            req.session.save(saveError => {
                if (saveError) {
                    console.error("Session save failed:", saveError.code || saveError.name);
                    return res.status(500).json({ message: "Unable to save login session" });
                }
                res.json(req.session.user);
            });
        });

    } catch (error) {
        console.error("Login failed:", error.code || error.name);
        res.status(500).json({
            message: "Login failed"
        });
    }
});

// Require login
function requireLogin(req, res, next) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first"
        });
    }

    next();
}

function requireAdmin(req, res, next) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first"
        });
    }

    if (req.session.user.role !== "Admin") {
        return res.status(403).json({
            message: "Access denied"
        });
    }

    next();
}

// Logout
app.post("/api/logout", (req, res) => {
    req.session.destroy(error => {
        if (error) {
            return res.status(500).json({
                message: "Logout failed"
            });
        }

        res.clearCookie("connect.sid");
        res.json({ message: "Logged out" });
    });
});

// BUTUAN CITY WEATHER API
const weatherLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 30
});

app.get("/api/weather", requireLogin, weatherLimiter, async (req, res) => {
    try {
        const params = new URLSearchParams({
            latitude: 8.9475,
            longitude: 125.5406,
            current: "temperature_2m,relative_humidity_2m,wind_speed_10m",
            daily: "precipitation_probability_max",
            timezone: "Asia/Manila",
            forecast_days: 1
        });

        const response = await fetch(
            `https://api.open-meteo.com/v1/forecast?${params}`,
            { signal: AbortSignal.timeout(8000) }
        );

        if (!response.ok) {
            throw new Error("Weather API unavailable");
        }

        const data = await response.json();

        res.json({
            location: "Butuan City",
            temperature: data.current.temperature_2m,
            humidity: data.current.relative_humidity_2m,
            windSpeed: data.current.wind_speed_10m,
            rainChance: data.daily.precipitation_probability_max[0],
            updatedAt: data.current.time
        });

    } catch (error) {
        res.status(503).json({
            message: "Weather information is temporarily unavailable."
        });
    }
});

// Reusable database retrieval
function getRecords(route, query) {
    app.get(route, requireLogin, async (req, res) => {
        try {
            const result = await pool.query(query);
            res.json(result.rows);
        } catch (error) {
            res.status(500).json({
                message: "Unable to retrieve records"
            });
        }
    });
}

// Donations
getRecords("/api/donations", `
    SELECT d.*, i.item_name, i.category, i.unit
    FROM donations d
    JOIN items i ON d.item_id = i.item_id
    ORDER BY d.donation_date DESC
`);

// Distributions
getRecords("/api/distributions", `
    SELECT d.*, i.item_name, i.unit
    FROM distributions d
    JOIN items i ON d.item_id = i.item_id
    ORDER BY d.distribution_date DESC
`);

// Inventory
getRecords("/api/inventory",
    "SELECT * FROM inventory"
);

// Unclaimed relief
getRecords("/api/unclaimed",
    "SELECT * FROM unclaimed_relief"
);

// Stock alerts
getRecords("/api/alerts",
    "SELECT * FROM stock_alerts"
);

// Activity logs
getRecords("/api/logs",
    "SELECT * FROM activity_logs ORDER BY created_at DESC"
);

// Settings
getRecords("/api/settings",
    "SELECT * FROM settings"
);

// Start server
const PORT = process.env.PORT || 3000;

app.get("/api/me", requireLogin, (req, res) => {
    res.json(req.session.user);
});

app.use("/api", routes);

app.get("/api/users", requireAdmin, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT user_id, username, role
             FROM users
             ORDER BY user_id`
        );

        res.json(result.rows);

    } catch (error) {
        res.status(500).json({
            message: "Unable to retrieve users"
        });
    }
});

app.post("/api/users", requireAdmin, async (req, res) => {
    try {
        const { username, password, role } = req.body;

        if (
            typeof username !== "string" ||
            username.trim().length < 3 ||
            username.trim().length > 50
        ) {
            return res.status(400).json({
                message: "Username must be between 3 and 50 characters"
            });
        }

        if (typeof password !== "string" || password.length < 12) {
            return res.status(400).json({
                message: "Password must be at least 12 characters"
            });
        }

        if (Buffer.byteLength(password, "utf8") > 72) {
            return res.status(400).json({
                message: "Password must be no more than 72 bytes"
            });
        }

        if (!["Admin", "Staff"].includes(role)) {
            return res.status(400).json({
                message: "Invalid user role"
            });
        }

        const hash = await bcrypt.hash(password, 12);

        const result = await pool.query(
            `INSERT INTO users
             (username, password_hash, role)
             VALUES ($1, $2, $3)
             RETURNING user_id, username, role`,
            [username.trim(), hash, role]
        );

        res.status(201).json(result.rows[0]);

    } catch (error) {
        if (error.code === "23505") {
            return res.status(409).json({
                message: "Username already exists"
            });
        }

        res.status(500).json({
            message: "Unable to create user"
        });
    }
});

app.delete("/api/users/:id", requireAdmin, async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                message: "Invalid user ID"
            });
        }

        const result = await pool.query(
            `DELETE FROM users
             WHERE user_id = $1 AND role = 'Staff'
             RETURNING user_id`,
            [id]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({
                message: "Removable user not found"
            });
        }

        res.json({
            message: "User deleted successfully"
        });

    } catch (error) {
        res.status(500).json({
            message: "Unable to delete user"
        });
    }
});

app.use("/api", (req, res) => {
    res.status(404).json({ message: "API endpoint not found" });
});

app.use((error, req, res, next) => {
    console.error("Request failed:", error.code || error.name);
    if (res.headersSent) return next(error);
    res.status(500).json({ message: "Unable to complete request" });
});

if (require.main === module && process.env.VERCEL !== "1") {
    app.listen(PORT, () => {
        console.log(`Server running at http://localhost:${PORT}`);
    });
}

module.exports = app;