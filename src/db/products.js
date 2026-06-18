/**
 * Products database module
 */
const { validateProduct } = require("../utils/validator");

function createProductsModule(db) {
  const stmts = {
    list: db.prepare("SELECT * FROM products WHERE COALESCE(is_archived, 0) = 0 ORDER BY name COLLATE NOCASE ASC"),
    search: db.prepare("SELECT * FROM products WHERE (name LIKE @query OR barcode LIKE @query) AND COALESCE(is_archived, 0) = 0 ORDER BY name COLLATE NOCASE ASC"),
    getByBarcode: db.prepare("SELECT * FROM products WHERE barcode = ? AND COALESCE(is_archived, 0) = 0 LIMIT 1"),
    getById: db.prepare("SELECT * FROM products WHERE id = ? AND COALESCE(is_archived, 0) = 0 LIMIT 1"),
    getByIdRaw: db.prepare("SELECT * FROM products WHERE id = ? LIMIT 1"),
    insert: db.prepare(`INSERT INTO products (name, barcode, price, stock, unit, cost_price, discount_percent, expiry_date, category_id, last_restock_at, is_archived) VALUES (@name, @barcode, @price, @stock, @unit, @cost_price, @discount_percent, @expiry_date, @category_id, @last_restock_at, 0)`),
    update: db.prepare(`UPDATE products SET name=@name, barcode=@barcode, price=@price, stock=@stock, unit=@unit, cost_price=@cost_price, discount_percent=@discount_percent, expiry_date=@expiry_date, category_id=@category_id, last_restock_at=@last_restock_at, is_archived=0 WHERE id=@id`),
    archive: db.prepare("UPDATE products SET is_archived = 1 WHERE id = ?"),
    adjustStock: db.prepare("UPDATE products SET stock = stock + ?, last_restock_at = ? WHERE id = ?"),
    reduceStock: db.prepare("UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?"),
    restoreStock: db.prepare("UPDATE products SET stock = stock + ? WHERE id = ?"),
    insertRestock: db.prepare("INSERT INTO restocks (product_id, quantity, created_at) VALUES (?, ?, ?)"),
    stockList: db.prepare("SELECT * FROM products WHERE COALESCE(is_archived, 0) = 0 ORDER BY stock ASC, name COLLATE NOCASE ASC"),
    lowStock: db.prepare("SELECT id, name, barcode, stock FROM products WHERE COALESCE(is_archived, 0) = 0 AND stock < 5 ORDER BY stock ASC"),
    expired: db.prepare("SELECT id, name, barcode, stock, expiry_date FROM products WHERE COALESCE(is_archived, 0) = 0 AND expiry_date IS NOT NULL AND date(expiry_date) <= date('now') ORDER BY expiry_date ASC"),
    expiringSoon: db.prepare("SELECT id, name, barcode, stock, expiry_date FROM products WHERE COALESCE(is_archived, 0) = 0 AND expiry_date IS NOT NULL AND date(expiry_date) > date('now') AND date(expiry_date) <= date('now', '+7 days') ORDER BY expiry_date ASC"),
    expiringMonth: db.prepare("SELECT id, name, barcode, stock, expiry_date FROM products WHERE COALESCE(is_archived, 0) = 0 AND expiry_date IS NOT NULL AND date(expiry_date) > date('now', '+7 days') AND date(expiry_date) <= date('now', '+30 days') ORDER BY expiry_date ASC"),
    restockHistory: db.prepare("SELECT products.id, products.name, products.barcode, products.stock, products.last_restock_at, products.expiry_date FROM products WHERE COALESCE(is_archived, 0) = 0 ORDER BY COALESCE(products.last_restock_at, products.created_at) DESC, products.name COLLATE NOCASE ASC"),
    listByCategory: db.prepare("SELECT * FROM products WHERE COALESCE(is_archived, 0) = 0 AND category_id = ? ORDER BY name COLLATE NOCASE ASC"),
  };

  return {
    listProducts() {
      return stmts.list.all();
    },
    searchProducts(searchTerm = "") {
      const query = `%${String(searchTerm).trim()}%`;
      if (query === "%%") return stmts.list.all();
      return stmts.search.all({ query });
    },
    getProductByBarcode(barcode) {
      if (!barcode) return null;
      return stmts.getByBarcode.get(String(barcode).trim()) || null;
    },
    createProduct(payload) {
      const normalized = validateProduct(payload);
      const result = stmts.insert.run({
        ...normalized,
        category_id: payload.category_id || null,
        last_restock_at: normalized.stock > 0 ? new Date().toISOString() : null,
      });
      return stmts.getById.get(result.lastInsertRowid);
    },
    updateProduct(id, payload) {
      const existing = stmts.getByIdRaw.get(Number(id));
      if (!existing || Number(existing.is_archived || 0) === 1) {
        throw new Error("Mahsulot topilmadi");
      }
      const normalized = validateProduct(payload);
      const nextRestockAt = normalized.stock > 0
        ? existing.last_restock_at || new Date().toISOString()
        : existing.last_restock_at;
      stmts.update.run({
        ...normalized,
        id: Number(id),
        category_id: payload.category_id || existing.category_id || null,
        last_restock_at: nextRestockAt,
      });
      return stmts.getById.get(Number(id));
    },
    deleteProduct(id) {
      const existing = stmts.getById.get(Number(id));
      if (!existing) return { success: false, message: "Mahsulot topilmadi" };
      stmts.archive.run(Number(id));
      return { success: true };
    },
    addStock(id, quantity) {
      const amount = Number(quantity);
      if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error("Miqdor musbat bo'lishi kerak");
      }
      const existing = stmts.getById.get(Number(id));
      if (!existing) throw new Error("Mahsulot topilmadi");
      const timestamp = new Date().toISOString();
      stmts.adjustStock.run(amount, timestamp, Number(id));
      stmts.insertRestock.run(Number(id), amount, timestamp);
      return stmts.getById.get(Number(id));
    },
    getStockList() {
      return stmts.stockList.all();
    },
    getRestockHistory() {
      return stmts.restockHistory.all().map((row) => ({
        id: row.id, name: row.name, barcode: row.barcode,
        stock: row.stock, lastRestockAt: row.last_restock_at, expiryDate: row.expiry_date,
      }));
    },
    getLowStockProducts() {
      return stmts.lowStock.all().map((r) => ({ id: r.id, name: r.name, barcode: r.barcode, stock: r.stock }));
    },
    getExpiredProducts() {
      return stmts.expired.all().map((r) => ({ id: r.id, name: r.name, barcode: r.barcode, stock: r.stock, expiryDate: r.expiry_date }));
    },
    getExpiringSoonProducts() {
      return stmts.expiringSoon.all().map((r) => ({ id: r.id, name: r.name, barcode: r.barcode, stock: r.stock, expiryDate: r.expiry_date }));
    },
    getExpiringMonthProducts() {
      return stmts.expiringMonth.all().map((r) => ({ id: r.id, name: r.name, barcode: r.barcode, stock: r.stock, expiryDate: r.expiry_date }));
    },
    getProductsByCategory(categoryId) {
      return stmts.listByCategory.all(Number(categoryId));
    },
  };
}

module.exports = { createProductsModule };
