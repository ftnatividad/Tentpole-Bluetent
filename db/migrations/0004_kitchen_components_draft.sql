-- Draft kitchen counts (owner-reviewed rules, 2026-12). Owner edits them later in Admin → Kitchen.
-- Patty/Bacon scale with the stack; burger Fries scale only for Burger Fries & Bacon Burger (others: 1);
-- Box of Fries = BB001–004; Chicken Fries / Tenders / Mac follow the Chick n' Fries/Mac portions; Fillet = Chicken Sandwich.
INSERT INTO kitchen_component (id, name, sort_order) VALUES
  ('patty', 'Patty', 1), ('bacon', 'Bacon', 2), ('fries', 'Fries', 3), ('box_fries', 'Box of Fries', 4),
  ('chicken_fries', 'Chicken Fries', 5), ('tenders', 'Tenders', 6), ('mac', 'Mac', 7), ('fillet', 'Chicken Fillet', 8)
ON CONFLICT (id) DO NOTHING;
--> statement-breakpoint
WITH b AS (
  SELECT bl.variant_id, coalesce(i.name, r.name) AS ref, max(bl.multiplier) AS m
  FROM bom_line bl
  LEFT JOIN ingredient i ON i.id = bl.ingredient_id
  LEFT JOIN sub_recipe r ON r.id = bl.sub_recipe_id
  GROUP BY 1, 2
), draft AS (
  SELECT variant_id, 'patty' AS c, m AS q FROM b WHERE ref = 'Burger Patty'
  UNION ALL SELECT variant_id, 'bacon', m FROM b WHERE ref = 'Bacon'
  UNION ALL SELECT variant_id, 'fries', CASE WHEN variant_id BETWEEN 'BG001' AND 'BG008' THEN m ELSE 1 END
            FROM b WHERE ref = 'Fries' AND (variant_id LIKE 'BG%' OR variant_id = 'BB009')
  UNION ALL SELECT variant_id, 'box_fries', 1 FROM b WHERE ref = 'Fries' AND variant_id BETWEEN 'BB001' AND 'BB004'
  UNION ALL SELECT variant_id, 'chicken_fries', m FROM b WHERE ref = 'Fries' AND variant_id IN ('BB007', 'BB008')
  UNION ALL SELECT variant_id, 'tenders', m FROM b WHERE ref = 'Chicken Tenders'
  UNION ALL SELECT variant_id, 'mac', m FROM b WHERE ref = 'Elbow Macaroni'
  UNION ALL SELECT variant_id, 'fillet', 1 FROM b WHERE ref = 'Chicken Fillet'
)
INSERT INTO variant_kitchen_component (variant_id, component_id, qty)
SELECT variant_id, c, q FROM draft
ON CONFLICT (variant_id, component_id) DO NOTHING;
