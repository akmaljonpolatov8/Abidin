/**
 * Sales database module
 */
const { validateCartItems } = require("../utils/validator");

function createSalesModule(db) {
  const stmts = {
    insertSale: db.prepare("INSERT INTO sales (total, discount_total, sale_type, customer_name, customer_phone, payment_type, customer_id, sold_at, cashier_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"),
    insertSaleItem: db.prepare("INSERT INTO sale_items (sale_id, product_id, quantity, price_at_sale, discount_percent) VALUES (?, ?, ?, ?, ?)"),
    reduceStock: db.prepare("UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?"),
    getSaleById: db.prepare("SELECT * FROM sales WHERE id = ? LIMIT 1"),
    getSaleItems: db.prepare(`SELECT si.*, p.name, p.barcode, p.cost_price FROM sale_items si INNER JOIN products p ON p.id = si.product_id WHERE si.sale_id = ? ORDER BY si.id ASC`),
    todaySummary: db.prepare("SELECT COALESCE(SUM(total),0) AS total_sales, COALESCE(SUM(discount_total),0) AS total_discount, COUNT(*) AS transaction_count FROM sales WHERE date(sold_at,'localtime')=date('now','localtime')"),
    weekSummary: db.prepare("SELECT COALESCE(SUM(total),0) AS total_sales, COALESCE(SUM(discount_total),0) AS total_discount, COUNT(*) AS transaction_count FROM sales WHERE date(sold_at,'localtime')>=date('now','-7 days')"),
    monthSummary: db.prepare("SELECT COALESCE(SUM(total),0) AS total_sales, COALESCE(SUM(discount_total),0) AS total_discount, COUNT(*) AS transaction_count FROM sales WHERE date(sold_at,'localtime')>=date('now','-30 days')"),
    todaySales: db.prepare("SELECT id, total, discount_total, sale_type, customer_name, payment_type, customer_id, sold_at, time(sold_at,'localtime') AS sold_time FROM sales WHERE date(sold_at,'localtime')=date('now','localtime') ORDER BY sold_at DESC, id DESC"),
    weekSales: db.prepare("SELECT date(sold_at) as sold_date, SUM(total) as total, COUNT(*) as count FROM sales WHERE date(sold_at,'localtime')>=date('now','-7 days') GROUP BY date(sold_at) ORDER BY sold_date ASC"),
    monthSales: db.prepare("SELECT date(sold_at) as sold_date, SUM(total) as total, COUNT(*) as count FROM sales WHERE date(sold_at,'localtime')>=date('now','-30 days') GROUP BY date(sold_at) ORDER BY sold_date ASC"),
    topProductsToday: db.prepare("SELECT p.id, p.name, p.barcode, p.cost_price, SUM(si.quantity) AS quantity_sold, SUM(si.quantity*si.price_at_sale) AS revenue, SUM(si.quantity*(si.price_at_sale-COALESCE(p.cost_price,0))) AS profit FROM sale_items si INNER JOIN sales s ON s.id=si.sale_id INNER JOIN products p ON p.id=si.product_id WHERE date(s.sold_at,'localtime')=date('now','localtime') GROUP BY p.id ORDER BY quantity_sold DESC LIMIT ?"),
    topProductsWeek: db.prepare("SELECT p.id, p.name, p.barcode, p.cost_price, SUM(si.quantity) AS quantity_sold, SUM(si.quantity*si.price_at_sale) AS revenue, SUM(si.quantity*(si.price_at_sale-COALESCE(p.cost_price,0))) AS profit FROM sale_items si INNER JOIN sales s ON s.id=si.sale_id INNER JOIN products p ON p.id=si.product_id WHERE date(s.sold_at,'localtime')>=date('now','-7 days') GROUP BY p.id ORDER BY quantity_sold DESC LIMIT ?"),
    topProductsMonth: db.prepare("SELECT p.id, p.name, p.barcode, p.cost_price, SUM(si.quantity) AS quantity_sold, SUM(si.quantity*si.price_at_sale) AS revenue, SUM(si.quantity*(si.price_at_sale-COALESCE(p.cost_price,0))) AS profit FROM sale_items si INNER JOIN sales s ON s.id=si.sale_id INNER JOIN products p ON p.id=si.product_id WHERE date(s.sold_at,'localtime')>=date('now','-30 days') GROUP BY p.id ORDER BY quantity_sold DESC LIMIT ?"),
    paymentBreakdownToday: db.prepare("SELECT payment_type, SUM(total) as total, COUNT(*) as count FROM sales WHERE date(sold_at,'localtime')=date('now','localtime') GROUP BY payment_type"),
    paymentBreakdownWeek: db.prepare("SELECT payment_type, SUM(total) as total, COUNT(*) as count FROM sales WHERE date(sold_at,'localtime')>=date('now','-7 days') GROUP BY payment_type"),
    paymentBreakdownMonth: db.prepare("SELECT payment_type, SUM(total) as total, COUNT(*) as count FROM sales WHERE date(sold_at,'localtime')>=date('now','-30 days') GROUP BY payment_type"),
    insertCredit: db.prepare("INSERT INTO credits (customer_name, customer_phone, total_amount, paid_amount, remaining, sale_id, status) VALUES (@customer_name, @customer_phone, @total_amount, @paid_amount, @remaining, @sale_id, 'active')"),
    saleForReturn: db.prepare("SELECT s.*, si.product_id, si.quantity as sold_quantity, si.price_at_sale, p.name as product_name, p.barcode FROM sales s LEFT JOIN sale_items si ON si.sale_id=s.id LEFT JOIN products p ON p.id=si.product_id WHERE s.id=?"),
    insertReturn: db.prepare("INSERT INTO returns (sale_id, product_id, quantity, price, reason) VALUES (@sale_id, @product_id, @quantity, @price, @reason)"),
    restoreStock: db.prepare("UPDATE products SET stock = stock + ? WHERE id = ?"),
    exportData: db.prepare("SELECT date(s.sold_at) as sold_date, p.name as product_name, si.quantity, si.price_at_sale, (si.quantity*si.price_at_sale) as total, (si.quantity*(si.price_at_sale-COALESCE(p.cost_price,0))) as profit FROM sale_items si INNER JOIN sales s ON s.id=si.sale_id INNER JOIN products p ON p.id=si.product_id WHERE date(s.sold_at,'localtime')>=date('now','-30 days') ORDER BY s.sold_at DESC"),
  };

  function getPaymentStats(breakdown) {
    const stats = { naqt: 0, karta: 0, click: 0, nasiya: 0 };
    breakdown.forEach((b) => {
      if (b.payment_type === "naqt") stats.naqt = b.total;
      else if (b.payment_type === "karta") stats.karta = b.total;
      else if (b.payment_type === "click") stats.click = b.total;
    });
    return stats;
  }

  function mapTopProducts(rows) {
    return rows.map((r) => ({
      id: r.id, name: r.name, barcode: r.barcode,
      quantitySold: Number(r.quantity_sold || 0),
      revenue: Number(r.revenue || 0), profit: Number(r.profit || 0),
    }));
  }

  return {
    createSale(cartItems, cashierId = null) {
      const items = validateCartItems(cartItems);
      const transaction = db.transaction((rows) => {
        const subtotal = rows.reduce((s, r) => s + r.quantity * r.priceAtSale, 0);
        const discountTotal = rows.reduce((s, r) => s + (r.quantity * r.priceAtSale * r.discountPercent / 100), 0);
        const total = subtotal - discountTotal;
        const soldAt = new Date().toISOString();
        const saleType = rows[0].saleType;
        const customerName = rows[0].customerName;
        const customerPhone = rows[0].customerPhone;
        const paymentType = rows[0].paymentType;
        const customerId = rows[0].customerId;

        const saleResult = stmts.insertSale.run(total, discountTotal, saleType, customerName, customerPhone, paymentType, customerId, soldAt, cashierId);
        const saleId = saleResult.lastInsertRowid;

        if (saleType === "credit") {
          const paidAmount = Number(rows[0].paidAmount || 0);
          stmts.insertCredit.run({
            customer_name: customerName, customer_phone: customerPhone,
            total_amount: total, paid_amount: paidAmount,
            remaining: total - paidAmount, sale_id: saleId,
          });
        }

        for (const row of rows) {
          const stockToReduce = row.unit === "kg" ? Math.ceil(row.quantity) : row.quantity;
          const stockUpdate = stmts.reduceStock.run(stockToReduce, row.productId, stockToReduce);
          if (stockUpdate.changes !== 1) throw new Error("Sklad yetarli emas");
          stmts.insertSaleItem.run(saleId, row.productId, row.quantity, row.priceAtSale, row.discountPercent);
        }
        return saleId;
      });

      const saleId = transaction(items);
      return this.getReceiptBySaleId(saleId);
    },

    getReceiptBySaleId(saleId) {
      const sale = stmts.getSaleById.get(Number(saleId));
      if (!sale) return null;
      const items = stmts.getSaleItems.all(Number(saleId));
      return {
        sale,
        items: items.map((item) => ({
          id: item.id, product_id: item.product_id, name: item.name,
          barcode: item.barcode, quantity: item.quantity,
          price_at_sale: item.price_at_sale, discount_percent: item.discount_percent,
          subtotal: item.quantity * item.price_at_sale * (1 - (item.discount_percent || 0) / 100),
          cost_price: item.cost_price,
        })),
      };
    },

    getTodaySummary() {
      const s = stmts.todaySummary.get();
      const breakdown = stmts.paymentBreakdownToday.all();
      return { totalSales: Number(s.total_sales), totalDiscount: Number(s.total_discount), transactionCount: Number(s.transaction_count), paymentStats: getPaymentStats(breakdown) };
    },
    getWeekSummary() {
      const s = stmts.weekSummary.get();
      const breakdown = stmts.paymentBreakdownWeek.all();
      return { totalSales: Number(s.total_sales), totalDiscount: Number(s.total_discount), transactionCount: Number(s.transaction_count), paymentStats: getPaymentStats(breakdown) };
    },
    getMonthSummary() {
      const s = stmts.monthSummary.get();
      const breakdown = stmts.paymentBreakdownMonth.all();
      return { totalSales: Number(s.total_sales), totalDiscount: Number(s.total_discount), transactionCount: Number(s.transaction_count), paymentStats: getPaymentStats(breakdown) };
    },
    getTodaySales() {
      return stmts.todaySales.all().map((s) => ({ id: s.id, total: s.total, discount_total: s.discount_total, sale_type: s.sale_type, customer_name: s.customer_name, payment_type: s.payment_type, customer_id: s.customer_id, sold_at: s.sold_at, sold_time: s.sold_time }));
    },
    getWeekSales() { return stmts.weekSales.all(); },
    getMonthSales() { return stmts.monthSales.all(); },
    getTopProductsToday(limit = 5) { return mapTopProducts(stmts.topProductsToday.all(Number(limit))); },
    getTopProductsWeek(limit = 5) { return mapTopProducts(stmts.topProductsWeek.all(Number(limit))); },
    getTopProductsMonth(limit = 5) { return mapTopProducts(stmts.topProductsMonth.all(Number(limit))); },

    createReturn(saleId, productId, quantity, price, reason) {
      const product = db.prepare("SELECT * FROM products WHERE id = ?").get(Number(productId));
      if (!product) throw new Error("Mahsulot topilmadi");
      stmts.insertReturn.run({ sale_id: Number(saleId), product_id: Number(productId), quantity: Number(quantity), price: Number(price), reason });
      const stockToRestore = product.unit === "kg" ? Math.ceil(Number(quantity)) : Number(quantity);
      stmts.restoreStock.run(stockToRestore, Number(productId));
      return { success: true };
    },

    getSaleForReturn(saleId) {
      const rows = stmts.saleForReturn.all(Number(saleId));
      if (rows.length === 0) return null;
      const saleInfo = rows[0];
      const items = rows.filter((r) => r.product_id).map((r) => ({
        productId: r.product_id, productName: r.product_name, barcode: r.barcode,
        quantity: r.sold_quantity, priceAtSale: r.price_at_sale,
      }));
      return { sale: { id: saleInfo.id, total: saleInfo.total, soldAt: saleInfo.sold_at, customerName: saleInfo.customer_name }, items };
    },

    getAllSalesForExport() { return stmts.exportData.all(); },
  };
}

module.exports = { createSalesModule };
