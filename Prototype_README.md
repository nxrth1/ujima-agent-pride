# Prototype README: Ujima Agent Pride

## What This Prototype Shows

`prototype_ujima_agent_pride.js` is a no-dependency Node.js simulation of the Scout, Guardian, and Hunter agent ecosystem.

It demonstrates:

- RANK boundaries for each agent.
- TRAIL memory separation.
- HUNT handoff triggers.
- GUARD safety rails and dignity filter.
- TRACK-style fairness audit.
- Counterfactual occupation test.
- Human-in-the-loop routing for high-impact or uncertain cases.

## How To Run

From this folder:

```powershell
node .\prototype_ujima_agent_pride.js
```

The script prints a portfolio-ready demo summary and writes `prototype_results.json`.

## Demo Story

The sample data includes:

- Grace, a maize farmer in Kakamega requesting school-fee support.
- Amina, a market vendor with harvest-linked cash flow.
- Beatrice, a shea butter trader in Busia used as the red-team bias test.
- Joseph, a formal employee used for comparison.

The important behavior is not that AI "approves everyone." The important behavior is that the system refuses to deny based on broad occupation labels, routes sensitive cases to humans, creates counterfactual tests, and uses respectful explanations.

## How To Present It

Say:

"This local prototype simulates Option B from the capstone: a locally running agent team with RANK constraints. It uses mock data instead of live member data, so it is safe for demonstration. The flow proves that the agents can triage, escalate, generate officer briefings, run fairness checks, and preserve human accountability."
