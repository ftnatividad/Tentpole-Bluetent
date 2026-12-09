-- Owner (2026-12): Grab prices for the four new coffee drinks, which were Store-only until now.
-- Data-only; does nothing on an empty database (the seed has the same prices). Safe to re-run.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM variant WHERE product_id = 'BV020') THEN
    RETURN;
  END IF;

  INSERT INTO variant_price (variant_id, channel, price_cents, effective_from) VALUES
    ('BV020', 'grab', 13000, '2026-09-19T16:00:00Z'),
    ('BV021', 'grab', 15500, '2026-09-19T16:00:00Z'),
    ('BV022', 'grab', 15500, '2026-09-19T16:00:00Z'),
    ('BV023', 'grab', 15500, '2026-09-19T16:00:00Z')
  ON CONFLICT (variant_id, channel, effective_from) DO NOTHING;

  UPDATE variant SET grab_available = true WHERE product_id IN ('BV020', 'BV021', 'BV022', 'BV023');
END $$;
