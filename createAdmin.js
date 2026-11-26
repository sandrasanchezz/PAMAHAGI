require("dotenv").config();

const bcrypt = require("bcryptjs");
const pool = require("./db");

async function createAdmin() {
    try {
        const password = process.env.ADMIN_PASSWORD;

        if (!password || password.length < 12 ||
            Buffer.byteLength(password, "utf8") > 72) {
            throw new Error(
                "Use at least 12 characters and at most 72 bytes."
            );
        }

        const hash = await bcrypt.hash(password, 12);

        await pool.query(
            `INSERT INTO users
             (username, password_hash, role)
             VALUES ($1, $2, $3)
             ON CONFLICT (username)
             DO UPDATE SET password_hash =
             EXCLUDED.password_hash,
             role = EXCLUDED.role`,
            ["admin", hash, "Admin"]
        );

        console.log("Admin account setup successful.");

    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;

    } finally {
        await pool.end();
    }
}

createAdmin();
