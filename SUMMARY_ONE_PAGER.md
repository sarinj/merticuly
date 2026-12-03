# Meticuly MES assignment summary

## 1. Requirements

Meticuly MES tracks manufacturing orders for four personalized implant categories through five shop-floor stages, from CAD design to UDI labelling and dispatch. Operators need to see which stations are occupied, which orders are queued or overdue, and where available stock limits work. The inventory view tracks titanium powder, PEEK filament, autoclave sterile packs, and sterile UDI kits. The demo contains twelve orders, including nine active orders and three dispatches, and uses anonymized case references.

## 2. Functional specification

Each order starts in the CAD queue. Urgent orders precede standard orders, and orders of the same priority queue by arrival time. Intake compares the five-step recipe estimate with available resources and allows submission when a later step shows a shortfall. Starting a step requires an idle station and sufficient unreserved physical stock when a recipe calls for it. CAD and quality inspection require station capacity alone. The system records exactly what it reserved.

Completion reconciles the reservation against the operator's verified actual quantities. The system releases the reservation, posts one ledger entry per lot used, and queues the next step. At step five, it generates a UDI and records dispatch. A quality hold retains the assigned station and inventory reservations. Resuming keeps both assignments. Sending the order to an earlier stage releases the held step's reservation, retains earlier consumption records, and opens a new attempt at the selected stage. Receiving increases stock for a recorded lot. Stock adjustments capture a lot count correction and preserve active reservations. Both appear alongside consumption in the Stock Movement Ledger.

## 3. Software design

Next.js App Router Server Components prefetch with native `fetch` and hydrate TanStack Query. Axios handles browser requests, and successful mutations refresh affected MES data. TanStack Table renders the dashboard orders, directory, resource breakdown, and Stock Movement Ledger. React Hook Form and Zod validate action forms, and Django REST Framework validates incoming requests.

Django services use atomic transactions and `select_for_update()` to serialize competing claims on stations and resources. PostgreSQL 16 stores decimal quantities, enforces capacity and uniqueness constraints, and keeps state changes and ledger writes in the same transaction. The dashboard, pipeline, directory, and inventory views read this shared state.

## 4. Simplified user manual

1. Select **New Manufacturing Order**, supply the case reference and delivery details, and review the feasibility estimate.
2. Open the order from the pipeline or directory. Select your operator in the sidebar, choose an available station, and start work.
3. Enter actual quantities, verify the step and its material lot when present, then advance or dispatch.
4. If a defect needs review, place the order on hold. A quality operator can resume work or send the order to an earlier step with rework instructions.
5. In **Resource & Inventory**, receive new stock or adjust an existing lot count. Search the movement ledger or open the order drawer to inspect traceability.

## 5. Software and AI usage

The prototype provides the manufacturing workflow, its inventory and traceability views, an idempotent demo seed, and PostgreSQL tests for reservation, contention, reconciliation, rework, and dispatch. OpenAI Codex implemented the application from the assignment specification and checked its behavior. The Figma Rust MCP supplied the design frames and original shared interface icons.
