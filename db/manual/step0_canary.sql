-- =====================================================================
--  STEP 0 - CANARY.  Run this FIRST, on its own.
--  It creates a tiny marker table. If it appears in your project, you are
--  in the RIGHT project and the editor really does work.
-- =====================================================================

create table if not exists public._gp_check_2026 (id int);
insert into public._gp_check_2026 (id) values (1);

-- You should see "Success. No rows returned."
