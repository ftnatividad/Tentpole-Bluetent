-- Owner menu update (2026-12): beverages become three option groups (Shake, Smoothie, Coffee),
-- seven new drinks, and Chicken Mac/Fries renamed to Chick n' Mac/Fries.
-- Data-only. Runs only on a database that already holds the seeded menu; on an empty database it does
-- nothing and the seed (scripts/seed/menu-structure.ts) builds the same structure. Safe to re-run.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM variant WHERE product_id = 'BV001') THEN
    RETURN;
  END IF;

  INSERT INTO menu_item (id, name, category_id, sort_order, active) VALUES
    ('shake', 'Shake', 'beverages', 14, true),
    ('smoothie', 'Smoothie', 'beverages', 15, true),
    ('coffee', 'Coffee', 'beverages', 16, true)
  ON CONFLICT (id) DO NOTHING;

  -- Existing drinks move under their group, the flavour/drink becomes the option label.
  UPDATE variant v SET menu_item_id = x.item, option_label = x.opt, sort_order = x.ord
  FROM (VALUES
    ('BV001', 'shake', 'Strawberry', 1), ('BV003', 'shake', 'Mango', 2), ('BV005', 'shake', 'Banana', 3),
    ('BV007', 'shake', 'Melon', 4), ('BV009', 'shake', 'Avocado', 5), ('BV011', 'shake', 'Guyabano', 6),
    ('BV002', 'smoothie', 'Strawberry', 1), ('BV004', 'smoothie', 'Mango', 2), ('BV006', 'smoothie', 'Banana', 3),
    ('BV008', 'smoothie', 'Melon', 4), ('BV010', 'smoothie', 'Avocado', 5), ('BV012', 'smoothie', 'Guyabano', 6),
    ('BV013', 'coffee', 'Vietnamese Iced Coffee', 1), ('BV014', 'coffee', 'Iced Spanish Latte', 2),
    ('BV015', 'coffee', '16oz Americano', 3), ('BV016', 'coffee', '8oz Americano', 4)
  ) AS x(pid, item, opt, ord)
  WHERE v.product_id = x.pid;

  -- New drinks. Smoothies cost the same as the other smoothies; the new coffees have no Grab price yet (Store-only).
  INSERT INTO variant (product_id, menu_item_id, option_label, display_name, sort_order, active, grab_available) VALUES
    ('BV017', 'smoothie', 'Lemon and Mint', 'Lemon and Mint Smoothie', 7, true, true),
    ('BV018', 'smoothie', 'Strawberry Lemon Mint', 'Strawberry Lemon Mint Smoothie', 8, true, true),
    ('BV019', 'smoothie', 'Mango Lemon Mint', 'Mango Lemon Mint Smoothie', 9, true, true),
    ('BV020', 'coffee', 'Mocha Latte', 'Mocha Latte', 5, true, false),
    ('BV021', 'coffee', 'Choco Banana', 'Choco Banana', 6, true, false),
    ('BV022', 'coffee', 'Banana Frappe', 'Banana Frappe', 7, true, false),
    ('BV023', 'coffee', 'Avocado Frappe', 'Avocado Frappe', 8, true, false)
  ON CONFLICT (product_id) DO NOTHING;

  INSERT INTO variant_price (variant_id, channel, price_cents, effective_from) VALUES
    ('BV017', 'store', 7000, '2026-09-19T16:00:00Z'), ('BV017', 'grab', 9000, '2026-09-19T16:00:00Z'),
    ('BV018', 'store', 7000, '2026-09-19T16:00:00Z'), ('BV018', 'grab', 9000, '2026-09-19T16:00:00Z'),
    ('BV019', 'store', 7000, '2026-09-19T16:00:00Z'), ('BV019', 'grab', 9000, '2026-09-19T16:00:00Z'),
    ('BV020', 'store', 10000, '2026-09-19T16:00:00Z'),
    ('BV021', 'store', 12000, '2026-09-19T16:00:00Z'),
    ('BV022', 'store', 12000, '2026-09-19T16:00:00Z'),
    ('BV023', 'store', 12000, '2026-09-19T16:00:00Z')
  ON CONFLICT (variant_id, channel, effective_from) DO NOTHING;

  -- The old one-drink-per-tile items are now empty: remove them.
  DELETE FROM menu_item m
  WHERE m.category_id = 'beverages'
    AND m.id NOT IN ('shake', 'smoothie', 'coffee')
    AND NOT EXISTS (SELECT 1 FROM variant v WHERE v.menu_item_id = m.id);

  -- Renames (old names stay as aliases for the Kyte history import).
  UPDATE menu_item SET name = 'Chick n'' Mac' WHERE id = 'chicken-mac';
  UPDATE menu_item SET name = 'Chick n'' Fries' WHERE id = 'chicken-fries';
  UPDATE variant SET display_name = 'Chick n'' Mac' WHERE product_id = 'BB005';
  UPDATE variant SET display_name = 'Double Chick n'' Mac' WHERE product_id = 'BB006';
  UPDATE variant SET display_name = 'Chick n'' Fries' WHERE product_id = 'BB007';
  UPDATE variant SET display_name = 'Double Chick n'' Fries' WHERE product_id = 'BB008';
END $$;
