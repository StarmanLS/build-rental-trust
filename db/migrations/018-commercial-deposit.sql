-- Shops, offices and warehouses often need a larger deposit. This only allows one more plan. No saved deposit changes.
ALTER TABLE deposits DROP CONSTRAINT deposits_plan_check;
ALTER TABLE deposits ADD CONSTRAINT deposits_plan_check CHECK(plan IN ('1+1','2+0.5','3+1'));
