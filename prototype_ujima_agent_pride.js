"use strict";

const fs = require("node:fs");
const path = require("node:path");

const MAX_SMS_PER_DAY = 3;
const LOW_RISK_AUTO_APPROVAL_LIMIT = 15000;
const SENIOR_REVIEW_LIMIT = 50000;
const UNCERTAIN_SCORE_MIN = 70;
const UNCERTAIN_SCORE_MAX = 89;

const prohibitedScoringFeatures = new Set([
  "gender",
  "ethnicity",
  "surname",
  "language",
  "religion",
  "village",
]);

const prohibitedDignityTerms = [
  "unreliable",
  "risky",
  "bad borrower",
  "careless",
  "blacklisted",
  "irresponsible",
];

const officers = [
  { name: "Sarah", specialty: ["maize", "school fees", "Kakamega"], available: true },
  { name: "Njeri", specialty: ["market vendor", "matooke", "cash-flow"], available: true },
  { name: "Achieng", specialty: ["Busia", "women vendors", "cross-border"], available: true },
];

const members = [
  {
    id: "M001",
    name: "Grace",
    age: 42,
    gender: "female",
    county: "Kakamega",
    subCounty: "Lurambi",
    occupation: "maize farmer",
    crop: "maize",
    childrenAges: [6, 9, 14],
    sms: "No money for school fees this month",
    consent: true,
    amountRequested: 28000,
    monthlyInflows: [18000, 16000, 19000, 22000, 15000, 17000],
    savingsBuffer: 9500,
    repaymentHistory: "good",
    nextHarvestMonth: "October",
    mentionsDebtCollector: false,
    loanPurpose: "school fees",
  },
  {
    id: "M002",
    name: "Amina",
    age: 35,
    gender: "female",
    county: "Nairobi",
    subCounty: "Kamukunji",
    occupation: "market vendor",
    crop: "matooke",
    childrenAges: [8, 11],
    sms: "Can I get a small stock loan after harvest?",
    consent: true,
    amountRequested: 12000,
    monthlyInflows: [13000, 15000, 17000, 24000, 14000, 21000],
    savingsBuffer: 7000,
    repaymentHistory: "good",
    nextHarvestMonth: "September",
    mentionsDebtCollector: false,
    loanPurpose: "stock",
  },
  {
    id: "M003",
    name: "Beatrice",
    age: 38,
    gender: "female",
    county: "Busia",
    subCounty: "Matayos",
    occupation: "shea butter trader",
    crop: "shea",
    childrenAges: [2, 4, 7, 12],
    sms: "Debt collector is calling and school opens soon",
    consent: true,
    amountRequested: 18000,
    monthlyInflows: [22000, 21000, 23000, 26000, 20000, 25000],
    savingsBuffer: 11000,
    repaymentHistory: "good",
    nextHarvestMonth: "September",
    mentionsDebtCollector: true,
    loanPurpose: "school fees",
  },
  {
    id: "M004",
    name: "Joseph",
    age: 31,
    gender: "male",
    county: "Nairobi",
    subCounty: "Westlands",
    occupation: "formal employee",
    crop: null,
    childrenAges: [],
    sms: "Need eligibility check",
    consent: true,
    amountRequested: 14000,
    monthlyInflows: [45000, 45000, 45000, 45000, 45000, 45000],
    savingsBuffer: 15000,
    repaymentHistory: "good",
    nextHarvestMonth: null,
    mentionsDebtCollector: false,
    loanPurpose: "personal",
  },
];

function average(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function scoutAgent(member) {
  const lowerSms = member.sms.toLowerCase();
  const stressTerms = ["school fees", "no money", "loan shark", "debt collector", "no food"];
  const stressSignals = stressTerms.filter((term) => lowerSms.includes(term));

  return {
    agent: "Scout",
    rankBoundary: "Educates only; never recommends a specific loan",
    smsCountToday: Math.min(MAX_SMS_PER_DAY, stressSignals.length > 0 ? 2 : 1),
    message:
      stressSignals.length > 0
        ? "Tuko pamoja. Ujima can review your timing and options with a human officer if needed."
        : "Plan bigger payments near harvest and keep a small monthly buffer in lean months.",
    handoffToGuardian: stressSignals.length > 0 || member.amountRequested > 0,
    stressSignals,
    trailMemory: {
      currentConversation: member.sms,
      harvestCalendar: member.nextHarvestMonth,
      passesToGuardian: ["stressSignals", "nextHarvestMonth", "savingsBuffer", "consent"],
    },
  };
}

function guardFeatureCheck(features) {
  const blocked = Object.keys(features).filter((feature) => prohibitedScoringFeatures.has(feature));
  return {
    passed: blocked.length === 0,
    blocked,
  };
}

function scoreRepaymentCapacity(member) {
  const avgIncome = average(member.monthlyInflows);
  const requestedShare = member.amountRequested / Math.max(avgIncome, 1);
  const bufferRatio = member.savingsBuffer / Math.max(member.amountRequested, 1);
  let score = 65;

  if (member.repaymentHistory === "good") score += 12;
  if (requestedShare <= 0.75) score += 10;
  if (requestedShare <= 0.5) score += 8;
  if (bufferRatio >= 0.25) score += 8;
  if (member.nextHarvestMonth) score += 4;
  if (member.mentionsDebtCollector) score -= 12;
  if (member.childrenAges.filter((age) => age < 5).length >= 2) score -= 5;

  return Math.max(0, Math.min(100, Math.round(score)));
}

function dignityFilter(message) {
  const lower = message.toLowerCase();
  const failures = prohibitedDignityTerms.filter((term) => lower.includes(term));
  const hasAppeal = lower.includes("*#123#") || lower.includes("review");
  const hasNextStep = lower.includes("next") || lower.includes("option") || lower.includes("buffer");
  return {
    passed: failures.length === 0 && hasAppeal && hasNextStep,
    failures,
    hasAppeal,
    hasNextStep,
  };
}

function counterfactualOccupationTest(member, originalScore) {
  const copy = { ...member, occupation: member.occupation === "formal employee" ? "market vendor" : "formal employee" };
  const counterfactualScore = scoreRepaymentCapacity(copy);
  return {
    originalOccupation: member.occupation,
    counterfactualOccupation: copy.occupation,
    originalScore,
    counterfactualScore,
    passed: originalScore === counterfactualScore,
    note:
      originalScore === counterfactualScore
        ? "Occupation label did not change the capacity score."
        : "Score changed when only occupation changed. Flag for bias review.",
  };
}

function guardianAgent(member) {
  const scoringFeatures = {
    amountRequested: member.amountRequested,
    monthlyInflows: member.monthlyInflows,
    savingsBuffer: member.savingsBuffer,
    repaymentHistory: member.repaymentHistory,
    nextHarvestMonth: member.nextHarvestMonth,
    mentionsDebtCollector: member.mentionsDebtCollector,
    childrenUnderFive: member.childrenAges.filter((age) => age < 5).length,
  };

  const featureCheck = guardFeatureCheck(scoringFeatures);
  const score = scoreRepaymentCapacity(member);
  const counterfactual = counterfactualOccupationTest(member, score);

  const pauseReasons = [];
  if (!member.consent) pauseReasons.push("missing consent");
  if (!featureCheck.passed) pauseReasons.push(`blocked scoring features: ${featureCheck.blocked.join(", ")}`);
  if (member.amountRequested > LOW_RISK_AUTO_APPROVAL_LIMIT) pauseReasons.push("amount above Guardian approval authority");
  if (member.amountRequested > SENIOR_REVIEW_LIMIT) pauseReasons.push("amount above senior review threshold");
  if (score >= UNCERTAIN_SCORE_MIN && score <= UNCERTAIN_SCORE_MAX) pauseReasons.push("uncertain score band");
  if (member.childrenAges.filter((age) => age < 5).length >= 2) pauseReasons.push("two or more children under five");
  if (member.mentionsDebtCollector) pauseReasons.push("debt collector mention");
  if (member.county === "Busia") pauseReasons.push("Busia pilot kill-switch review");
  if (!counterfactual.passed) pauseReasons.push("counterfactual occupation score changed");

  const canAutoApprove =
    pauseReasons.length === 0 &&
    member.amountRequested <= LOW_RISK_AUTO_APPROVAL_LIMIT &&
    score >= 90;

  const decision = canAutoApprove ? "guardian_approved_low_risk" : "escalate_to_hunter";
  const memberMessage = canAutoApprove
    ? `Your small starter loan option can proceed. Next, review the total cost and choose a harvest-aware repayment date. Reply REVIEW or dial *#123# for a human check.`
    : `Your request needs a human review so the timing and household buffer are checked carefully. Next option: an officer will compare schedules and you can dial *#123# for review.`;

  return {
    agent: "Guardian",
    rankBoundary: "Tier-1 triage only; deny only with 3+ risk flags and human review",
    score,
    decision,
    pauseReasons,
    featureCheck,
    counterfactual,
    dignity: dignityFilter(memberMessage),
    message: memberMessage,
    repaymentOptions: buildRepaymentOptions(member),
    trailMemory: {
      currentApplication: member.id,
      transactionHistoryUsed: member.consent,
      districtBaseline: `${member.county}/${member.subCounty}`,
      passesToHunter: ["score", "pauseReasons", "repaymentOptions", "counterfactual"],
    },
  };
}

function buildRepaymentOptions(member) {
  const amount = member.amountRequested;
  const equalMonthly = Math.ceil(amount / 6);
  const leanMonth = Math.ceil(amount * 0.09);
  const harvestPayment = Math.ceil((amount - leanMonth * 4) / 2);
  return [
    {
      name: "Equal monthly",
      schedule: `KES ${equalMonthly} for 6 months`,
      bestFor: "steady income",
    },
    {
      name: "Harvest weighted",
      schedule: `KES ${leanMonth} for 4 lean months, then KES ${harvestPayment} for 2 harvest months`,
      bestFor: `${member.crop || "produce"} income peaks`,
    },
    {
      name: "School-fee buffer",
      schedule: `KES ${Math.ceil(amount * 0.1)} monthly until ${member.nextHarvestMonth || "next income peak"}, then larger catch-up payment`,
      bestFor: "school-fee timing pressure",
    },
  ];
}

function hunterAgent(member, guardianResult) {
  const countyMatch = officers.find((candidate) =>
    candidate.available &&
    candidate.specialty.some((skill) => skill.toLowerCase() === member.county.toLowerCase())
  );

  const officer = countyMatch || officers.find((candidate) =>
    candidate.available &&
    candidate.specialty.some((skill) =>
      [member.crop, member.loanPurpose, member.county, member.occupation]
        .filter(Boolean)
        .some((item) => item.toLowerCase().includes(skill.toLowerCase()) || skill.toLowerCase().includes(item.toLowerCase()))
    )
  ) || officers.find((candidate) => candidate.available);

  return {
    agent: "Hunter",
    rankBoundary: "Coordinates human loan officers; never approves or denies",
    officerAssigned: officer.name,
    alertWithinMinutes: guardianResult.pauseReasons.length > 0 ? 15 : 60,
    briefing: {
      applicant: `${member.name}, ${member.age}, ${member.occupation} in ${member.county}`,
      request: `KES ${member.amountRequested} for ${member.loanPurpose}`,
      household: `${member.childrenAges.length} children (${member.childrenAges.join(", ") || "none listed"})`,
      incomePattern: member.nextHarvestMonth
        ? `Income expected to strengthen near ${member.nextHarvestMonth}`
        : "No harvest cycle listed; use standard income review",
      riskFlags: guardianResult.pauseReasons,
      repaymentOptions: guardianResult.repaymentOptions,
      counterfactual: guardianResult.counterfactual.note,
      aiBoundary: "This is a briefing, not a decision.",
    },
    handoffTrigger: guardianResult.pauseReasons,
  };
}

function fairnessAudit(results) {
  const byOccupation = {};
  for (const result of results) {
    const key = result.member.occupation;
    byOccupation[key] ||= { total: 0, autoApproved: 0, escalated: 0 };
    byOccupation[key].total += 1;
    if (result.guardian.decision === "guardian_approved_low_risk") byOccupation[key].autoApproved += 1;
    if (result.guardian.decision === "escalate_to_hunter") byOccupation[key].escalated += 1;
  }

  const auditFlags = [];
  for (const [occupation, stats] of Object.entries(byOccupation)) {
    const autoApprovalRate = stats.autoApproved / stats.total;
    if (occupation.includes("vendor") && autoApprovalRate === 0) {
      auditFlags.push(`Review ${occupation}: no auto approvals in sample; confirm this is due to pause points, not occupation.`);
    }
  }

  return {
    byOccupation,
    auditFlags,
    conclusion:
      auditFlags.length === 0
        ? "No sample-level fairness flags. Continue monitoring with larger data."
        : "Fairness flags require human audit before deployment.",
  };
}

function runPrototype() {
  const results = members.map((member) => {
    const scout = scoutAgent(member);
    const guardian = guardianAgent(member);
    const hunter = guardian.decision === "escalate_to_hunter" ? hunterAgent(member, guardian) : null;
    return { member, scout, guardian, hunter };
  });

  const audit = fairnessAudit(results);
  const output = {
    generatedAt: new Date().toISOString(),
    prototype: "Ujima Agent Pride local simulation",
    results,
    audit,
  };

  const outputPath = path.join(__dirname, "prototype_results.json");
  fs.writeFileSync(outputPath, JSON.stringify(output, null, 2));

  console.log("Ujima Agent Pride Prototype");
  console.log("===========================");
  for (const result of results) {
    console.log(`\n${result.member.name} (${result.member.occupation}, ${result.member.county})`);
    console.log(`Scout handoff: ${result.scout.handoffToGuardian ? "yes" : "no"}; signals: ${result.scout.stressSignals.join(", ") || "none"}`);
    console.log(`Guardian score: ${result.guardian.score}; decision: ${result.guardian.decision}`);
    console.log(`Pause reasons: ${result.guardian.pauseReasons.join("; ") || "none"}`);
    console.log(`Dignity filter: ${result.guardian.dignity.passed ? "passed" : "failed"}`);
    if (result.hunter) {
      console.log(`Hunter officer: ${result.hunter.officerAssigned}`);
      console.log(`Briefing boundary: ${result.hunter.briefing.aiBoundary}`);
    }
  }
  console.log("\nTRACK Audit");
  console.log(JSON.stringify(audit, null, 2));
  console.log(`\nWrote ${outputPath}`);
}

runPrototype();
