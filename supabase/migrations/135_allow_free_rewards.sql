-- Allow rewards to be free (cost >= 0)
ALTER TABLE rewards DROP CONSTRAINT IF EXISTS rewards_cost_check;
ALTER TABLE rewards ADD CONSTRAINT rewards_cost_check CHECK (cost >= 0);
