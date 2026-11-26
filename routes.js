const express = require("express");
const pool = require("./db");

const router = express.Router();

const categories = [
    "Food", "Water", "Clothing", "Hygiene",
    "Medical", "Shelter", "Other"
];

// Error helper
function fail(status, message) {
    throw Object.assign(new Error(message), { status });
}

// Require login
router.use(async (req, res, next) => {
    try {
        if (!req.session.user) {
            return res.status(401).json({
                message: "Please log in first"
            });
        }

        const result = await pool.query(
            `SELECT user_id, username, role
             FROM users WHERE user_id = $1`,
            [req.session.user.id]
        );

        if (!result.rowCount) {
            return res.status(401).json({
                message: "Account no longer exists"
            });
        }

        req.session.user = {
            id: result.rows[0].user_id,
            username: result.rows[0].username,
            role: result.rows[0].role
        };

        next();
    } catch (error) {
        next(error);
    }
});

// Require administrator
function requireAdmin(req, res, next) {
    if (req.session.user.role !== "Admin") {
        return res.status(403).json({
            message: "Access denied"
        });
    }

    next();
}

// Validation helpers
function text(value, max) {
    if (
        typeof value !== "string" ||
        !value.trim() ||
        value.trim().length > max
    ) {
        fail(400, "Invalid text field");
    }

    return value.trim();
}

function positiveId(value) {
    const id = Number(value);

    if (!Number.isInteger(id) || id <= 0 ||
        id > 2147483647) {
        fail(400, "Invalid ID");
    }

    return id;
}

function quantity(value) {
    const qty = Number(value);

    if (
        !Number.isFinite(qty) ||
        qty < 0.000001 ||
        qty >= 100000000
    ) {
        fail(400, "Invalid quantity");
    }

    return qty;
}

function date(value) {
    if (
        typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
        fail(400, "Invalid date");
    }

    const parsed = new Date(value);

    if (
        Number.isNaN(parsed.getTime()) ||
        parsed.toISOString().slice(0, 10) !== value
    ) {
        fail(400, "Invalid date");
    }

    return value;
}

// Record activity
async function log(client, req, action, details) {
    await client.query(
        `INSERT INTO activity_logs
         (username, action, details)
         VALUES ($1, $2, $3)`,
        [req.session.user.username, action, details]
    );
}

// Transaction helper
function transaction(handler, status = 200) {
    return async (req, res, next) => {
        let client;

        try {
            client = await pool.connect();

            await client.query("BEGIN");

            // Prevent simultaneous inventory changes
            await client.query(
                "SELECT pg_advisory_xact_lock(1001)"
            );

            const result = await handler(req, client);

            const negative = await client.query(
                `SELECT item_id FROM inventory
                 WHERE current_stock < 0 LIMIT 1`
            );

            if (negative.rowCount) {
                fail(409, "Insufficient stock");
            }

            await client.query("COMMIT");

            res.status(status).json(result);

        } catch (error) {
            if (client) {
                await client.query("ROLLBACK").catch(() => {});
            }

            next(error);

        } finally {
            if (client) client.release();
        }
    };
}

// Find or create relief item
async function findItem(client, body) {
    const name = text(body.item_name, 100);
    const unit = text(body.unit, 30);
    const category = body.category;

    if (!categories.includes(category)) {
        fail(400, "Invalid category");
    }

    const existing = await client.query(
        `SELECT * FROM items
         WHERE LOWER(item_name) = LOWER($1)
         AND LOWER(unit) = LOWER($2)`,
        [name, unit]
    );

    if (existing.rowCount) {
        if (existing.rows[0].category !== category) {
            fail(409, "Item already has a different category");
        }

        return existing.rows[0].item_id;
    }

    const result = await client.query(
        `INSERT INTO items
         (item_name, category, unit)
         VALUES ($1, $2, $3)
         RETURNING item_id`,
        [name, category, unit]
    );

    return result.rows[0].item_id;
}

// GET ITEMS
router.get("/items", async (req, res) => {
    const result = await pool.query(
        "SELECT * FROM items ORDER BY item_name"
    );

    res.json(result.rows);
});

// ADD DONATION
router.post("/donations", transaction(async (req, client) => {
    const body = req.body;
    const itemId = await findItem(client, body);

    const result = await client.query(
        `INSERT INTO donations
         (item_id, donation_date, donor,
          quantity, expiry_date, notes)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [
            itemId,
            date(body.donation_date),
            text(body.donor, 150),
            quantity(body.quantity),
            body.expiry_date ? date(body.expiry_date) : null,
            String(body.notes || "")
        ]
    );

    await log(client, req, "Donation added",
        body.item_name);

    return result.rows[0];
}, 201));

// UPDATE DONATION
router.put("/donations/:id", transaction(async (req, client) => {
    const id = positiveId(req.params.id);
    const body = req.body;
    const itemId = await findItem(client, body);

    const result = await client.query(
        `UPDATE donations
         SET item_id = $1,
             donation_date = $2,
             donor = $3,
             quantity = $4,
             expiry_date = $5,
             notes = $6
         WHERE donation_id = $7
         RETURNING *`,
        [
            itemId,
            date(body.donation_date),
            text(body.donor, 150),
            quantity(body.quantity),
            body.expiry_date ? date(body.expiry_date) : null,
            String(body.notes || ""),
            id
        ]
    );

    if (!result.rowCount) {
        fail(404, "Donation not found");
    }

    await log(client, req, "Donation updated",
        String(id));

    return result.rows[0];
}));

// DELETE DONATION
router.delete("/donations/:id", transaction(async (req, client) => {
    const id = positiveId(req.params.id);

    const result = await client.query(
        `DELETE FROM donations
         WHERE donation_id = $1
         RETURNING donation_id`,
        [id]
    );

    if (!result.rowCount) {
        fail(404, "Donation not found");
    }

    await log(client, req, "Donation deleted",
        String(id));

    return {
        message: "Donation deleted successfully"
    };
}));

// Validate distribution information
function distributionValues(body) {
    const households = Number(body.households ?? 1);
    const status = body.status || "Pending";

    if (
        !Number.isInteger(households) ||
        households < 0 ||
        households > 2147483647
    ) {
        fail(400, "Invalid number of households");
    }

    if (!["Pending", "Claimed"].includes(status)) {
        fail(400, "Invalid status");
    }

    return [
        positiveId(body.item_id),
        date(body.distribution_date),
        text(body.location, 150),
        text(body.recipient, 150),
        quantity(body.quantity),
        households,
        status,
        String(body.notes || "")
    ];
}

// ADD DISTRIBUTION
router.post("/distributions", transaction(async (req, client) => {
    const result = await client.query(
        `INSERT INTO distributions
         (item_id, distribution_date, location,
          recipient, quantity, households,
          status, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        distributionValues(req.body)
    );

    await log(client, req, "Distribution added",
        req.body.recipient);

    return result.rows[0];
}, 201));

// UPDATE DISTRIBUTION
router.put("/distributions/:id", transaction(async (req, client) => {
    const id = positiveId(req.params.id);

    const result = await client.query(
        `UPDATE distributions
         SET item_id = $1,
             distribution_date = $2,
             location = $3,
             recipient = $4,
             quantity = $5,
             households = $6,
             status = $7,
             notes = $8
         WHERE distribution_id = $9
         RETURNING *`,
        [...distributionValues(req.body), id]
    );

    if (!result.rowCount) {
        fail(404, "Distribution not found");
    }

    await log(client, req, "Distribution updated",
        String(id));

    return result.rows[0];
}));

// DELETE DISTRIBUTION
router.delete("/distributions/:id", transaction(async (req, client) => {
    const id = positiveId(req.params.id);

    const result = await client.query(
        `DELETE FROM distributions
         WHERE distribution_id = $1
         RETURNING distribution_id`,
        [id]
    );

    if (!result.rowCount) {
        fail(404, "Distribution not found");
    }

    await log(client, req, "Distribution deleted",
        String(id));

    return {
        message: "Distribution deleted successfully"
    };
}));

// MARK RELIEF AS CLAIMED
router.patch("/distributions/:id/claim", transaction(async (req, client) => {
    const id = positiveId(req.params.id);

    const result = await client.query(
        `UPDATE distributions
         SET status = 'Claimed'
         WHERE distribution_id = $1
         AND status = 'Pending'
         RETURNING *`,
        [id]
    );

    if (!result.rowCount) {
        fail(404, "Pending distribution not found");
    }

    await log(client, req, "Relief claimed",
        String(id));

    return result.rows[0];
}));

// UPDATE LOW STOCK LEVEL
router.put("/settings", requireAdmin,
    transaction(async (req, client) => {

        const level = Number(req.body.low_stock_level);

        if (!Number.isFinite(level) || level < 0) {
            fail(400, "Invalid stock level");
        }

        const result = await client.query(
            `UPDATE settings
             SET low_stock_level = $1
             WHERE setting_id = 1
             RETURNING *`,
            [level]
        );

        if (!result.rowCount) {
            fail(404, "Settings not found");
        }

        await log(client, req, "Stock level updated",
            String(level));

        return result.rows[0];
    })
);

// Error handling
router.use((error, req, res, next) => {
    if (error.status) {
        return res.status(error.status).json({
            message: error.message
        });
    }

    if (["23503", "23514", "22P02", "22003", "22008"]
        .includes(error.code)) {
        return res.status(400).json({
            message: "Invalid record information"
        });
    }

    if (error.code === "23505") {
        return res.status(409).json({
            message: "Duplicate record"
        });
    }

    console.error(error.message);

    res.status(500).json({
        message: "Database operation failed"
    });
});

module.exports = router;