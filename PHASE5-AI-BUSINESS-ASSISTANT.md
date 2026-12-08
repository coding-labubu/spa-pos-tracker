# SpaTally Phase 5 — AI Business Assistant

## Included
- First-class owner navigation item: AI Business Assistant.
- Premium plan gate and owner-only access, consistent with existing premium tools.
- Read-only 7-day and 30-day business summaries from the current merchant ledger.
- Revenue calculated through the existing `computeRevenueBreakdown()` and existing merchant revenue rules.
- Comparison against the immediately preceding equal-length period.
- Recorded order count, tips (separate), recorded expenses (separate), top services, therapist revenue, identified/repeat customer counts, appointment cancellations and no-show status counts.
- Explainable heuristic insight cards for trend changes, no completed orders, cancellations/no-shows, repeat-client linkage, and top service.
- No automatic write actions, payment changes, appointment changes, customer messaging, or external data transmission.

## Important limitation
This release is a local, deterministic analytics/heuristics assistant, not a connected generative AI model. It does not understand free-form questions or call an LLM. A later AI agent stage would require an explicitly configured secure backend, permission-scoped tools, audit logs, and data-minimization controls.

## Data interpretation
- Revenue uses the existing `computeRevenueBreakdown()` and merchant-configured gift card/coupon accounting rules.
- Tips and recorded expenses are displayed separately.
- This does not calculate full net profit, payroll liability, tax, cash flow, or true therapist utilization.
- Top therapist revenue is derived from order records and may include the existing order allocation rules.
- Repeat customers are counted only where order records contain member ID or member name; incomplete customer linkage can undercount.
- Appointment cancellation/no-show counts rely on explicit status text present in the stored appointment records.
- All date windows use the store's configured `todayStr()` date.

## Compatibility
No Firestore collection, document path, rules, Cloud Function, payment record, appointment schema, or employee record was migrated or renamed.

## Validation
- Existing tests plus `tools/test-ai-manager.mjs`.
- All app `.mjs` assets pass `node --check`.
- No live Firebase, Square, or browser visual end-to-end test performed.
