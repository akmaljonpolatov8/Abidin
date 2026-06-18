/**
 * Database schema definition and migration system
 * Version-based migrations for safe schema updates
 */
const { hashPassword, isHashed } = require("../utils/crypto");
const { getLogger } = require("../utils/logger");

const CURRENT_SCHEMA_VERSION = 2;

/**
 * Initialize the full schema
 */
function initializeSchema(db) {
  const logger = getLogger();

  // Create core tables
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_version (
      version INTEGER PRIMARY KEY,
      applied_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      barcode TEXT UNIQUE NOT NULL,
      price REAL NOT NULL,
      stock REAL DEFAULT 0,
      unit TEXT DEFAULT 'dona' CHECK(unit IN ('dona', 'kg')),
      cost_price REAL DEFAULT 0,
      discount_percent REAL DEFAULT 0,
      expiry_date TEXT,
      category_id INTEGER,
      is_archived INTEGER DEFAULT 0,
      last_restock_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(category_id) REFERENCES categories(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      color TEXT DEFAULT '#003366',
      icon TEXT DEFAULT 'Package',
      sort_order INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      total REAL NOT NULL,
      discount_total REAL DEFAULT 0,
      sale_type TEXT DEFAULT 'cash',
      customer_name TEXT,
      customer_phone TEXT,
      payment_type TEXT DEFAULT 'naqt',
      customer_id INTEGER,
      cashier_id INTEGER,
      sold_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sale_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sale_id INTEGER,
      product_id INTEGER,
      quantity REAL,
      price_at_sale REAL,
      discount_percent REAL DEFAULT 0,
      FOREIGN KEY(sale_id) REFERENCES sales(id) ON DELETE CASCADE,
      FOREIGN KEY(product_id) REFERENCES products(id)
    );

    CREATE TABLE IF NOT EXISTS restocks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      quantity REAL NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS credits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_name TEXT NOT NULL,
      customer_phone TEXT,
      total_amount REAL NOT NULL,
      paid_amount REAL DEFAULT 0,
      remaining REAL,
      sale_id INTEGER,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      status TEXT DEFAULT 'active',
      customer_code TEXT,
      FOREIGN KEY(sale_id) REFERENCES sales(id)
    );

    CREATE TABLE IF NOT EXISTS credit_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      credit_id INTEGER,
      type TEXT,
      amount REAL,
      balance_after REAL,
      note TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(credit_id) REFERENCES credits(id)
    );

    CREATE TABLE IF NOT EXISTS returns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sale_id INTEGER,
      product_id INTEGER,
      quantity REAL,
      price REAL,
      reason TEXT,
      returned_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(sale_id) REFERENCES sales(id),
      FOREIGN KEY(product_id) REFERENCES products(id)
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT DEFAULT 'kassir' CHECK(role IN ('admin', 'kassir')),
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT UNIQUE,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS shifts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cashier_id INTEGER,
      started_at TEXT DEFAULT CURRENT_TIMESTAMP,
      ended_at TEXT,
      total_sales REAL DEFAULT 0,
      naqt REAL DEFAULT 0,
      plastik REAL DEFAULT 0,
      click REAL DEFAULT 0,
      nasiya REAL DEFAULT 0,
      transaction_count INTEGER DEFAULT 0,
      profit REAL DEFAULT 0,
      status TEXT DEFAULT 'open'
    );

    CREATE TABLE IF NOT EXISTS promotions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      discount_percent REAL NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      is_active INTEGER DEFAULT 1,
      apply_to TEXT DEFAULT 'all',
      category_id INTEGER,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(category_id) REFERENCES categories(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS promotion_products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      promotion_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      FOREIGN KEY(promotion_id) REFERENCES promotions(id) ON DELETE CASCADE,
      FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS inventory_checks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      started_at TEXT DEFAULT CURRENT_TIMESTAMP,
      completed_at TEXT,
      status TEXT DEFAULT 'in_progress',
      notes TEXT,
      checked_by INTEGER,
      FOREIGN KEY(checked_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS inventory_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      check_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      expected_qty REAL NOT NULL,
      actual_qty REAL,
      difference REAL,
      note TEXT,
      FOREIGN KEY(check_id) REFERENCES inventory_checks(id) ON DELETE CASCADE,
      FOREIGN KEY(product_id) REFERENCES products(id)
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      action TEXT NOT NULL,
      entity_type TEXT,
      entity_id INTEGER,
      details TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Run migrations
  runMigrations(db);

  // Seed default data
  seedDefaults(db);

  logger.info("Database schema initialized", { version: CURRENT_SCHEMA_VERSION });
}

/**
 * Run pending migrations
 */
function runMigrations(db) {
  const logger = getLogger();

  // Get current version
  let currentVersion = 0;
  try {
    const row = db.prepare("SELECT MAX(version) as v FROM schema_version").get();
    currentVersion = row?.v || 0;
  } catch (e) {
    // Table might not exist yet
    currentVersion = 0;
  }

  // Migration: Add missing columns to existing tables
  const migrations = [
    {
      version: 1,
      description: "Add category_id and audit_log",
      up: (db) => {
        const cols = db.prepare("PRAGMA table_info(products)").all();
        if (!cols.some((c) => c.name === "category_id")) {
          db.prepare("ALTER TABLE products ADD COLUMN category_id INTEGER").run();
        }
        if (!cols.some((c) => c.name === "last_restock_at")) {
          db.prepare("ALTER TABLE products ADD COLUMN last_restock_at TEXT").run();
        }
        if (!cols.some((c) => c.name === "is_archived")) {
          db.prepare("ALTER TABLE products ADD COLUMN is_archived INTEGER DEFAULT 0").run();
        }
        if (!cols.some((c) => c.name === "unit")) {
          db.prepare("ALTER TABLE products ADD COLUMN unit TEXT DEFAULT 'dona'").run();
        }
        if (!cols.some((c) => c.name === "discount_percent")) {
          db.prepare("ALTER TABLE products ADD COLUMN discount_percent REAL DEFAULT 0").run();
        }
        if (!cols.some((c) => c.name === "cost_price")) {
          db.prepare("ALTER TABLE products ADD COLUMN cost_price REAL DEFAULT 0").run();
        }
        if (!cols.some((c) => c.name === "expiry_date")) {
          db.prepare("ALTER TABLE products ADD COLUMN expiry_date TEXT").run();
        }

        // Sales columns
        const salesCols = db.prepare("PRAGMA table_info(sales)").all();
        if (!salesCols.some((c) => c.name === "discount_total")) {
          db.prepare("ALTER TABLE sales ADD COLUMN discount_total REAL DEFAULT 0").run();
        }
        if (!salesCols.some((c) => c.name === "sale_type")) {
          db.prepare("ALTER TABLE sales ADD COLUMN sale_type TEXT DEFAULT 'cash'").run();
        }
        if (!salesCols.some((c) => c.name === "customer_name")) {
          db.prepare("ALTER TABLE sales ADD COLUMN customer_name TEXT").run();
        }
        if (!salesCols.some((c) => c.name === "customer_phone")) {
          db.prepare("ALTER TABLE sales ADD COLUMN customer_phone TEXT").run();
        }
        if (!salesCols.some((c) => c.name === "payment_type")) {
          db.prepare("ALTER TABLE sales ADD COLUMN payment_type TEXT DEFAULT 'naqt'").run();
        }
        if (!salesCols.some((c) => c.name === "customer_id")) {
          db.prepare("ALTER TABLE sales ADD COLUMN customer_id INTEGER").run();
        }
        if (!salesCols.some((c) => c.name === "cashier_id")) {
          db.prepare("ALTER TABLE sales ADD COLUMN cashier_id INTEGER").run();
        }

        // Credits columns
        const creditsCols = db.prepare("PRAGMA table_info(credits)").all();
        if (!creditsCols.some((c) => c.name === "customer_code")) {
          db.prepare("ALTER TABLE credits ADD COLUMN customer_code TEXT").run();
        }
      },
    },
    {
      version: 2,
      description: "Hash existing plain-text passwords",
      up: (db) => {
        const users = db.prepare("SELECT id, password FROM users").all();
        const updateStmt = db.prepare("UPDATE users SET password = ? WHERE id = ?");
        for (const user of users) {
          if (!isHashed(user.password)) {
            const hashed = hashPassword(user.password);
            updateStmt.run(hashed, user.id);
          }
        }
      },
    },
  ];

  for (const migration of migrations) {
    if (migration.version > currentVersion) {
      try {
        migration.up(db);
        db.prepare("INSERT OR REPLACE INTO schema_version (version, applied_at) VALUES (?, datetime('now'))").run(migration.version);
        logger.info(`Migration v${migration.version} applied: ${migration.description}`);
      } catch (error) {
        logger.error(`Migration v${migration.version} failed: ${error.message}`);
        // Don't throw - allow app to continue
      }
    }
  }
}

/**
 * Seed default data
 */
function seedDefaults(db) {
  // Create default admin user if no users exist
  const userCount = db.prepare("SELECT COUNT(*) as cnt FROM users").get();
  if (userCount.cnt === 0) {
    const hashedPassword = hashPassword("abidin2025");
    db.prepare("INSERT INTO users (username, password, role) VALUES (?, ?, ?)").run("admin", hashedPassword, "admin");
  }

  // Create default settings if none exist
  const settingsCount = db.prepare("SELECT COUNT(*) as cnt FROM settings").get();
  if (settingsCount.cnt === 0) {
    const defaults = [
      ["store_name", "Blokpost"],
      ["store_phone", ""],
      ["store_address", ""],
      ["receipt_footer", "Rahmat! Yana keling!"],
    ];
    const insert = db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)");
    for (const [key, value] of defaults) {
      insert.run(key, value);
    }
  }

  // Create default categories
  const categoryCount = db.prepare("SELECT COUNT(*) as cnt FROM categories").get();
  if (categoryCount.cnt === 0) {
    const categories = [
      ["Ichimliklar", "#2563eb", "Coffee", 1],
      ["Oziq-ovqat", "#059669", "Apple", 2],
      ["Maishiy texnika", "#7c3aed", "Zap", 3],
      ["Shaxsiy gigiyena", "#ec4899", "Heart", 4],
      ["Boshqa", "#6b7280", "Package", 5],
    ];
    const insertCat = db.prepare("INSERT INTO categories (name, color, icon, sort_order) VALUES (?, ?, ?, ?)");
    for (const [name, color, icon, order] of categories) {
      insertCat.run(name, color, icon, order);
    }
  }
}

module.exports = {
  initializeSchema,
  CURRENT_SCHEMA_VERSION,
};
