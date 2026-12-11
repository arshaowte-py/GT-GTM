import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distanceM, judgeCheckin, routeOrder, directionsUrl } from '../src/geo.js';

const FC_ROAD = { lat: 18.5236, lng: 73.8418 };
const KOTHRUD = { lat: 18.5074, lng: 73.8077 };

test('distanceM: FC Road to Kothrud is about 4 km', () => {
  const d = distanceM(FC_ROAD, KOTHRUD);
  assert.ok(d > 3800 && d < 4200, String(d));
});

test('judgeCheckin: within 200 m passes, beyond is flagged', () => {
  const near = { lat: 18.5245, lng: 73.8418, accuracy: 20 }; // ~100 m
  assert.equal(judgeCheckin(FC_ROAD, near).flagged, false);
  const far = { lat: 18.5280, lng: 73.8418, accuracy: 20 }; // ~490 m
  const r = judgeCheckin(FC_ROAD, far);
  assert.equal(r.flagged, true);
  assert.equal(r.reason, 'too_far');
});

test('judgeCheckin: missing GPS, missing clinic location, poor accuracy', () => {
  assert.equal(judgeCheckin(FC_ROAD, null).reason, 'no_gps');
  assert.equal(judgeCheckin({}, FC_ROAD).reason, 'clinic_no_location');
  assert.equal(judgeCheckin(FC_ROAD, { ...FC_ROAD, accuracy: 900 }).reason, 'low_accuracy');
});

test('routeOrder: nearest first, unlocated last', () => {
  const a = { id: 'a', lat: 18.50, lng: 73.80 };
  const b = { id: 'b', lat: 18.52, lng: 73.84 };
  const c = { id: 'c', lat: 18.51, lng: 73.82 };
  const x = { id: 'x' };
  const order = routeOrder([b, x, a, c], { lat: 18.50, lng: 73.80 }).map((s) => s.id);
  assert.deepEqual(order, ['a', 'c', 'b', 'x']);
});

test('directionsUrl', () => {
  assert.match(directionsUrl(FC_ROAD), /destination=18\.5236,73\.8418/);
  assert.match(directionsUrl({ placeId: 'abc' }), /query_place_id=abc/);
  assert.equal(directionsUrl({}), null);
});
