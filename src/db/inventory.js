/**
 * Inventory Check (Stock-take) database module
 */
function createInventoryModule(db) {
  const stmts = {
    listChecks: db.prepare("SELECT * FROM inventory_checks ORDER BY started_at DESC LIMIT ?"),
    getCheckById: db.prepare("SELECT * FROM inventory_checks WHERE id = ? LIMIT 1"),
    insertCheck: db.prepare("INSERT INTO inventory_checks (started_at, status, notes, checked_by) VALUES (?, 'in_progress', ?, ?)"),
    completeCheck: db.prepare("UPDATE inventory_checks SET completed_at = ?, status = 'completed' WHERE id = ?"),
    cancelCheck: db.prepare("UPDATE inventory_checks SET status = 'cancelled' WHERE id = ?"),
    insertItem: db.prepare("INSERT INTO inventory_items (check_id, product_id, expected_qty, actual_qty, difference, note) VALUES (@check_id, @product_id, @expected_qty, @actual_qty, @difference, @note)"),
    getCheckItems: db.prepare("SELECT ii.*, p.name, p.barcode, p.unit FROM inventory_items ii INNER JOIN products p ON p.id = ii.product_id WHERE ii.check_id = ? ORDER BY p.name COLLATE NOCASE ASC"),
    updateItem: db.prepare("UPDATE inventory_items SET actual_qty = ?, difference = ?, note = ? WHERE id = ?"),
    applyAdjustment: db.prepare("UPDATE products SET stock = ? WHERE id = ?"),
  };

  return {
    listInventoryChecks(limit = 20) {
      return stmts.listChecks.all(Number(limit)).map((c) => ({
        id: c.id, startedAt: c.started_at, completedAt: c.completed_at,
        status: c.status, notes: c.notes, checkedBy: c.checked_by,
      }));
    },

    startInventoryCheck(userId, notes = "") {
      const now = new Date().toISOString();
      const result = stmts.insertCheck.run(now, notes || null, userId || null);
      const checkId = result.lastInsertRowid;

      // Pre-populate with all active products
      const products = db.prepare("SELECT id, stock FROM products WHERE COALESCE(is_archived, 0) = 0").all();
      for (const p of products) {
        stmts.insertItem.run({
          check_id: checkId, product_id: p.id,
          expected_qty: p.stock, actual_qty: null, difference: null, note: null,
        });
      }

      return { id: checkId, startedAt: now, status: "in_progress", itemCount: products.length };
    },

    getInventoryCheckItems(checkId) {
      return stmts.getCheckItems.all(Number(checkId)).map((i) => ({
        id: i.id, checkId: i.check_id, productId: i.product_id,
        productName: i.name, barcode: i.barcode, unit: i.unit,
        expectedQty: i.expected_qty, actualQty: i.actual_qty,
        difference: i.difference, note: i.note,
      }));
    },

    updateInventoryItem(itemId, actualQty, note = "") {
      const item = db.prepare("SELECT * FROM inventory_items WHERE id = ?").get(Number(itemId));
      if (!item) throw new Error("Element topilmadi");
      const diff = Number(actualQty) - item.expected_qty;
      stmts.updateItem.run(Number(actualQty), diff, note || null, Number(itemId));
      return { success: true, difference: diff };
    },

    completeInventoryCheck(checkId, applyAdjustments = false) {
      const check = stmts.getCheckById.get(Number(checkId));
      if (!check) throw new Error("Tekshiruv topilmadi");
      if (check.status !== "in_progress") throw new Error("Bu tekshiruv allaqachon tugagan");

      if (applyAdjustments) {
        const items = stmts.getCheckItems.all(Number(checkId));
        const adjustItems = items.filter((i) => i.actual_qty !== null && i.difference !== 0);
        for (const item of adjustItems) {
          stmts.applyAdjustment.run(item.actual_qty, item.product_id);
        }
      }

      stmts.completeCheck.run(new Date().toISOString(), Number(checkId));
      return { success: true, adjusted: applyAdjustments };
    },

    cancelInventoryCheck(checkId) {
      stmts.cancelCheck.run(Number(checkId));
      return { success: true };
    },
  };
}

module.exports = { createInventoryModule };
