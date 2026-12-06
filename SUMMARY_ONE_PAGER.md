# Meticuly MES assignment summary

## Requirements

A shop-floor operator needs to create an implant order, find its current stage, advance it when a station is free, and trace the materials used. A supervisor needs one view of queued, active, held and dispatched orders. The local demo starts with twelve synthetic orders across five stages from CAD design to labelling and dispatch.

## From requirements to operating rules

**Intake estimates demand. Starting work reserves stock.** A titanium order can enter CAD while the powder for printing is short. This lets design work proceed without promising the same powder to two printers. Starting a stage requires a free station and enough unreserved stock for materials scheduled at start. Materials scheduled at completion draw from available lots when the operator confirms usage. The operator records the actual quantities by lot at completion, so the ledger can explain a difference from the estimate.

**Rework preserves prior consumption.** Powder already used in a print cannot return to inventory when QA sends the order back. The system releases the held attempt’s outstanding reservation, keeps its deductions, and opens a new attempt. Final packaging requires at least one whole UDI kit. Dispatch records the generated identifier, kit lot and operator.

## Software design

Next.js and TypeScript present the floor, directory and inventory views over a Django REST API and PostgreSQL. Step completion updates the order, lot balances and audit trail in one transaction. Database locks serialize competing station or stock claims. Visible floor and inventory views refresh every ten seconds to pick up other operators’ work. A hold release requires a credentialed reviewer with QA permission, and the audit records that reviewer.

## Simplified user manual

1. Choose **New Manufacturing Order**, enter a synthetic case reference and delivery details, and review the material estimate. The new order opens in its CAD queue.
2. Select a free station and start. At completion, confirm the physical lots and quantities used. The order queues for its next stage.
3. Put a defect on hold. A QA reviewer can authorize resuming at the same station or returning to an earlier stage.
4. At packaging, confirm the kit allocation and generate the UDI. Search the order ID in **Stock Movement Ledger** to see its consumption by lot.

## Software and AI usage

The prototype links a delivery record to its manufacturing attempts and individual material lots. OpenAI Codex assisted with implementation, review and testing. During browser review, Codex reproduced a dispatch with zero packaging kits. The revised completion rule has a regression test that checks order state, reservations and ledger entries after rejection. A Playwright journey exercises intake through dispatch. The Figma Rust MCP supplied the visual references and shared icons.
