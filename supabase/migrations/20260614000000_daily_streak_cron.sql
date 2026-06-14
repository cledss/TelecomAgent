-- Enable pg_cron and pg_net extensions (required for scheduled HTTP calls)
create extension if not exists pg_cron with schema extensions;
create extension if not exists pg_net with schema extensions;

-- Schedule daily streak claim at 06:00 UTC every day
-- The edge function URL uses the project's own Supabase URL resolved at runtime
select
  cron.schedule(
    'bjorn-claim-daily-streak',
    '0 6 * * *',
    $$
    select
      net.http_post(
        url := current_setting('app.supabase_url') || '/functions/v1/claim-daily-streak',
        headers := '{"Content-Type": "application/json"}'::jsonb,
        body := '{}'::jsonb
      )
    $$
  );
