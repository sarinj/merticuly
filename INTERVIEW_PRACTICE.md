# Manufacturing workflow interview practice

Use a fresh, synthetic demo for the exercises. Record what you personally observe, the decision you would defend, and a result you can show the interviewer. Each exercise uses a different order.

## Set up your practice run

From the repository root, run the following with ports 3000 and 8000 available. The separate Compose project gives this run its own database volume. Open the application at [localhost:3000](http://localhost:3000).

```sh
POSTGRES_PORT=55432 docker compose -p mes-practice up --build -d
```

To pause and resume this practice dataset, use `docker compose -p mes-practice stop` and `docker compose -p mes-practice start`. For another fresh run, use a new project name after stopping the previous one.

## 1. Explain why an urgent order has to wait

Open **Production Pipeline** and select `ORD-2026-083`. It needs 48 g of titanium. The seed has 45 g free and both printers are occupied. Before each action, predict whether printing can start and whether a consumption entry will appear.

| Action | Evidence to look for |
| --- | --- |
| Open the blocked order in one browser. In a second browser, receive exactly 3 g of titanium into a new lot named `LOT-PRACTICE-03`. | The original drawer drops the stock warning on its next visible refresh. Capacity still blocks the start. |
| Complete the printing step on `ORD-2026-084` using its reserved 48 g. | One printer becomes available. Completing that order consumes material previously reserved for it. |
| In the original drawer choose the free printer and start `083`. | Two lots reserve a total of 48 g. Starting the job has yet to post a consumption entry for this printing attempt. |
| Before printing, choose **Return to queue**, give the reason “Selected the wrong order,” and confirm. Check the timeline and stock, then restart `083` on the same printer. | The timeline shows who returned the order and why. The printer and all 48 g become available on return. Restarting reserves the lots again. |
| Complete `083` with its suggested quantities. In **Resource & Inventory**, search the ledger for the order. | The two printing deductions are 45 g from `LOT-TI-26119A` and 3 g from `LOT-PRACTICE-03`. The order moves to the sterilization queue. |

**Explain aloud.** Why would reserving titanium at intake delay other work? If the operator uses less than the estimate, where should the difference appear?

## 2. Prove the dispatch rule

Open `ORD-2026-076`. Record its status, its kit reservation and its current movement rows. Change the final packaging quantity to zero and try to complete it. Then try a fraction of a kit. Compare the result with completing the step using one whole kit. On success, record the generated UDI and locate the packaging lot in the ledger.

The original review of `main` observed a new UDI after zero consumption. Run the server regression against the practice project from the repository root.

```sh
docker compose -p mes-practice exec -T backend pytest -q test/adapters/http/test_packaging.py
```

Which assertions prove a rejected dispatch left stock and audit history intact? What additional evidence would you need to describe a printed label as verified? [Packaging regression tests](backend/test/adapters/http/test_packaging.py)

## 3. Explain a QA release

Open `ORD-2026-081`, read the hold reason, and locate the last printing deduction. Choose rework to an earlier stage and supply the QA credentials from the [demo instructions](README.md#use-the-demo). Check the new attempt, the named reviewer on the release event, and the earlier printing deduction. Explain why rework keeps that deduction. Compare the sidebar operator with the account that actually authorized the release.

## 4. Rehearse your own contribution

Run the [verification commands](README.md#verify). Pick one test and read its assertions. Keep short notes using the following prompts.

- **Observation.** Which order, quantity, screen or log showed the issue?
- **Decision.** What rule did you choose, and which competing need did you weigh?
- **Evidence.** Which action or test would fail if the old behavior returned?
- **Ownership.** Which part did you personally design, run, review or change? What did Codex contribute?

Use those notes to personalize the [one-page summary](SUMMARY_ONE_PAGER.md). For a two-minute demo, open with the blocked titanium order, predict the effect of receiving 3 g, and finish on the two lot deductions.

To prepare for a deeper technical question, trace a completion from the [application workflow](backend/src/application/orders.py) to the [PostgreSQL contention and rollback tests](backend/test/adapters/django/test_orders.py). Then compare their assertions with what the [browser journey](frontend/e2e/manufacturing-order.spec.ts) proves from the operator’s perspective.

## A browser test to write yourself

Extend the browser suite to cover a QA rework decision. Begin with held order `ORD-2026-081` in the isolated test stack. Note its existing printing deduction. Submit an incorrect QA password and check that the order still shows its original hold. Sign with the demo reviewer, return the order to printing, and open its timeline and stock ledger.

Your test should identify the reviewer, the new printing attempt, and the original deduction with the same quantity and lot. It should also run on its own from a fresh seed. Before writing the assertions, explain which of those facts would be missing if you only checked for a successful API response. The [hold permission tests](backend/test/adapters/http/test_hold_signoff.py) and [existing browser tests](frontend/e2e/) give you starting points.
