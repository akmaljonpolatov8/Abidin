const { contextBridge, ipcRenderer } = require("electron");

const invoke = (channel, ...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld("abidin", {
  // App
  getAppMeta: () => invoke("app:get-meta"),
  getStoreSettings: () => invoke("app:get-store-settings"),
  setStoreSettings: (settings) => invoke("app:set-store-settings", settings),
  saveLogo: (logoData) => invoke("app:save-logo", logoData),

  // Products
  listProducts: () => invoke("products:list"),
  searchProducts: (term) => invoke("products:search", term),
  createProduct: (payload) => invoke("products:create", payload),
  updateProduct: (id, payload) => invoke("products:update", id, payload),
  deleteProduct: (id) => invoke("products:delete", id),
  getProductByBarcode: (barcode) => invoke("products:get-by-barcode", barcode),
  restockProduct: (id, qty) => invoke("products:restock", id, qty),
  getProductsByCategory: (categoryId) => invoke("products:by-category", categoryId),

  // Sales
  createSale: (cartItems, cashierId) => invoke("sales:create", cartItems, cashierId),
  getTodaySummary: () => invoke("sales:today-summary"),
  getWeekSummary: () => invoke("sales:week-summary"),
  getMonthSummary: () => invoke("sales:month-summary"),
  getTodaySales: () => invoke("sales:today-list"),
  getWeekSales: () => invoke("sales:week-list"),
  getMonthSales: () => invoke("sales:month-list"),
  getTopProducts: (limit = 5) => invoke("sales:top-products", limit),
  getTopProductsWeek: (limit = 5) => invoke("sales:top-products-week", limit),
  getTopProductsMonth: (limit = 5) => invoke("sales:top-products-month", limit),
  getReceipt: (saleId) => invoke("sales:receipt", saleId),
  getSaleForReturn: (saleId) => invoke("sales:for-return", saleId),

  // Stock
  getStockList: () => invoke("stock:list"),
  getRestockHistory: () => invoke("stock:history"),
  getLowStockProducts: () => invoke("stock:low-stock"),
  getExpiredProducts: () => invoke("stock:expired"),
  getExpiringSoonProducts: () => invoke("stock:expiring-soon"),
  getExpiringMonthProducts: () => invoke("stock:expiring-month"),

  // Credits
  getCreditList: () => invoke("credits:list"),
  listCredits: () => invoke("credits:list"),
  getCreditById: (id) => invoke("credits:get", id),
  addCreditPayment: (id, amount) => invoke("credits:payment", id, amount),
  addCreditDebt: (id, amount, note) => invoke("credits:add-debt", id, amount, note),
  getCreditTransactions: (creditId) => invoke("credits:transactions", creditId),
  getOrCreateCredit: (name, phone, saleId) => invoke("credits:create-or-get", name, phone, saleId),
  createNewCredit: (name, phone, amount, note) => invoke("credits:create-new", name, phone, amount, note),

  // Returns
  createReturn: (saleId, productId, qty, price, reason) => invoke("returns:create", saleId, productId, qty, price, reason),

  // Auth
  login: (username, password) => invoke("auth:login", username, password),
  verifyAdminPassword: (password) => invoke("auth:verify-admin-password", password),
  createUser: (username, password, role) => invoke("auth:create-user", username, password, role),
  listUsers: () => invoke("auth:list-users"),
  deleteUser: (id) => invoke("auth:delete-user", id),
  changePassword: (username, currentPw, newPw) => invoke("auth:change-password", username, currentPw, newPw),

  // Reports
  getExportData: () => invoke("reports:get-export-data"),
  getReturnsCount: (period) => invoke("reports:returns-count", period),
  getTodayReturnsCount: () => invoke("reports:today-returns"),
  getCreditsSummary: () => invoke("reports:credits-summary"),
  getHourlySales: () => invoke("reports:hourly-sales"),
  getDailySales: (days = 30) => invoke("reports:daily-sales", days),
  getTopProductsByRevenue: (limit = 10, period = "today") => invoke("reports:top-products-revenue", limit, period),
  getTransactionsList: (period = "today", limit = 50) => invoke("reports:transactions-list", period, limit),
  getProductsSales: (period = "today") => invoke("reports:products-sales", period),
  getCreditsList: () => invoke("reports:credits-list"),
  getCustomSummary: (start, end) => invoke("reports:custom-summary", start, end),
  getCustomPaymentBreakdown: (start, end) => invoke("reports:custom-payment-breakdown", start, end),

  // Customers
  searchCustomers: (term) => invoke("customers:search", term),
  getCustomerByPhone: (phone) => invoke("customers:get-by-phone", phone),
  getCustomerById: (id) => invoke("customers:get-by-id", id),
  createCustomer: (name, phone) => invoke("customers:create", name, phone),
  updateCustomer: (id, name, phone) => invoke("customers:update", id, name, phone),
  deleteCustomer: (id) => invoke("customers:delete", id),
  getCustomerStats: (customerId) => invoke("customers:stats", customerId),
  getCustomerHistory: (customerId) => invoke("customers:history", customerId),

  // Shifts
  createShift: (cashierId) => invoke("shifts:create", cashierId),
  getOpenShift: () => invoke("shifts:get-open"),
  getShiftById: (id) => invoke("shifts:get-by-id", id),
  closeShift: (id, totals) => invoke("shifts:close", id, totals),
  getShiftHistory: (limit = 20) => invoke("shifts:history", limit),

  // Categories (NEW)
  listCategories: () => invoke("categories:list"),
  getCategoryById: (id) => invoke("categories:get", id),
  createCategory: (name, color, icon) => invoke("categories:create", name, color, icon),
  updateCategory: (id, name, color, icon, order) => invoke("categories:update", id, name, color, icon, order),
  deleteCategory: (id) => invoke("categories:delete", id),

  // Promotions (NEW)
  listPromotions: () => invoke("promotions:list"),
  getActivePromotions: () => invoke("promotions:active"),
  createPromotion: (data) => invoke("promotions:create", data),
  updatePromotion: (id, data) => invoke("promotions:update", id, data),
  deletePromotion: (id) => invoke("promotions:delete", id),
  getPromotionProducts: (promoId) => invoke("promotions:products", promoId),
  addProductToPromotion: (promoId, productId) => invoke("promotions:add-product", promoId, productId),
  removeProductFromPromotion: (promoId, productId) => invoke("promotions:remove-product", promoId, productId),

  // Inventory (NEW)
  listInventoryChecks: (limit) => invoke("inventory:list", limit),
  startInventoryCheck: (userId, notes) => invoke("inventory:start", userId, notes),
  getInventoryCheckItems: (checkId) => invoke("inventory:items", checkId),
  updateInventoryItem: (itemId, actualQty, note) => invoke("inventory:update-item", itemId, actualQty, note),
  completeInventoryCheck: (checkId, apply) => invoke("inventory:complete", checkId, apply),
  cancelInventoryCheck: (checkId) => invoke("inventory:cancel", checkId),

  // Backup (NEW)
  createBackup: () => invoke("backup:create"),
  listBackups: () => invoke("backup:list"),
  restoreBackup: (backupPath) => invoke("backup:restore", backupPath),

  // Printer (NEW)
  printReceipt: (saleId) => invoke("printer:print-receipt", saleId),
  getReceiptText: (saleId) => invoke("printer:get-receipt-text", saleId),
});
