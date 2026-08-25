/* ================================================================
   app.js
   Express + MySQL server for 2FE × ABD Motors.
   The API accepts legacy schemas while returning normalized car fields.
   ================================================================ */
"use strict";

const express = require("express");
const mysql = require("mysql2/promise");
const multer = require("multer");
const bcrypt = require("bcrypt");
const session = require("express-session");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const FRONT_DIR = path.join(__dirname, "front");
const IMAGE_DIR = path.join(FRONT_DIR, "images");

/* A pool recovers from temporary disconnects better than one connection. */
const db = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "car_showroom_data",
  waitForConnections: true,
  connectionLimit: 10,
  charset: "utf8mb4"
});

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: process.env.SESSION_SECRET || require("crypto").randomBytes(32).toString("hex"),
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 24 }
}));
app.use(express.static(FRONT_DIR));

/* Uploaded filenames are sanitized and made unique. */
const storage = multer.diskStorage({
  destination: (_request, _file, callback) => callback(null, IMAGE_DIR),
  filename: (_request, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const base = path.basename(file.originalname, extension).replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 60) || "car";
    callback(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}-${base}${extension}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024, files: 5 },
  fileFilter: (_request, file, callback) => callback(null, /^image\/(jpeg|png|webp|gif)$/.test(file.mimetype))
});

/* Explicit page aliases preserve old bookmarks and naming variations. */
const sendPage = (filename) => (_request, response) => response.sendFile(path.join(FRONT_DIR, "pages", filename));
app.get("/", sendPage("car_showroom.html"));
app.get(["/car_showroom.html", "/car-showroom.html"], sendPage("car_showroom.html"));
app.get(["/car-details.html", "/car_details.html"], sendPage("car-details.html"));
app.get(["/Admin_panel.html", "/admin_panel.html"], sendPage("Admin_panel.html"));
app.get("/login", async (request, response, next) => {
  if (request.session.user) return response.redirect("/car_showroom.html");
  response.sendFile(path.join(FRONT_DIR, "pages", "login.html"));
});
app.get("/register", async (request, response, next) => {
  if (request.session.user) return response.redirect("/car_showroom.html");
  response.sendFile(path.join(FRONT_DIR, "pages", "regist.html"));
});
app.get("/forgot-password", sendPage("forgot-password.html"));

/** Return the first submitted value among aliases. */
function bodyValue(body, ...names) {
  for (const name of names) if (body[name] !== undefined) return body[name];
  return undefined;
}

/** Normalize database rows so every frontend receives the same field names. */
function normalizeCar(row) {
  return {
    ID: row.ID ?? row.id,
    Name: row.Name ?? row.name ?? "",
    Model: row.Model ?? row.model ?? "",
    Category: row.Category ?? row.category ?? "",
    Year: row.Year ?? row.year ?? null,
    EngineCC: row["Engine CC"] ?? row.EngineCC ?? row.engineCC ?? row.engine_cc ?? null,
    Gearbox: row.Gearbox ?? row.gearbox ?? "",
    Color: row.Color ?? row.color ?? "",
    Passengers: row.Passengers ?? row.passengers ?? null,
    Fuel: row.Fuel ?? row.fuel ?? "",
    Price: row.Price ?? row.price ?? 0,
    Description: row.Description ?? row.description ?? "",
    img: row.img ?? row.ImagePath ?? row.image ?? null
  };
}

/** Discover actual column spelling, allowing the project to use its old table. */
async function getCarColumnMap(connection, table) {
  const [columns] = await connection.query(`SHOW COLUMNS FROM \`${table}\``);
  const key = (value) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
  const available = new Map(columns.map((column) => [key(column.Field), column.Field]));
  const find = (...aliases) => aliases.map((alias) => available.get(key(alias))).find(Boolean);
  return {
    id: find("ID", "id"), name: find("Name", "name"), model: find("Model", "model"), category: find("Category", "category"),
    year: find("Year", "year"), engineCC: find("Engine CC", "EngineCC", "engineCC", "engine_cc"), gearbox: find("Gearbox", "gearbox"),
    color: find("Color", "color"), passengers: find("Passengers", "passengers"), fuel: find("Fuel", "fuel"),
    price: find("Price", "price"), description: find("Description", "description"), image: find("img", "ImagePath", "image")
  };
}

/** Find the legacy `car` or modern `cars` inventory table safely. */
async function getCarTable(connection = db) {
  const [modernRows] = await connection.query("SHOW TABLES LIKE 'cars'");
  if (modernRows.length) return "cars";
  const [legacyRows] = await connection.query("SHOW TABLES LIKE 'car'");
  if (legacyRows.length) return "car";
  throw Object.assign(new Error("Cars table was not found."), { status: 503 });
}

/** Convert request data into canonical values and perform basic validation. */
function carPayload(request) {
  const payload = {
    name: bodyValue(request.body, "Name", "name"), model: bodyValue(request.body, "Model", "model"),
    category: bodyValue(request.body, "Category", "category"), year: bodyValue(request.body, "Year", "year"),
    engineCC: bodyValue(request.body, "EngineCC", "engineCC"), gearbox: bodyValue(request.body, "Gearbox", "gearbox"),
    color: bodyValue(request.body, "Color", "color"), passengers: bodyValue(request.body, "Passengers", "passengers"),
    fuel: bodyValue(request.body, "Fuel", "fuel"), price: bodyValue(request.body, "Price", "price"),
    description: bodyValue(request.body, "Description", "description")
  };
  if (!payload.name || !payload.model || !payload.category || payload.price === undefined || payload.price === "") throw Object.assign(new Error("Name, model, category, and price are required."), { status: 400 });
  if (!new Set(["Economy", "Sport", "Luxury", "SUV"]).has(payload.category)) throw Object.assign(new Error("Invalid category."), { status: 400 });
  if (Number.isNaN(Number(payload.price)) || Number(payload.price) < 0) throw Object.assign(new Error("Invalid price."), { status: 400 });
  return payload;
}

/** Delete uploaded files if a database operation fails. */
function removeUploadedFiles(files = []) {
  files.forEach((file) => fs.unlink(file.path, () => {}));
}

/** Attach uploaded images to cars_imgs when that legacy table exists. */
async function saveGalleryImages(connection, carID, files) {
  if (!files.length) return;
  try {
    const rows = files.map((file) => [carID, `/images/${file.filename}`]);
    await connection.query("INSERT INTO `cars_imgs` (`CarID`, `ImagePath`) VALUES ?", [rows]);
  } catch (error) {
    /* Some installations only have the primary img column; that is supported. */
    if (error.code !== "ER_NO_SUCH_TABLE") throw error;
  }
}

/** Add optional detail columns when upgrading an older project database. */
async function ensureSchema() {
  const table = await getCarTable();
  const [columns] = await db.query(`SHOW COLUMNS FROM \`${table}\``);
  const existing = new Set(columns.map((column) => column.Field.toLowerCase().replace(/\s/g, "")));
  const additions = [
    ["year", "`Year` SMALLINT NULL"],
    ["passengers", "`Passengers` SMALLINT NULL"],
    ["fuel", "`Fuel` VARCHAR(50) NULL"],
    ["description", "`Description` TEXT NULL"]
  ];
  for (const [key, definition] of additions) {
    if (!existing.has(key)) await db.query(`ALTER TABLE \`${table}\` ADD COLUMN ${definition}`);
  }
}

/** Require a logged-in admin for protected routes. */
function requireAdmin(request, response, next) {
  if (!request.session.user) return response.status(401).json({ error: "Not authenticated." });
  if (request.session.user.role?.toLowerCase() !== "admin") return response.status(403).json({ error: "Admin access required." });
  next();
}

/** Simple in-memory rate limiter — tracks failed login attempts per IP. */
const loginAttempts = new Map();
function rateLimitLogin(request, response, next) {
  const ip = request.ip;
  const now = Date.now();
  const record = loginAttempts.get(ip) || { count: 0, resetAt: now + 15 * 60 * 1000 };
  if (now > record.resetAt) { record.count = 0; record.resetAt = now + 15 * 60 * 1000; }
  if (record.count >= 10) return response.status(429).json({ error: "Too many login attempts. Try again in 15 minutes." });
  loginAttempts.set(ip, record);
  const originalEnd = response.end.bind(response);
  response.end = function (body, ...args) {
    if (response.statusCode === 401) record.count++;
    else record.count = 0;
    loginAttempts.set(ip, record);
    return originalEnd(body, ...args);
  };
  next();
}

/* Read endpoints. */
app.get("/api/cars", async (_request, response, next) => {
  try {
    const table = await getCarTable();
    const columns = await getCarColumnMap(db, table);
    const [rows] = await db.query(`SELECT * FROM \`${table}\` ORDER BY \`${columns.id}\` DESC`);
    response.json(rows.map(normalizeCar));
  } catch (error) { next(error); }
});

app.get("/api/cars/category/:category", async (request, response, next) => {
  try {
    const table = await getCarTable();
    const columns = await getCarColumnMap(db, table);
    const [rows] = await db.query(`SELECT * FROM \`${table}\` WHERE \`${columns.category}\` = ? ORDER BY \`${columns.id}\` DESC`, [request.params.category]);
    response.json(rows.map(normalizeCar));
  } catch (error) { next(error); }
});

app.get("/api/cars/:id", async (request, response, next) => {
  try {
    const table = await getCarTable();
    const columns = await getCarColumnMap(db, table);
    const [rows] = await db.query(`SELECT * FROM \`${table}\` WHERE \`${columns.id}\` = ? LIMIT 1`, [request.params.id]);
    if (!rows.length) return response.status(404).json({ error: "Car not found." });
    let images = [];
    try { [images] = await db.query("SELECT `ID`, `CarID`, `ImagePath` FROM `cars_imgs` WHERE `CarID` = ? ORDER BY `ID`", [request.params.id]); }
    catch (error) { if (error.code !== "ER_NO_SUCH_TABLE") throw error; }
    response.json({ car: normalizeCar(rows[0]), images });
  } catch (error) { next(error); }
});

app.get("/api/cars/:id/images", async (request, response, next) => {
  try { const [images] = await db.query("SELECT `ID`, `CarID`, `ImagePath` FROM `cars_imgs` WHERE `CarID` = ? ORDER BY `ID`", [request.params.id]); response.json(images); }
  catch (error) { if (error.code === "ER_NO_SUCH_TABLE") return response.json([]); next(error); }
});

/* Create a car and all uploaded gallery rows in one transaction. */
app.post("/api/cars", requireAdmin, upload.array("images", 5), async (request, response, next) => {
  const connection = await db.getConnection().catch(next);
  if (!connection) return;
  try {
    const payload = carPayload(request); const table = await getCarTable(connection); const columns = await getCarColumnMap(connection, table);
    const entries = Object.entries(payload).filter(([key, value]) => columns[key] && value !== undefined);
    if (request.files.length && columns.image) entries.push(["image", `/images/${request.files[0].filename}`]);
    const sqlColumns = entries.map(([key]) => `\`${columns[key]}\``).join(", ");
    const placeholders = entries.map(() => "?").join(", ");
    await connection.beginTransaction();
    const [result] = await connection.query(`INSERT INTO \`${table}\` (${sqlColumns}) VALUES (${placeholders})`, entries.map(([, value]) => value));
    await saveGalleryImages(connection, result.insertId, request.files);
    await connection.commit();
    response.status(201).json({ message: "Car created.", id: result.insertId });
  } catch (error) { await connection.rollback().catch(() => {}); removeUploadedFiles(request.files); next(error); }
  finally { connection.release(); }
});

/* Update provided columns and optionally replace the primary/gallery images. */
app.put("/api/cars/:id", requireAdmin, upload.array("images", 5), async (request, response, next) => {
  const connection = await db.getConnection().catch(next);
  if (!connection) return;
  try {
    const payload = carPayload(request); const table = await getCarTable(connection); const columns = await getCarColumnMap(connection, table);
    const entries = Object.entries(payload).filter(([key, value]) => columns[key] && value !== undefined);
    if (request.files.length && columns.image) entries.push(["image", `/images/${request.files[0].filename}`]);
    const assignments = entries.map(([key]) => `\`${columns[key]}\` = ?`).join(", ");
    await connection.beginTransaction();
    const [result] = await connection.query(`UPDATE \`${table}\` SET ${assignments} WHERE \`${columns.id}\` = ?`, [...entries.map(([, value]) => value), request.params.id]);
    if (!result.affectedRows) throw Object.assign(new Error("Car not found."), { status: 404 });
    if (request.files.length) await saveGalleryImages(connection, request.params.id, request.files);
    await connection.commit();
    response.json({ message: "Car updated." });
  } catch (error) { await connection.rollback().catch(() => {}); removeUploadedFiles(request.files); next(error); }
  finally { connection.release(); }
});

/* Delete child image records first for schemas without cascading foreign keys. */
app.delete("/api/cars/:id", requireAdmin, async (request, response, next) => {
  const connection = await db.getConnection();
  try {
    const table = await getCarTable(connection);
    const columns = await getCarColumnMap(connection, table);
    await connection.beginTransaction();
    try { await connection.query("DELETE FROM `cars_imgs` WHERE `CarID` = ?", [request.params.id]); }
    catch (error) { if (error.code !== "ER_NO_SUCH_TABLE") throw error; }
    const [result] = await connection.query(`DELETE FROM \`${table}\` WHERE \`${columns.id}\` = ?`, [request.params.id]);
    if (!result.affectedRows) throw Object.assign(new Error("Car not found."), { status: 404 });
    await connection.commit(); response.json({ message: "Car deleted." });
  } catch (error) { await connection.rollback().catch(() => {}); next(error); }
  finally { connection.release(); }
});

/* Legacy form routes delegate clients toward the JSON API contract. */
app.post("/add-car", requireAdmin, upload.array("images", 5), (_request, response) => response.status(410).json({ error: "Use POST /api/cars." }));

/* Keep existing simple account routes for compatibility. */
app.post("/add-new-acount", async (request, response, next) => {
  try {
    const { user_name, password, reqemail: email } = request.body;
    if (!user_name || !password || !email) return response.status(400).send("Please enter all information.");
    const [existing] = await db.query("SELECT `ID` FROM `users` WHERE `user_name` = ? LIMIT 1", [user_name]);
    if (existing.length) return response.status(409).send("Username already exists.");
    const hashed = await bcrypt.hash(password, 10);
    const [result] = await db.query("INSERT INTO `users` (`user_name`, `password`, `email`) VALUES (?, ?, ?)", [user_name, hashed, email]);
    request.session.user = { id: result.insertId, user_name, email, role: "user" };
    response.redirect("/car_showroom.html");
  } catch (error) { next(error); }
});

app.post("/check", rateLimitLogin, async (request, response, next) => {
  try {
    const [users] = await db.query("SELECT * FROM `users` WHERE `user_name` = ? LIMIT 1", [request.body.user_name]);
    if (!users.length || !(await bcrypt.compare(request.body.password, users[0].password)))
      return response.status(401).send("Wrong username or password.");
    const user = users[0];
    request.session.user = { id: user.ID, user_name: user.user_name, email: user.email, role: user.role };
    response.redirect(user.role?.toLowerCase() === "admin" ? "/Admin_panel.html" : "/car_showroom.html");
  } catch (error) { next(error); }
});

app.get("/api/me", (request, response) => {
  if (!request.session.user) return response.status(401).json({ error: "Not authenticated." });
  response.json({ user: request.session.user });
});

app.post("/logout", (request, response) => {
  request.session.destroy(() => response.redirect("/login"));
});

/* Serve custom 404 for any unmatched GET request. */
app.use((request, response, next) => {
  if (request.method !== "GET") return next();
  response.status(404).sendFile(path.join(FRONT_DIR, "pages", "404.html"));
});

/* Multer and database errors are always returned as JSON for fetch clients. */
app.use((error, request, response, _next) => {
  console.error(error);
  const status = error.status || (error instanceof multer.MulterError ? 400 : 500);
  response.status(status).json({ error: status === 500 ? "Server or database error." : error.message });
});

if (require.main === module) {
  app.listen(PORT, async () => {
    console.log(`Server running on http://localhost:${PORT}`);
    try {
      await db.query("SELECT 1");
      await ensureSchema();
      console.log("Connected to MySQL successfully; schema is ready.");
    } catch (error) { console.error("MySQL connection or schema error:", error.message); }
  });
}

module.exports = app;
