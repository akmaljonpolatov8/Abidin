/**
 * ABIDiN POS Database Module - Modular Architecture
 * Main entry point that assembles all database operations
 */
const Database = require("better-sqlite3");
const { initializeSchema } = require("./schema");
const { createProductsModule } = require("./products");
const { createSalesModule } = require("./sales");
const { createCreditsModule } = require("./credits");
const { createAuthModule } = require("./auth");
const { createCustomersModule } = require("./customers");
const { createReportsModule } = require("./reports");
const { createShiftsModule } = require("./shifts");
const { createSettingsModule } = require("./settings");
const { createInventoryModule } = require("./inventory");
const { createCategoriesModule } = require("./categories");
const { createPromotionsModule } = require("./promotions");
const { getLogger } = require("../utils/logger");

function createPosDatabase(dbPath) {
  const logger = getLogger();
  const db = new Database(dbPath);

  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");

  initializeSchema(db);

  // Assemble all modules
  const products = createProductsModule(db);
  const sales = createSalesModule(db);
  const credits = createCreditsModule(db);
  const auth = createAuthModule(db);
  const customers = createCustomersModule(db);
  const reports = createReportsModule(db);
  const shifts = createShiftsModule(db);
  const settings = createSettingsModule(db);
  const inventory = createInventoryModule(db);
  const categories = createCategoriesModule(db);
  const promotions = createPromotionsModule(db);

  logger.info("Database modules initialized", { path: dbPath });

  return {
    ...products,
    ...sales,
    ...credits,
    ...auth,
    ...customers,
    ...reports,
    ...shifts,
    ...settings,
    ...inventory,
    ...categories,
    ...promotions,
    db, // Expose raw db for advanced queries
  };
}

module.exports = { createPosDatabase };
