/**
 * Reports database module
 */
function createReportsModule(db) {
  const stmts = {
    returnsCount: db.prepare("SELECT COUNT(*) as count FROM returns WHERE date(returned_at,'localtime') BETWEEN date(?) AND date(?)"),
    todayReturnsCount: db.prepare("SELECT COUNT(*) as count FROM returns WHERE date(returned_at,'localtime')=date('now','localtime')"),
    creditsTotalActive: db.prepare("SELECT COALESCE(SUM(remaining),0) as total FROM credits WHERE status='active'"),
    overdueCredits: db.prepare("SELECT * FROM credits WHERE status='active' AND date(created_at,'localtime')<date('now','-7 days') ORDER BY remaining DESC"),
    hourlySales: db.prepare("SELECT CAST(strftime('%H',sold_at) AS INTEGER) as hour, SUM(total) as total, COUNT(*) as count FROM sales WHERE date(sold_at,'localtime')=date('now','localtime') GROUP BY hour ORDER BY hour ASC"),
    dailySales: db.prepare("SELECT date(sold_at) as sold_date, SUM(total) as total, SUM(CASE WHEN payment_type='naqt' THEN total ELSE 0 END) as naqt, SUM(CASE WHEN sale_type='credit' THEN total ELSE 0 END) as nasiya, COUNT(*) as count FROM sales WHERE date(sold_at,'localtime') BETWEEN date(?) AND date(?) GROUP BY date(sold_at) ORDER BY sold_date ASC"),
    topProductsRevenue: db.prepare("SELECT p.id, p.name, SUM(si.quantity) as quantity_sold, SUM(si.quantity*si.price_at_sale) as revenue, SUM(si.quantity*(si.price_at_sale-COALESCE(p.cost_price,0))) as profit FROM sale_items si INNER JOIN sales s ON s.id=si.sale_id INNER JOIN products p ON p.id=si.product_id WHERE date(s.sold_at,'localtime') BETWEEN date(?) AND date(?) GROUP BY p.id ORDER BY revenue DESC LIMIT ?"),
    transactionsList: db.prepare("SELECT s.id, s.sold_at, time(s.sold_at,'localtime') as sold_time, s.cashier_id, s.total, s.payment_type, s.sale_type, SUM(si.quantity*(si.price_at_sale-COALESCE(p.cost_price,0))) as profit FROM sales s LEFT JOIN sale_items si ON si.sale_id=s.id LEFT JOIN products p ON p.id=si.product_id WHERE date(s.sold_at,'localtime') BETWEEN date(?) AND date(?) GROUP BY s.id ORDER BY s.sold_at DESC LIMIT ?"),
    productsSales: db.prepare("SELECT p.name as product_name, si.quantity, si.price_at_sale, SUM(si.quantity*si.price_at_sale) as total, SUM(si.quantity*(si.price_at_sale-COALESCE(p.cost_price,0))) as profit, date(s.sold_at) as sold_date FROM sale_items si INNER JOIN sales s ON s.id=si.sale_id INNER JOIN products p ON p.id=si.product_id WHERE date(s.sold_at,'localtime') BETWEEN date(?) AND date(?) GROUP BY si.id ORDER BY s.sold_at DESC"),
    customSummary: db.prepare("SELECT COALESCE(SUM(total),0) AS total_sales, COALESCE(SUM(discount_total),0) AS total_discount, COUNT(*) AS transaction_count FROM sales WHERE date(sold_at,'localtime') BETWEEN date(?) AND date(?)"),
    customPaymentBreakdown: db.prepare("SELECT COALESCE(payment_type,'naqt') as payment_type, SUM(total) as total, COUNT(*) as count FROM sales WHERE date(sold_at,'localtime') BETWEEN date(?) AND date(?) GROUP BY payment_type"),
    profitToday: db.prepare("SELECT COALESCE(SUM(si.quantity*(si.price_at_sale-COALESCE(p.cost_price,0))),0) as profit FROM sale_items si INNER JOIN sales s ON s.id=si.sale_id INNER JOIN products p ON p.id=si.product_id WHERE date(s.sold_at,'localtime')=date('now','localtime')"),
    profitWeek: db.prepare("SELECT COALESCE(SUM(si.quantity*(si.price_at_sale-COALESCE(p.cost_price,0))),0) as profit FROM sale_items si INNER JOIN sales s ON s.id=si.sale_id INNER JOIN products p ON p.id=si.product_id WHERE date(s.sold_at,'localtime')>=date('now','-7 days')"),
    profitMonth: db.prepare("SELECT COALESCE(SUM(si.quantity*(si.price_at_sale-COALESCE(p.cost_price,0))),0) as profit FROM sale_items si INNER JOIN sales s ON s.id=si.sale_id INNER JOIN products p ON p.id=si.product_id WHERE date(s.sold_at,'localtime')>=date('now','-30 days')"),
    profitCustom: db.prepare("SELECT COALESCE(SUM(si.quantity*(si.price_at_sale-COALESCE(p.cost_price,0))),0) as profit FROM sale_items si INNER JOIN sales s ON s.id=si.sale_id INNER JOIN products p ON p.id=si.product_id WHERE date(s.sold_at,'localtime') BETWEEN date(?) AND date(?)"),
  };

  function getDateRange(period) {
    const today = new Date().toISOString().split("T")[0];
    if (period === "today") return [today, today];
    if (period === "week") {
      const d = new Date(); d.setDate(d.getDate() - 7);
      return [d.toISOString().split("T")[0], today];
    }
    if (period === "month") {
      const d = new Date(); d.setDate(d.getDate() - 30);
      return [d.toISOString().split("T")[0], today];
    }
    return [today, today];
  }

  return {
    getReturnsCount(period) {
      const [start, end] = getDateRange(period);
      const r = stmts.returnsCount.get(start, end);
      return { count: r?.count || 0 };
    },
    getTodayReturnsCount() {
      const r = stmts.todayReturnsCount.get();
      return { count: r?.count || 0 };
    },
    getCreditsSummary() {
      const totalActive = stmts.creditsTotalActive.get();
      const overdueCredits = stmts.overdueCredits.all();
      return {
        totalActive: totalActive?.total || 0,
        overdueCount: overdueCredits.length,
        overdueAmount: overdueCredits.reduce((s, c) => s + (c.remaining || 0), 0),
      };
    },
    getHourlySales() {
      return stmts.hourlySales.all().map((r) => ({ hour: r.hour, total: r.total, count: r.count }));
    },
    getDailySales(days = 30) {
      const today = new Date().toISOString().split("T")[0];
      const d = new Date(); d.setDate(d.getDate() - days);
      const start = d.toISOString().split("T")[0];
      return stmts.dailySales.all(start, today).map((r) => ({
        date: r.sold_date, total: r.total, naqt: r.naqt || 0, nasiya: r.nasiya || 0, count: r.count,
        profit: 0, // Will be computed separately if needed
      }));
    },
    getTopProductsByRevenue(limit = 10, period = "today") {
      const [start, end] = getDateRange(period);
      return stmts.topProductsRevenue.all(start, end, Number(limit)).map((r) => ({
        id: r.id, name: r.name, quantitySold: r.quantity_sold, revenue: r.revenue, profit: r.profit,
      }));
    },
    getTransactionsList(period = "today", limit = 100) {
      const [start, end] = getDateRange(period);
      return stmts.transactionsList.all(start, end, Number(limit)).map((t) => ({
        id: t.id, soldAt: t.sold_at, soldTime: t.sold_time, cashierId: t.cashier_id,
        total: t.total, profit: t.profit, paymentType: t.payment_type, saleType: t.sale_type,
      }));
    },
    getProductsSales(period = "today") {
      const [start, end] = getDateRange(period);
      return stmts.productsSales.all(start, end).map((r) => ({
        productName: r.product_name, quantity: r.quantity, price: r.price_at_sale,
        total: r.total, profit: r.profit, date: r.sold_date,
      }));
    },
    getCreditsList() {
      return db.prepare("SELECT * FROM credits ORDER BY created_at DESC").all().map((c) => ({
        id: c.id, customerName: c.customer_name, customerPhone: c.customer_phone,
        totalAmount: c.total_amount, paidAmount: c.paid_amount, remaining: c.remaining,
        createdAt: c.created_at, status: c.status,
      }));
    },
    getCustomSummary(startDate, endDate) {
      const s = stmts.customSummary.get(startDate, endDate);
      const breakdown = stmts.customPaymentBreakdown.all(startDate, endDate);
      const paymentStats = { naqt: 0, karta: 0, click: 0, nasiya: 0 };
      breakdown.forEach((b) => {
        if (b.payment_type === "naqt") paymentStats.naqt = b.total;
        else if (b.payment_type === "karta") paymentStats.karta = b.total;
        else if (b.payment_type === "click") paymentStats.click = b.total;
      });
      const profit = stmts.profitCustom.get(startDate, endDate);
      return {
        totalSales: Number(s?.total_sales || 0), totalDiscount: Number(s?.total_discount || 0),
        transactionCount: Number(s?.transaction_count || 0), paymentStats,
        profit: profit?.profit || 0,
      };
    },
    getCustomPaymentBreakdown(startDate, endDate) {
      return stmts.customPaymentBreakdown.all(startDate, endDate);
    },
    getProfit(period = "today") {
      if (period === "today") return stmts.profitToday.get()?.profit || 0;
      if (period === "week") return stmts.profitWeek.get()?.profit || 0;
      if (period === "month") return stmts.profitMonth.get()?.profit || 0;
      return 0;
    },
  };
}

module.exports = { createReportsModule };
