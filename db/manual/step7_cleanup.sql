-- =====================================================================
--  STEP 7 - remove the canary table from step 0
--  (Run this last, once steps 1-6 have worked.)
-- =====================================================================

drop table if exists public._gp_check_2026;
