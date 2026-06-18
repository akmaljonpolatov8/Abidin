/**
 * Customers database module
 */
const { validateCustomer } = require("../utils/validator");

function createCustomersModule(db) {
  const stmts = {
    search: db.prepare("SELECT * FROM customers WHERE phone LIKE @query OR name LIKE @query ORDER BY name COLLATE NOCASE ASC"),
    listAll: db.prepare("SELECT * FROM customers ORDER BY name COLLATE NOCASE ASC"),
    getByPhone: db.prepare("SELECT * FROM customers WHERE phone = ? LIMIT 1"),
    getById: db.prepare("SELECT * FROM customers WHERE id = ? LIMIT 1"),
    insert: db.prepare("INSERT INTO customers (name, phone) VALUES (?, ?)"),
    update: db.prepare("UPDATE customers SET name = ?, phone = ? WHERE id = ?"),
    delete: db.prepare("DELETE FROM customers WHERE id = ?"),
    stats: db.prepare("SELECT COUNT(*) as purchase_count, COALESCE(SUM(total),0) as total_spent, MAX(sold_at) as last_visit FROM sales WHERE customer_id = ?"),
    history: db.prepare("SELECT sales.*, time(sales.sold_at,'localtime') as sold_time FROM sales WHERE customer_id = ? ORDER BY sales.sold_at DESC"),
  };

  return {
    searchCustomers(searchTerm = "") {
      const query = `%${String(searchTerm).trim()}%`;
      if (query === "%%") return stmts.listAll.all();
      return stmts.search.all({ query });
    },
    getCustomerByPhone(phone) {
      if (!phone) return null;
      return stmts.getByPhone.get(String(phone).trim()) || null;
    },
    getCustomerById(id) {
      return stmts.getById.get(Number(id)) || null;
    },
    createCustomer(name, phone) {
      const validated = validateCustomer(name, phone);
      if (validated.phone) {
        const existing = db.prepare("SELECT id FROM customers WHERE phone = ?").get(validated.phone);
        if (existing) throw new Error("Bu telefon raqamli mijoz mavjud");
      }
      const result = stmts.insert.run(validated.name, validated.phone);
      return stmts.getById.get(result.lastInsertRowid);
    },
    updateCustomer(id, name, phone) {
      const existing = stmts.getById.get(Number(id));
      if (!existing) throw new Error("Mijoz topilmadi");
      const validated = validateCustomer(name, phone);
      if (validated.phone) {
        const phoneExists = db.prepare("SELECT id FROM customers WHERE phone = ? AND id != ?").get(validated.phone, Number(id));
        if (phoneExists) throw new Error("Bu telefon raqam boshqa mijozga tegishli");
      }
      stmts.update.run(validated.name, validated.phone, Number(id));
      return stmts.getById.get(Number(id));
    },
    deleteCustomer(id) {
      stmts.delete.run(Number(id));
      return { success: true };
    },
    getCustomerStats(customerId) {
      const stats = stmts.stats.get(Number(customerId));
      return { purchaseCount: stats.purchase_count || 0, totalSpent: stats.total_spent || 0, lastVisit: stats.last_visit || null };
    },
    getCustomerHistory(customerId) {
      return stmts.history.all(Number(customerId)).map((s) => ({
        id: s.id, total: s.total, soldAt: s.sold_at, soldTime: s.sold_time, paymentType: s.payment_type,
      }));
    },
  };
}

module.exports = { createCustomersModule };
