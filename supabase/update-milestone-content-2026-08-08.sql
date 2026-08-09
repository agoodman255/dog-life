-- Syncs two milestones' content with src/data.ts after the 2026-08-08 puppy-week
-- session (see BACKLOG.md item 12 for the analytics half of that session — this file
-- is only the milestone-content half).
--
-- Why this exists at all: `milestones` rows already living in production were
-- seeded before this change, so editing src/data.ts's seed array has zero effect on
-- them — the app reads live rows from Supabase, not the seed file, once a backend is
-- configured. Nothing else from that session needs a database change: the new "nap"
-- Quick Log kind uses the existing unconstrained `item_logs.quick_log_kind text`
-- column (no enum to extend), and everything else (readiness trend, notification
-- click-through, health history) is computed client-side from data that already
-- exists. This is the one real piece of data-compatibility work that session left.
--
-- Both blocks are pure `jsonb` field-level edits — they touch only the specific key
-- being changed and leave every other key on every other step alone, so no dog's
-- already-logged `sessionsByDog` progress is at risk. Both are idempotent: running
-- this twice (or against a database that already has the new content) is a no-op,
-- not an error.
--
-- NOTHING HERE RUNS BY DEFAULT. Read it, then run it yourself.

-- ===========================================================================
-- 0. Read-only check — confirms these two rows still have the *old* content
--    before you touch anything. Re-run after to confirm the update took.
-- ===========================================================================
select
  id,
  jsonb_array_length(steps) as step_count,
  steps -> -1 ->> 'title' as last_step_title,
  (select step ->> 'successCriteria' from jsonb_array_elements(steps) as step where step ->> 'title' = 'Real-world proofing') as leave_it_proofing_text
from milestones
where id in ('leave-it', 'no-jumping');

-- ===========================================================================
-- 1. leave-it — name the yard mulch/sticks explicitly in the real-world-proofing
--    step's success criteria, instead of leaving it implicit under "sidewalk
--    items, leaves, or trash." Only that one string changes.
-- ===========================================================================
update milestones
set steps = (
  select jsonb_agg(
    case
      when step ->> 'title' = 'Real-world proofing'
        then step || jsonb_build_object(
          'successCriteria',
          'Passes low-value sidewalk items, leaves, or trash on a walk, and yard mulch/sticks specifically (hard)'
        )
      else step
    end
  )
  from jsonb_array_elements(steps) as step
)
where id = 'leave-it'
  and exists (
    select 1 from jsonb_array_elements(steps) as step
    where step ->> 'title' = 'Real-world proofing'
      and step ->> 'successCriteria' <> 'Passes low-value sidewalk items, leaves, or trash on a walk, and yard mulch/sticks specifically (hard)'
  );

-- ===========================================================================
-- 2. no-jumping — add a 4th step, "Proof at floor level," for the specific
--    trigger Andrew flagged (jumping/face-biting when a handler is sitting or
--    lying on the ground). Purely additive — appends to the existing steps
--    array, guarded so it only inserts once.
-- ===========================================================================
update milestones
set steps = steps || jsonb_build_array(
  jsonb_build_object(
    'title', 'Proof at floor level',
    'successCriteria',
    'Stays settled, no jumping or face contact, when the handler sits or lies down on the ground nearby — reward calm four-on-the-floor approaches, remove all attention the instant paws or teeth land',
    'sessionsRequired', 4,
    'sessionsByDog', '{}'::jsonb
  )
)
where id = 'no-jumping'
  and not exists (
    select 1 from jsonb_array_elements(steps) as step
    where step ->> 'title' = 'Proof at floor level'
  );
