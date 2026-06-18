/**
 * Promotions/Campaigns database module
 */
function createPromotionsModule(db) {
  const stmts = {
    list: db.prepare("SELECT * FROM promotions ORDER BY created_at DESC"),
    listActive: db.prepare("SELECT * FROM promotions WHERE is_active = 1 AND date(start_date) <= date('now') AND date(end_date) >= date('now') ORDER BY discount_percent DESC"),
    getById: db.prepare("SELECT * FROM promotions WHERE id = ? LIMIT 1"),
    insert: db.prepare("INSERT INTO promotions (name, discount_percent, start_date, end_date, is_active, apply_to, category_id) VALUES (@name, @discount_percent, @start_date, @end_date, @is_active, @apply_to, @category_id)"),
    update: db.prepare("UPDATE promotions SET name=@name, discount_percent=@discount_percent, start_date=@start_date, end_date=@end_date, is_active=@is_active, apply_to=@apply_to, category_id=@category_id WHERE id=@id"),
    delete: db.prepare("DELETE FROM promotions WHERE id = ?"),
    getProducts: db.prepare("SELECT pp.*, p.name, p.barcode FROM promotion_products pp INNER JOIN products p ON p.id = pp.product_id WHERE pp.promotion_id = ?"),
    addProduct: db.prepare("INSERT OR IGNORE INTO promotion_products (promotion_id, product_id) VALUES (?, ?)"),
    removeProduct: db.prepare("DELETE FROM promotion_products WHERE promotion_id = ? AND product_id = ?"),
    clearProducts: db.prepare("DELETE FROM promotion_products WHERE promotion_id = ?"),
  };

  return {
    listPromotions() {
      return stmts.list.all().map((p) => ({
        id: p.id, name: p.name, discountPercent: p.discount_percent,
        startDate: p.start_date, endDate: p.end_date,
        isActive: Boolean(p.is_active), applyTo: p.apply_to,
        categoryId: p.category_id, createdAt: p.created_at,
      }));
    },

    getActivePromotions() {
      return stmts.listActive.all().map((p) => ({
        id: p.id, name: p.name, discountPercent: p.discount_percent,
        startDate: p.start_date, endDate: p.end_date,
        applyTo: p.apply_to, categoryId: p.category_id,
      }));
    },

    createPromotion(data) {
      if (!data.name) throw new Error("Aksiya nomi kiritilmagan");
      if (!data.discount_percent || data.discount_percent <= 0 || data.discount_percent > 100) {
        throw new Error("Chegirma foizi 1-100 orasida bo'lishi kerak");
      }
      if (!data.start_date || !data.end_date) throw new Error("Boshlanish va tugash sanasi kiritilmagan");

      const result = stmts.insert.run({
        name: data.name, discount_percent: data.discount_percent,
        start_date: data.start_date, end_date: data.end_date,
        is_active: data.is_active !== undefined ? (data.is_active ? 1 : 0) : 1,
        apply_to: data.apply_to || "all",
        category_id: data.category_id || null,
      });
      return stmts.getById.get(result.lastInsertRowid);
    },

    updatePromotion(id, data) {
      const existing = stmts.getById.get(Number(id));
      if (!existing) throw new Error("Aksiya topilmadi");
      stmts.update.run({
        id: Number(id),
        name: data.name || existing.name,
        discount_percent: data.discount_percent || existing.discount_percent,
        start_date: data.start_date || existing.start_date,
        end_date: data.end_date || existing.end_date,
        is_active: data.is_active !== undefined ? (data.is_active ? 1 : 0) : existing.is_active,
        apply_to: data.apply_to || existing.apply_to,
        category_id: data.category_id !== undefined ? data.category_id : existing.category_id,
      });
      return stmts.getById.get(Number(id));
    },

    deletePromotion(id) {
      stmts.clearProducts.run(Number(id));
      stmts.delete.run(Number(id));
      return { success: true };
    },

    getPromotionProducts(promotionId) {
      return stmts.getProducts.all(Number(promotionId));
    },

    addProductToPromotion(promotionId, productId) {
      stmts.addProduct.run(Number(promotionId), Number(productId));
      return { success: true };
    },

    removeProductFromPromotion(promotionId, productId) {
      stmts.removeProduct.run(Number(promotionId), Number(productId));
      return { success: true };
    },

    /**
     * Get effective discount for a product based on active promotions
     */
    getEffectiveDiscount(productId, categoryId) {
      const activePromotions = stmts.listActive.all();
      let maxDiscount = 0;

      for (const promo of activePromotions) {
        if (promo.apply_to === "all") {
          maxDiscount = Math.max(maxDiscount, promo.discount_percent);
        } else if (promo.apply_to === "category" && promo.category_id === categoryId) {
          maxDiscount = Math.max(maxDiscount, promo.discount_percent);
        } else if (promo.apply_to === "products") {
          const inPromo = db.prepare("SELECT 1 FROM promotion_products WHERE promotion_id = ? AND product_id = ?").get(promo.id, productId);
          if (inPromo) {
            maxDiscount = Math.max(maxDiscount, promo.discount_percent);
          }
        }
      }

      return maxDiscount;
    },
  };
}

module.exports = { createPromotionsModule };
