import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decodePlusCode,
  extractPlusCodeQuery,
  interpolateLinearRoute,
  parseLatLngInput,
  searchOfflineGazetteer,
} from './mapRouting';

test('interpolateLinearRoute interpolates sprint and closed circuit waypoints cleanly', () => {
  const pts = [
    { lat: 35.68, lng: 139.76 },
    { lat: 35.682, lng: 139.76 },
    { lat: 35.682, lng: 139.762 },
  ];

  const sprint = interpolateLinearRoute(pts, 'sprint', 50);
  assert.ok(sprint.length > pts.length);
  assert.deepEqual(sprint[0], pts[0]);
  const lastSprint = sprint[sprint.length - 1];
  assert.ok(Math.abs(lastSprint.lat - pts[2].lat) < 1e-6);
  assert.ok(Math.abs(lastSprint.lng - pts[2].lng) < 1e-6);

  const circuit = interpolateLinearRoute(pts, 'circuit', 50);
  const lastCircuit = circuit[circuit.length - 1];
  assert.ok(Math.abs(lastCircuit.lat - pts[0].lat) < 1e-6);
  assert.ok(Math.abs(lastCircuit.lng - pts[0].lng) < 1e-6);
});

test('decodePlusCode decodes full and locality-recovered Plus Codes accurately', () => {
  // 8Q7XMQJ7+FW is Tokyo Marunouchi (~35.6812, 139.7639)
  const full = decodePlusCode('8Q7XMQJ7+FW');
  assert.ok(full !== null);
  assert.ok(Math.abs(full.lat - 35.6812) < 0.0015);
  assert.ok(Math.abs(full.lng - 139.7639) < 0.0015);

  // 8Q7XMQJ8+FX is Tokyo Station (~35.6812, 139.7674)
  const station = decodePlusCode('8Q7XMQJ8+FX');
  assert.ok(station !== null);
  assert.ok(Math.abs(station.lat - 35.6812) < 0.0015);
  assert.ok(Math.abs(station.lng - 139.7674) < 0.0015);

  // Short code with Tokyo hint recovers exact same point
  const shortRecovered = decodePlusCode('MQJ7+FW', { lat: 35.6812, lng: 139.7671 });
  assert.ok(shortRecovered !== null);
  assert.ok(Math.abs(shortRecovered.lat - full.lat) < 0.0002);
  assert.ok(Math.abs(shortRecovered.lng - full.lng) < 0.0002);
});

test('extractPlusCodeQuery separates Plus Code and locality text', () => {
  const parsed = extractPlusCodeQuery('MQJ7+FW 東京都千代田区');
  assert.deepEqual(parsed, { code: 'MQJ7+FW', locality: '東京都千代田区' });

  const full = extractPlusCodeQuery('8Q7XMQJ7+FW');
  assert.deepEqual(full, { code: '8Q7XMQJ7+FW', locality: '' });
});

test('parseLatLngInput and searchOfflineGazetteer resolve coordinates and Japanese cities', () => {
  const coord = parseLatLngInput('35.6812, 139.7671');
  assert.deepEqual(coord, { lat: 35.6812, lng: 139.7671 });
  assert.equal(parseLatLngInput('999, 139.76'), null);

  const osaka = searchOfflineGazetteer('梅田');
  assert.ok(osaka.length >= 1);
  assert.ok(osaka[0].name.includes('大阪'));
});
