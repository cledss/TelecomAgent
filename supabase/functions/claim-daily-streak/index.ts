import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const MYCOWS_URL = Deno.env.get("MYCOWS_SUPABASE_URL");
const MYCOWS_ANON_KEY = Deno.env.get("MYCOWS_SUPABASE_ANON_KEY");
const BJORN_AGENT_JWT = Deno.env.get("BJORN_AGENT_JWT");
const BJORN_E164 = Deno.env.get("BJORN_E164");
const PRINCIPAL_E164 = Deno.env.get("PRINCIPAL_E164");

type ClaimOutcome =
  | "streak_claimed"
  | "streak_already_claimed"
  | "delegation_missing"
  | "verification_failed"
  | "error";

interface ClaimResult {
  outcome: ClaimOutcome;
  message: string;
  execution_id?: string;
  claimed_at?: string;
}

interface DailyReport {
  agent: string;
  principal: string;
  triggered_at: string;
  outcome: ClaimOutcome;
  message: string;
  execution_id?: string;
  claimed_at?: string;
}

async function claimDailyStreak(): Promise<ClaimResult> {
  if (!MYCOWS_URL || !BJORN_AGENT_JWT) {
    return {
      outcome: "error",
      message: "Missing required environment variables: MYCOWS_SUPABASE_URL or BJORN_AGENT_JWT",
    };
  }

  const response = await fetch(
    `${MYCOWS_URL}/functions/v1/claim-daily-streak-agent`,
    {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${BJORN_AGENT_JWT}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        outcome_key: "secure_daily_streak",
        delegate_e164: BJORN_E164,
        principal_e164: PRINCIPAL_E164,
      }),
    }
  );

  if (!response.ok) {
    const text = await response.text().catch(() => "no body");
    return {
      outcome: "error",
      message: `MyCows returned HTTP ${response.status}: ${text}`,
    };
  }

  const data = await response.json();

  const outcomeMap: Record<string, ClaimOutcome> = {
    "Dagens streak är säkrad.": "streak_claimed",
    "Dagens streak var redan säkrad.": "streak_already_claimed",
    "Jag försökte säkra streaken, men MyCows kunde inte verifiera resultatet.":
      "verification_failed",
  };

  const outcome: ClaimOutcome =
    outcomeMap[data.message] ??
    (data.status === "delegation_missing" ? "delegation_missing" : "error");

  return {
    outcome,
    message: data.message ?? "Unknown response from MyCows",
    execution_id: data.execution_id,
    claimed_at: data.claimed_at,
  };
}

Deno.serve(async (_req) => {
  const triggeredAt = new Date().toISOString();

  const result = await claimDailyStreak();

  const report: DailyReport = {
    agent: BJORN_E164 ?? "unknown",
    principal: PRINCIPAL_E164 ?? "unknown",
    triggered_at: triggeredAt,
    ...result,
  };

  const httpStatus =
    result.outcome === "error"
      ? 500
      : result.outcome === "delegation_missing"
        ? 403
        : 200;

  return new Response(JSON.stringify(report, null, 2), {
    status: httpStatus,
    headers: { "Content-Type": "application/json" },
  });
});
