-- Migration 154: Rescale XP & Campus Coins (CC) Store Catalog
-- 1. Ensure wallets table has proper balance constraint
-- 2. Upsert standard 6-Tier CC Store items into public.rewards

INSERT INTO public.rewards (title, description, cost, stock, image_url)
VALUES
  ('Event Sticker Pack', 'Cool vinyl stickers for laptop & notebooks (Tier 1)', 15, 100, null),
  ('Keychain / Badge Pin', 'Branded metal badge pin or acrylic keychain (Tier 1)', 25, 100, null),
  ('Bookmark Set', 'Set of 3 premium inspirational bookmarks (Tier 1)', 25, 100, null),
  ('Canteen Voucher (₹100)', 'Redeemable for snacks at campus canteen (Tier 2)', 90, 50, null),
  ('Notebook / Diary', 'Hardcover branded college journal (Tier 2)', 90, 50, null),
  ('Branded Coffee Mug', 'Ceramic mug with CampusDex artwork (Tier 2)', 110, 40, null),
  ('Priority Event Pass', 'Skip-the-line check-in & guaranteed front row seating (Perk)', 200, 30, null),
  ('Campus Tote Bag', 'Eco-friendly canvas tote bag (Tier 3)', 150, 40, null),
  ('Stainless Water Bottle', 'Insulated 750ml stainless steel bottle (Tier 3)', 180, 30, null),
  ('Club / Event T-Shirt', 'High-quality cotton branded tee (Tier 3)', 220, 30, null),
  ('Pendrive (32GB USB 3.0)', 'Fast USB 3.0 flash drive for docs & media (Tier 4)', 300, 20, null),
  ('Pendrive (64GB USB 3.0)', 'High-capacity flash storage (Tier 4)', 400, 15, null),
  ('Campus Backpack', 'Padded laptop compartment backpack (Tier 4)', 550, 10, null),
  ('Wireless Earphones', 'TWS Bluetooth earbuds with charging case (Tier 5)', 650, 8, null),
  ('Power Bank (10,000 mAh)', 'Dual port fast-charging battery bank (Tier 5)', 700, 8, null),
  ('Campus Hoodie / Jacket', 'Premium fleece embroidered hoodie (Tier 5)', 750, 5, null),
  ('Bluetooth Speaker', 'Portable wireless stereo speaker (Tier 6)', 1000, 3, null),
  ('Amazon Gift Card (₹500)', 'Digital Amazon shopping voucher (Tier 6)', 1000, 5, null),
  ('Budget Smartwatch', 'Fitness tracker with heart-rate & display (Tier 6)', 1200, 2, null)
ON CONFLICT (id) DO NOTHING;
