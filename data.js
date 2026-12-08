// Fictional demonstration data for the terminal network prototype. NOT live telemetry.
// The simulation lives in sim/: clock, catalog, state, records, summary, engine, ui, bays, forecast, airports and history.
// This file re-exports their public API, so every page keeps importing data.js.
export { runChanged, NOW, SNAPSHOT, tm, clockMin, dayStart, grid, shiftNow, shiftSpan, dur, fmt, sgn, ago } from './sim/clock.js?v=2';
export { PRODUCTS, COMPONENTS, prod, TERMINALS, term, tank, GANTRY } from './sim/catalog.js?v=2';
export { TRANSFERS, flowText, moved, tankFlows, ADJ, movements, volAt, tankHistory, stock, vcf } from './sim/state.js?v=2';
export { EXCEPTIONS, SEV, equipment, RECIPES, recipeFor, bioShare, BLENDS, BLEND_STATES, SAMPLES, TRACE, SCHEDULE, scheduleFor, MAINT, maintFor } from './sim/records.js?v=2';
export { tsum, invTrend, caps, searchIndex, LOG, ackEx, resolveEx } from './sim/summary.js?v=2';
export { tick, HUB } from './sim/engine.js?v=2';
export { ui, icons, statKind, spark, lineChart, HATCH, networkFlow, FLOW_CSS, flowStage } from './sim/ui.js?v=2';
export { baysOf, bayDetail, gantryHourly, gantryBoard, unloadBoard, berthDetail } from './sim/bays.js?v=2';
export { RELEASE_LAG, coverProducts, demandDay, sellable, projection, stockCover, demurrage, berthOccupancy, LG_TOL, R1_TOL, billOfLading, lossGain, truckPerformance, shipSchedule, truckJourney } from './sim/forecast.js?v=2';
export { AIRPORTS, hydrantDetail } from './sim/airports.js?v=2';
export { dailyHistory, networkHistory } from './sim/history.js?v=2';
export { SCENARIO_TYPES, scenarioPresets, describeEvent, runScenario } from './sim/scenario.js?v=2';
export { JOURNAL, onAction, act, receive as receiveAction, runId, describeAction, ACTION_TYPES } from './sim/actions.js?v=2';
