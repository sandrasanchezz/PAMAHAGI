# PAMAHAGI – API Documentation

## Overview

The PAMAHAGI REST API connects the frontend to a PostgreSQL database using Node.js and Express.js. It supports authentication, donations, distributions, inventory, stock alerts, activity logs, settings, user management, and Butuan City weather monitoring through Open-Meteo.

- **Base URL:** `http://localhost:3000/api`
- **Request format:** JSON (`Content-Type: application/json` for requests with a JSON body)
- **Response format:** JSON for normal API responses
- **Authentication:** Session cookie established after successful login

All examples use fictional sample data and assume a correctly configured local database. IDs and dates returned by the database may differ from the examples. PostgreSQL numeric fields may be returned as strings.

## Endpoint Summary

| Method | Endpoint | Description | Access | Success |
| --- | --- | --- | --- | --- |
| GET | `/test` | Check database connection | Public | 200 |
| POST | `/login` | Sign in | Public | 200 |
| GET | `/me` | Get current user | Signed-in | 200 |
| POST | `/logout` | End session | Public | 200 |
| GET | `/weather` | Retrieve Butuan City weather | Signed-in | 200 |
| GET | `/items` | List relief items | Signed-in | 200 |
| GET | `/donations` | List donations | Signed-in | 200 |
| POST | `/donations` | Add donation | Signed-in | 201 |
| PUT | `/donations/:id` | Update donation | Signed-in | 200 |
| DELETE | `/donations/:id` | Delete donation | Signed-in | 200 |
| GET | `/distributions` | List distributions | Signed-in | 200 |
| POST | `/distributions` | Add distribution | Signed-in | 201 |
| PUT | `/distributions/:id` | Update distribution | Signed-in | 200 |
| DELETE | `/distributions/:id` | Delete distribution | Signed-in | 200 |
| PATCH | `/distributions/:id/claim` | Mark pending relief as claimed | Signed-in | 200 |
| GET | `/inventory` | List calculated inventory | Signed-in | 200 |
| GET | `/unclaimed` | List pending distributions | Signed-in | 200 |
| GET | `/alerts` | List inventory and stock statuses | Signed-in | 200 |
| GET | `/logs` | List activity logs | Signed-in | 200 |
| GET | `/settings` | Get low-stock threshold | Signed-in | 200 |
| PUT | `/settings` | Update low-stock threshold | Admin | 200 |
| GET | `/users` | List accounts | Admin | 200 |
| POST | `/users` | Create an account | Admin | 201 |
| DELETE | `/users/:id` | Remove a Staff account | Admin | 200 |

`:id` is the positive integer ID of the relevant database record. Replace it with an existing record ID when making a request.

## 1. Authentication and Connection

### GET `/test`

Checks whether PostgreSQL is accessible. No request body is needed.

```json
{"message":"PostgreSQL connected successfully"}
```

### POST `/login`

Authenticates a user and establishes a session. Supply your own configured credentials instead of the placeholders below.

Request:

```json
{"username":"admin","password":"YOUR_CONFIGURED_PASSWORD"}
```

Response (200):

```json
{"id":1,"username":"admin","role":"Admin"}
```

### GET `/me`

Returns the signed-in user's ID, username, and role in the same format as the login response. No request body is needed.

### POST `/logout`

Ends the current session and clears the session cookie. No request body is needed.

```json
{"message":"Logged out"}
```

## 2. Relief Items

### GET `/items`

Returns an array of relief items sorted by item name. Items are created or reused when a donation is saved; there is no separate item creation endpoint.

```json
[
  {"item_id":1,"item_name":"Rice","category":"Food","unit":"kg"}
]
```

## 3. Donations

### GET `/donations`

Returns donation records with the associated item name, category, and unit, ordered by donation date descending.

### POST `/donations`

Creates a donation and adds its quantity to received stock.

Request:

```json
{
  "donation_date":"2026-11-26",
  "donor":"Sample Donor",
  "item_name":"Rice",
  "category":"Food",
  "quantity":100,
  "unit":"kg",
  "expiry_date":"2027-05-01",
  "notes":"Relief supplies"
}
```

Response (201), illustrative:

```json
{
  "donation_id":1,
  "item_id":1,
  "donation_date":"2026-11-26",
  "donor":"Sample Donor",
  "quantity":"100.000000",
  "expiry_date":"2027-05-01",
  "notes":"Relief supplies",
  "created_at":"2026-11-26T08:00:00.000Z"
}
```

| Field | Type | Required | Validation |
| --- | --- | --- | --- |
| `donation_date` | Date string | Yes | Valid YYYY-MM-DD |
| `donor` | String | Yes | 1–150 characters after trimming |
| `item_name` | String | Yes | 1–100 characters after trimming |
| `category` | String | Yes | Food, Water, Clothing, Hygiene, Medical, Shelter, or Other |
| `quantity` | Number | Yes | At least 0.000001 and less than 100,000,000 |
| `unit` | String | Yes | 1–30 characters after trimming |
| `expiry_date` | Date string or null | No | Valid YYYY-MM-DD when supplied |
| `notes` | String | No | Additional information |

### PUT `/donations/:id`

Updates an existing donation using the same complete request body as POST. Returns the updated donation record. An update that would leave negative stock is rejected.

### DELETE `/donations/:id`

Removes a donation, provided stock remains nonnegative. No body is needed.

```json
{"message":"Donation deleted successfully"}
```

## 4. Distributions

### GET `/distributions`

Returns distribution records together with their associated item name and unit, ordered by distribution date descending.

### POST `/distributions`

Records a relief allocation. Both Pending and Claimed records reduce available stock.

Request:

```json
{
  "item_id":1,
  "distribution_date":"2026-11-26",
  "location":"Sample Barangay",
  "recipient":"Sample Recipient",
  "quantity":20,
  "households":5,
  "status":"Pending",
  "notes":"Scheduled relief distribution"
}
```

Response (201), illustrative:

```json
{
  "distribution_id":1,
  "item_id":1,
  "distribution_date":"2026-11-26",
  "location":"Sample Barangay",
  "recipient":"Sample Recipient",
  "quantity":"20.000000",
  "households":5,
  "status":"Pending",
  "notes":"Scheduled relief distribution",
  "created_at":"2026-11-26T08:30:00.000Z"
}
```

| Field | Type | Required | Validation |
| --- | --- | --- | --- |
| `item_id` | Integer | Yes | Existing positive item ID |
| `distribution_date` | Date string | Yes | Valid YYYY-MM-DD |
| `location` | String | Yes | 1–150 characters after trimming |
| `recipient` | String | Yes | 1–150 characters after trimming |
| `quantity` | Number | Yes | At least 0.000001 and less than 100,000,000; sufficient stock required |
| `households` | Integer | No | Nonnegative integer, defaults to 1 |
| `status` | String | No | Pending or Claimed; defaults to Pending |
| `notes` | String | No | Additional information |

### PUT `/distributions/:id`

Updates a distribution using the same complete request body as POST. Returns the updated record. Stock availability is checked again.

### DELETE `/distributions/:id`

Removes the distribution and restores its quantity to available stock. No body is needed.

```json
{"message":"Distribution deleted successfully"}
```

### PATCH `/distributions/:id/claim`

Changes an existing Pending distribution to Claimed. No body is needed. Returns the complete updated distribution record with `"status":"Claimed"`. The stock quantity is not deducted again because it was already reserved when the distribution was created.

## 5. Inventory and Monitoring

### GET `/inventory`

Returns the calculated inventory for each item. No request body is needed.

```json
[
  {
    "item_id":1,"item_name":"Rice","category":"Food","unit":"kg",
    "total_received":"100.000000","total_distributed":"20.000000",
    "current_stock":"80.000000","earliest_expiry":"2027-05-01"
  }
]
```

### GET `/unclaimed`

Returns Pending distributions with `distribution_id`, `distribution_date`, `recipient`, `location`, `item_name`, `quantity`, `unit`, and `status`.

### GET `/alerts`

Returns inventory records with an additional `stock_status` field. Possible values are `Out of stock`, `Expiring / expired`, `Low stock`, and `In stock`. Expiry alerts use the earliest donation expiry date and a 30-day threshold.

### GET `/logs`

Returns inventory-related activity logs, newest first.

```json
[
  {"log_id":1,"username":"admin","action":"Donation added","details":"Rice","created_at":"2026-11-26T08:00:00.000Z"}
]
```

## 6. Settings

### GET `/settings`

Returns the current low-stock threshold as an array.

```json
[{"setting_id":1,"low_stock_level":"20"}]
```

### PUT `/settings`

Admin only. Changes the stock threshold to a finite, nonnegative number.

Request:

```json
{"low_stock_level":30}
```

Response (200):

```json
{"setting_id":1,"low_stock_level":"30"}
```

## 7. User Management

### GET `/users`

Admin only. Returns user IDs, usernames, and roles. Password hashes are not included.

```json
[{"user_id":1,"username":"admin","role":"Admin"}]
```

### POST `/users`

Admin only. Creates an Admin or Staff account.

Request (replace the password with a unique password):

```json
{"username":"sample_staff","password":"YOUR_UNIQUE_PASSWORD","role":"Staff"}
```

Response (201):

```json
{"user_id":2,"username":"sample_staff","role":"Staff"}
```

| Field | Validation |
| --- | --- |
| `username` | Trimmed username, 3–50 characters, unique |
| `password` | At least 12 characters, at most 72 UTF-8 bytes |
| `role` | Admin or Staff |

### DELETE `/users/:id`

Admin only. Removes an existing Staff account. Admin accounts cannot be removed through this endpoint. No body is needed.

```json
{"message":"User deleted successfully"}
```

## 8. Weather Integration

### GET `/weather`

Retrieves current weather and the daily maximum probability of precipitation for Butuan City from Open-Meteo.

- Full local URL: `http://localhost:3000/api/weather`
- Access: Signed-in Admin or Staff
- Request body: None
- Query parameters: None; the server uses a fixed location and the Asia/Manila timezone.

Example response (200; illustrative values):

```json
{
  "location": "Butuan City",
  "temperature": 29.5,
  "humidity": 78,
  "windSpeed": 10.2,
  "rainChance": 65,
  "updatedAt": "2026-11-26T12:00"
}
```

| Field | Description |
| --- | --- |
| `location` | City name |
| `temperature` | Air temperature in °C |
| `humidity` | Relative humidity in percent |
| `windSpeed` | Wind speed in km/h |
| `rainChance` | Daily maximum probability of precipitation in percent |
| `updatedAt` | Time of the current weather data in Asia/Manila |

The server applies an eight-second timeout to the external request and limits weather requests to 30 per minute. If the service is unavailable or times out, the API returns HTTP 503:

```json
{"message":"Weather information is temporarily unavailable."}
```

The dashboard displays an unavailable message and allows users to refresh later. Inventory functions do not depend on a successful weather response.

## HTTP Status Codes

| Code | Meaning | Typical use |
| --- | --- | --- |
| 200 | OK | Successful retrieval, update, deletion, login, or logout |
| 201 | Created | Donation, distribution, or user created |
| 400 | Bad Request | Invalid or missing required information |
| 401 | Unauthorized | Invalid credentials or sign-in required |
| 403 | Forbidden | Administrator permission required |
| 404 | Not Found | Requested record does not exist or is not removable |
| 409 | Conflict | Insufficient stock, duplicate record, or conflicting item category |
| 429 | Too Many Requests | Login or weather rate limit reached |
| 500 | Internal Server Error | Database or server operation failed |
| 503 | Service Unavailable | External weather service unavailable |

Most application errors return a JSON object with a `message` field, for example:

```json
{"message":"Insufficient stock"}
```

Some middleware-generated errors may use a different response format.

## Testing in Postman

1. Start the local PAMAHAGI server and PostgreSQL database.
2. Import `PAMAHAGI API.postman_collection.json`, or create a collection named `PAMAHAGI API`.
3. Set its `base_url` variable to `http://localhost:3000/api` (or your HTTPS deployment URL followed by `/api`). Set the `admin_password` and `staff_password` variables locally when needed. For update and delete requests, set the appropriate record ID variable using a test record you created.
4. Save the endpoints listed in the summary table as requests.
5. Sign in with POST `{{base_url}}/login` using your configured test account. Keep the session cookie in Postman for later requests to the same host.
6. Use fictional data in a test database and compare the actual status codes and response bodies with the documented expectations.
7. Record each test result and any defects. Do not include passwords or real recipient information in submitted screenshots.

For the weather request, select GET and enter `{{base_url}}/weather`. No request body is required. After signing in, send the request and check the returned weather fields and status code. Record any service-unavailable response separately; do not treat illustrative weather values as actual test results.

The examples in this document represent the source code's intended interface; they are not a record of completed tests.
