/**
 * Categories database module
 */
function createCategoriesModule(db) {
  const stmts = {
    list: db.prepare("SELECT * FROM categories ORDER BY sort_order ASC, name COLLATE NOCASE ASC"),
    getById: db.prepare("SELECT * FROM categories WHERE id = ? LIMIT 1"),
    insert: db.prepare("INSERT INTO categories (name, color, icon, sort_order) VALUES (@name, @color, @icon, @sort_order)"),
    update: db.prepare("UPDATE categories SET name=@name, color=@color, icon=@icon, sort_order=@sort_order WHERE id=@id"),
    delete: db.prepare("DELETE FROM categories WHERE id = ?"),
    removeFromProducts: db.prepare("UPDATE products SET category_id = NULL WHERE category_id = ?"),
    countProducts: db.prepare("SELECT COUNT(*) as cnt FROM products WHERE category_id = ? AND COALESCE(is_archived, 0) = 0"),
  };

  return {
    listCategories() {
      return stmts.list.all().map((c) => ({
        ...c,
        productCount: stmts.countProducts.get(c.id)?.cnt || 0,
      }));
    },
    getCategoryById(id) {
      return stmts.getById.get(Number(id)) || null;
    },
    createCategory(name, color = "#003366", icon = "Package") {
      if (!name || !name.trim()) throw new Error("Kategoriya nomi kiritilmagan");
      const maxOrder = db.prepare("SELECT MAX(sort_order) as m FROM categories").get();
      const result = stmts.insert.run({
        name: name.trim(), color, icon, sort_order: (maxOrder?.m || 0) + 1,
      });
      return stmts.getById.get(result.lastInsertRowid);
    },
    updateCategory(id, name, color, icon, sortOrder) {
      const existing = stmts.getById.get(Number(id));
      if (!existing) throw new Error("Kategoriya topilmadi");
      stmts.update.run({
        id: Number(id),
        name: (name || existing.name).trim(),
        color: color || existing.color,
        icon: icon || existing.icon,
        sort_order: sortOrder !== undefined ? sortOrder : existing.sort_order,
      });
      return stmts.getById.get(Number(id));
    },
    deleteCategory(id) {
      const existing = stmts.getById.get(Number(id));
      if (!existing) throw new Error("Kategoriya topilmadi");
      stmts.removeFromProducts.run(Number(id));
      stmts.delete.run(Number(id));
      return { success: true };
    },
  };
}

module.exports = { createCategoriesModule };
