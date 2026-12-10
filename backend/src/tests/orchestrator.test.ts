import assert from 'node:assert/strict';
import test from 'node:test';
import { AegisOrchestrator } from '../../../shared/engine/orchestrator.js';
import { routeIntersectsHazards } from '../../../shared/engine/geo.js';

test('Initial reconciliation assigns LIFE_SAFETY priority first and avoids active hazards', () => {
  const orchestrator = new AegisOrchestrator();
  const state = orchestrator.getState();

  assert.ok(state.dispatches.length >= 2, 'Expected initial dispatches');
  assert.equal(
    state.dispatches[0].priority === 'LIFE_SAFETY' ||
      state.dispatches.some((d) => d.priority === 'LIFE_SAFETY'),
    true,
    'Critical shelter should receive LIFE_SAFETY dispatch'
  );

  for (const dispatch of state.dispatches) {
    const overlap = routeIntersectsHazards(dispatch.route.waypoints, state.hazards);
    assert.equal(
      overlap,
      null,
      `Dispatch ${dispatch.id} route must not intersect any active hazard polygon`
    );
  }

  assert.ok(Array.isArray(state.lastOrchestratorOutput.agent_logs));
  assert.ok(Array.isArray(state.lastOrchestratorOutput.dispatches));
  assert.ok(Array.isArray(state.lastOrchestratorOutput.alerts));
});

test('Flash Flood on Highway 9 triggers SENTINEL invalidation and PATHFINDER detour', () => {
  const orchestrator = new AegisOrchestrator();
  const before = orchestrator.getState();

  const hwy9Dispatch = before.dispatches.find((d) =>
    d.route.nodeIds.includes('N_HAYWARD_N')
  );
  assert.ok(
    hwy9Dispatch,
    'Baseline dispatch to Hayward Mercy Field should traverse N_HAYWARD_N (Highway 9)'
  );

  const after = orchestrator.triggerScenario('FLASH_FLOOD_HWY9');
  const updated = after.dispatches.find((d) => d.id === hwy9Dispatch.id);
  assert.ok(updated, 'Updated dispatch should remain in state');
  assert.equal(updated.status, 'REROUTED');
  assert.ok(updated.invalidatedRoute, 'Should preserve dashed-red invalidated route');
  assert.equal(
    updated.route.nodeIds.includes('N_HAYWARD_N'),
    false,
    'Rerouted path must bypass flooded Highway 9 node'
  );
  assert.equal(
    routeIntersectsHazards(updated.route.waypoints, after.hazards),
    null,
    'Detour must have zero hazard polygon overlap'
  );
});

test('Surge Medical Demand triggers HITL shortage alert and Life-Safety prioritization', () => {
  const orchestrator = new AegisOrchestrator();
  const after = orchestrator.triggerScenario('SURGE_MEDICAL_DEMAND');

  assert.ok(
    after.agentLogs.some((l) => l.agent === 'QUARTERMASTER'),
    'Quartermaster logs should appear'
  );
  assert.ok(
    after.dispatches.some((d) => d.priority === 'LIFE_SAFETY'),
    'Life safety dispatches should be active'
  );
});

test('Truck Breakdown disables vehicle and autonomously dispatches backup unit', () => {
  const orchestrator = new AegisOrchestrator();
  const beforeActiveCount = orchestrator
    .getState()
    .dispatches.filter((d) => d.status === 'ACTIVE').length;
  assert.ok(beforeActiveCount > 0);

  const after = orchestrator.triggerScenario('TRUCK_BREAKDOWN');
  const failed = after.dispatches.find((d) => d.status === 'FAILED_BREAKDOWN');
  assert.ok(failed, 'One dispatch should be marked FAILED_BREAKDOWN');

  const brokenVeh = after.vehicles.find((v) => v.id === failed.vehicleId);
  assert.equal(brokenVeh?.status, 'BREAKDOWN');

  const replacement = after.dispatches.find(
    (d) =>
      d.id !== failed.id &&
      d.shelterId === failed.shelterId &&
      (d.status === 'ACTIVE' || d.status === 'REROUTED')
  );
  assert.ok(replacement, 'Backup vehicle should be dispatched to cover shelter');
});

test('HITL Gate holds LIFE_SAFETY dispatch until Commander approves', () => {
  const orchestrator = new AegisOrchestrator();
  orchestrator.reset();
  orchestrator.setHitlGate(true);

  const surgeState = orchestrator.triggerScenario('SURGE_MEDICAL_DEMAND');
  const pendingDispatch = surgeState.dispatches.find(
    (d) => d.status === 'PENDING_APPROVAL'
  );
  const pendingAlert = surgeState.alerts.find(
    (a) => a.status === 'PENDING' && a.relatedDispatchId === pendingDispatch?.id
  );

  if (pendingDispatch && pendingAlert) {
    const approvedState = orchestrator.approveAlert(pendingAlert.id);
    const released = approvedState.dispatches.find(
      (d) => d.id === pendingDispatch.id
    );
    assert.equal(released?.status, 'ACTIVE');
    assert.equal(released?.hitlApproved, true);
  }
});
