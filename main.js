const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");
const { createPosDatabase } = require("./src/db/index");
const { BackupManager } = require("./src/utils/backup");
const { createLogger } = require("./src/utils/logger");
const { printReceipt, generateReceiptText } = require("./src/utils/printer");

let mainWindow = null;
let database = null;
let backupManager = null;

const isDev = !app.isPackaged;
const devUrl = process.env.VITE_DEV_SERVER_URL || "http://localhost:5173";

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1440, height: 920, minWidth: 1180, minHeight: 760,
    icon: path.join(__dirname, "build", "icon.ico"),
    backgroundColor: "#F5DEB3", title: "Abidin", show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true, nodeIntegration: false, sandbox: false,
    },
  });

  mainWindow.once("ready-to-show", () => mainWindow.show());

  if (isDev) {
    mainWindow.loadURL(devUrl);
    mainWindow.webContents.openDevTools({ mode: "detach" });
  } else {
    mainWindow.loadFile(path.join(__dirname, "renderer-dist", "index.html"));
  }

  mainWindow.on("closed", () => { mainWindow = null; });
}

function registerIpcHandlers() {
  // App meta
  ipcMain.handle("app:get-meta", () => ({
    name: app.getName(), version: app.getVersion(), platform: process.platform,
  }));
  ipcMain.handle("app:get-store-settings", () => database.getStoreSettings());
  ipcMain.handle("app:set-store-settings", (_e, settings) => database.setStoreSettings(settings));
  ipcMain.handle("app:save-logo", async (_e, logoData) => {
    try {
      const userDataPath = app.getPath("userData");
      const logoPath = path.join(userDataPath, "store-logo.png");
      const buffer = Buffer.from(logoData.replace(/^data:image\/\w+;base64,/, ""), "base64");
      fs.writeFileSync(logoPath, buffer);
      database.setSetting("store_logo", logoPath);
      return { success: true, path: logoPath };
    } catch (error) { return { success: false, error: error.message }; }
  });

  // Products
  ipcMain.handle("products:list", () => database.listProducts());
  ipcMain.handle("products:search", (_e, term) => database.searchProducts(term));
  ipcMain.handle("products:create", (_e, payload) => database.createProduct(payload));
  ipcMain.handle("products:update", (_e, id, payload) => database.updateProduct(id, payload));
  ipcMain.handle("products:delete", (_e, id) => database.deleteProduct(id));
  ipcMain.handle("products:get-by-barcode", (_e, barcode) => database.getProductByBarcode(barcode));
  ipcMain.handle("products:restock", (_e, id, qty) => database.addStock(id, qty));
  ipcMain.handle("products:by-category", (_e, categoryId) => database.getProductsByCategory(categoryId));

  // Sales
  ipcMain.handle("sales:create", (_e, cartItems, cashierId) => database.createSale(cartItems, cashierId));
  ipcMain.handle("sales:today-summary", () => database.getTodaySummary());
  ipcMain.handle("sales:week-summary", () => database.getWeekSummary());
  ipcMain.handle("sales:month-summary", () => database.getMonthSummary());
  ipcMain.handle("sales:today-list", () => database.getTodaySales());
  ipcMain.handle("sales:week-list", () => database.getWeekSales());
  ipcMain.handle("sales:month-list", () => database.getMonthSales());
  ipcMain.handle("sales:top-products", (_e, limit) => database.getTopProductsToday(limit));
  ipcMain.handle("sales:top-products-week", (_e, limit) => database.getTopProductsWeek(limit));
  ipcMain.handle("sales:top-products-month", (_e, limit) => database.getTopProductsMonth(limit));
  ipcMain.handle("sales:receipt", (_e, saleId) => database.getReceiptBySaleId(saleId));
  ipcMain.handle("sales:for-return", (_e, saleId) => database.getSaleForReturn(saleId));

  // Stock
  ipcMain.handle("stock:list", () => database.getStockList());
  ipcMain.handle("stock:history", () => database.getRestockHistory());
  ipcMain.handle("stock:low-stock", () => database.getLowStockProducts());
  ipcMain.handle("stock:expired", () => database.getExpiredProducts());
  ipcMain.handle("stock:expiring-soon", () => database.getExpiringSoonProducts());
  ipcMain.handle("stock:expiring-month", () => database.getExpiringMonthProducts());

  // Credits
  ipcMain.handle("credits:list", () => database.getCreditList());
  ipcMain.handle("credits:get", (_e, id) => database.getCreditById(id));
  ipcMain.handle("credits:payment", (_e, id, amount) => database.addCreditPayment(id, amount));
  ipcMain.handle("credits:add-debt", (_e, id, amount, note) => database.addCreditDebt(id, amount, note));
  ipcMain.handle("credits:transactions", (_e, creditId) => database.getCreditTransactions(creditId));
  ipcMain.handle("credits:create-or-get", (_e, name, phone, saleId) => database.getOrCreateCredit(name, phone, saleId));
  ipcMain.handle("credits:create-new", (_e, name, phone, amount, note) => database.createNewCredit(name, phone, amount, note));

  // Returns
  ipcMain.handle("returns:create", (_e, saleId, productId, qty, price, reason) => database.createReturn(saleId, productId, qty, price, reason));

  // Auth
  ipcMain.handle("auth:login", (_e, username, password) => database.login(username, password));
  ipcMain.handle("auth:verify-admin-password", (_e, password) => database.verifyAdminPassword(password));
  ipcMain.handle("auth:create-user", (_e, username, password, role) => database.createUser(username, password, role));
  ipcMain.handle("auth:list-users", () => database.listUsers());
  ipcMain.handle("auth:delete-user", (_e, id) => database.deleteUser(id));
  ipcMain.handle("auth:change-password", (_e, username, currentPw, newPw) => database.changePassword(username, currentPw, newPw));

  // Reports
  ipcMain.handle("reports:export", () => database.getAllSalesForExport());
  ipcMain.handle("reports:get-export-data", () => database.getAllSalesForExport());
  ipcMain.handle("reports:returns-count", (_e, period) => database.getReturnsCount(period));
  ipcMain.handle("reports:today-returns", () => database.getTodayReturnsCount());
  ipcMain.handle("reports:credits-summary", () => database.getCreditsSummary());
  ipcMain.handle("reports:hourly-sales", () => database.getHourlySales());
  ipcMain.handle("reports:daily-sales", (_e, days) => database.getDailySales(days));
  ipcMain.handle("reports:top-products-revenue", (_e, limit, period) => database.getTopProductsByRevenue(limit, period));
  ipcMain.handle("reports:transactions-list", (_e, period, limit) => database.getTransactionsList(period, limit));
  ipcMain.handle("reports:products-sales", (_e, period) => database.getProductsSales(period));
  ipcMain.handle("reports:credits-list", () => database.getCreditsList());
  ipcMain.handle("reports:custom-summary", (_e, start, end) => database.getCustomSummary(start, end));
  ipcMain.handle("reports:custom-payment-breakdown", (_e, start, end) => database.getCustomPaymentBreakdown(start, end));

  // Customers
  ipcMain.handle("customers:search", (_e, term) => database.searchCustomers(term));
  ipcMain.handle("customers:get-by-phone", (_e, phone) => database.getCustomerByPhone(phone));
  ipcMain.handle("customers:get-by-id", (_e, id) => database.getCustomerById(id));
  ipcMain.handle("customers:create", (_e, name, phone) => database.createCustomer(name, phone));
  ipcMain.handle("customers:update", (_e, id, name, phone) => database.updateCustomer(id, name, phone));
  ipcMain.handle("customers:delete", (_e, id) => database.deleteCustomer(id));
  ipcMain.handle("customers:stats", (_e, customerId) => database.getCustomerStats(customerId));
  ipcMain.handle("customers:history", (_e, customerId) => database.getCustomerHistory(customerId));

  // Shifts
  ipcMain.handle("shifts:create", (_e, cashierId) => database.createShift(cashierId));
  ipcMain.handle("shifts:get-open", () => database.getOpenShift());
  ipcMain.handle("shifts:get-by-id", (_e, id) => database.getShiftById(id));
  ipcMain.handle("shifts:close", (_e, id, totals) => database.closeShift(id, totals));
  ipcMain.handle("shifts:history", (_e, limit) => database.getShiftHistory(limit));

  // Categories (NEW)
  ipcMain.handle("categories:list", () => database.listCategories());
  ipcMain.handle("categories:get", (_e, id) => database.getCategoryById(id));
  ipcMain.handle("categories:create", (_e, name, color, icon) => database.createCategory(name, color, icon));
  ipcMain.handle("categories:update", (_e, id, name, color, icon, order) => database.updateCategory(id, name, color, icon, order));
  ipcMain.handle("categories:delete", (_e, id) => database.deleteCategory(id));

  // Promotions (NEW)
  ipcMain.handle("promotions:list", () => database.listPromotions());
  ipcMain.handle("promotions:active", () => database.getActivePromotions());
  ipcMain.handle("promotions:create", (_e, data) => database.createPromotion(data));
  ipcMain.handle("promotions:update", (_e, id, data) => database.updatePromotion(id, data));
  ipcMain.handle("promotions:delete", (_e, id) => database.deletePromotion(id));
  ipcMain.handle("promotions:products", (_e, promoId) => database.getPromotionProducts(promoId));
  ipcMain.handle("promotions:add-product", (_e, promoId, productId) => database.addProductToPromotion(promoId, productId));
  ipcMain.handle("promotions:remove-product", (_e, promoId, productId) => database.removeProductFromPromotion(promoId, productId));

  // Inventory (NEW)
  ipcMain.handle("inventory:list", (_e, limit) => database.listInventoryChecks(limit));
  ipcMain.handle("inventory:start", (_e, userId, notes) => database.startInventoryCheck(userId, notes));
  ipcMain.handle("inventory:items", (_e, checkId) => database.getInventoryCheckItems(checkId));
  ipcMain.handle("inventory:update-item", (_e, itemId, actualQty, note) => database.updateInventoryItem(itemId, actualQty, note));
  ipcMain.handle("inventory:complete", (_e, checkId, apply) => database.completeInventoryCheck(checkId, apply));
  ipcMain.handle("inventory:cancel", (_e, checkId) => database.cancelInventoryCheck(checkId));

  // Backup (NEW)
  ipcMain.handle("backup:create", () => backupManager.createBackup());
  ipcMain.handle("backup:list", () => backupManager.listBackups());
  ipcMain.handle("backup:restore", (_e, backupPath) => backupManager.restoreFromBackup(backupPath));

  // Printer (NEW)
  ipcMain.handle("printer:print-receipt", async (_e, saleId) => {
    const receipt = database.getReceiptBySaleId(saleId);
    if (!receipt) return { success: false, error: "Chek topilmadi" };
    const storeSettings = database.getStoreSettings();
    return printReceipt(receipt, storeSettings);
  });
  ipcMain.handle("printer:get-receipt-text", (_e, saleId) => {
    const receipt = database.getReceiptBySaleId(saleId);
    if (!receipt) return null;
    const storeSettings = database.getStoreSettings();
    return generateReceiptText(receipt, storeSettings);
  });
}

app.whenReady().then(() => {
  const userDataPath = app.getPath("userData");
  const logDir = path.join(userDataPath, "logs");
  const logger = createLogger(logDir, { level: "info" });

  const dbPath = path.join(userDataPath, "abidin-pos.sqlite");
  logger.info("Application starting", { dbPath, version: app.getVersion() });

  database = createPosDatabase(dbPath);

  // Initialize backup system
  backupManager = new BackupManager(dbPath);
  backupManager.startAutoBackup();
  logger.info("Backup system initialized");

  registerIpcHandlers();
  createMainWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on("window-all-closed", () => {
  if (backupManager) backupManager.stopAutoBackup();
  if (process.platform !== "darwin") app.quit();
});
