// Fictional demonstration data for the terminal network prototype. NOT live telemetry.
// The simulation lives in sim/: clock, catalog, state, records, summary, engine, ui, bays, forecast, airports and history.
// This file re-exports their public API, so every page keeps importing data.js.
export { runChanged, NOW, SNAPSHOT, tm, clockMin, dayStart, grid, shiftNow, shiftSpan, dur, fmt, sgn, ago } from './sim/clock.js?v=1';
export { PRODUCTS, COMPONENTS, prod, TERMINALS, term, tank } from './sim/catalog.js?v=1';
export { TRANSFERS, flowText, moved, tankFlows, ADJ, movements, volAt, tankHistory, stock, vcf } from './sim/state.js?v=1';
export { EXCEPTIONS, SEV, equipment, RECIPES, recipeFor, bioShare, BLENDS, BLEND_STATES, SAMPLES, TRACE, SCHEDULE, scheduleFor } from './sim/records.js?v=1';
export { tsum, invTrend, caps, searchIndex, LOG, ackEx, resolveEx } from './sim/summary.js?v=1';
export { tick, HUB } from './sim/engine.js?v=1';
export { ui, icons, statKind, spark, lineChart, HATCH, networkFlow, FLOW_CSS, flowStage } from './sim/ui.js?v=1';
export { baysOf, bayDetail, gantryHourly, gantryBoard, unloadBoard, berthDetail } from './sim/bays.js?v=1';
export { RELEASE_LAG, coverProducts, demandDay, sellable, projection, stockCover, demurrage, berthOccupancy, LG_TOL, R1_TOL, billOfLading, lossGain, truckPerformance } from './sim/forecast.js?v=1';
export { AIRPORTS, hydrantDetail } from './sim/airports.js?v=1';
export { dailyHistory, networkHistory } from './sim/history.js?v=1';
export { SCENARIO_TYPES, scenarioPresets, describeEvent, runScenario } from './sim/scenario.js?v=1';
export { JOURNAL, onAction, act, receive as receiveAction, runId, describeAction, ACTION_TYPES } from './sim/actions.js?v=1';
