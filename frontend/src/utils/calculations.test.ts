import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyEggSize,
  convertTemp,
  convertTotalWeight,
  convertWeight,
  explainConnectionFailure,
  getCoopComfortStatus,
  getGreetingKey,
  normalizeServerUrl,
  rowsToCsv,
} from './calculations';

test('normalizeServerUrl adds http and /api/v1 when given bare IP:port', () => {
  assert.equal(normalizeServerUrl('192.168.1.25:8000'), 'http://192.168.1.25:8000/api/v1');
  assert.equal(normalizeServerUrl('http://192.168.1.25:8000/'), 'http://192.168.1.25:8000/api/v1');
  assert.equal(normalizeServerUrl('https://coop.myfarm.local/api/v1/'), 'https://coop.myfarm.local/api/v1');
});

test('classifyEggSize categorizes weights accurately', () => {
  const limits = { smallMaxG: 53, mediumMaxG: 63, largeMaxG: 73 };
  assert.equal(classifyEggSize(48, limits), 'small');
  assert.equal(classifyEggSize(58, limits), 'medium');
  assert.equal(classifyEggSize(67, limits), 'large');
  assert.equal(classifyEggSize(75, limits), 'xl');
});

test('unit conversions format grams/oz and Celsius/Fahrenheit', () => {
  assert.equal(convertWeight(58, 'g').formatted, '58.0 g');
  assert.equal(convertWeight(56.7, 'oz').formatted, '2.0 oz');
  assert.equal(convertTotalWeight(2450, 'g').formatted, '2.45 kg');
  assert.equal(convertTemp(20, 'C').formatted, '20.0°C');
  assert.equal(convertTemp(20, 'F').formatted, '68.0°F');
});

test('getCoopComfortStatus detects happy, okay, too_hot, and too_cold', () => {
  const limits = { tempMinC: 12, tempMaxC: 27, humidityMinPct: 45, humidityMaxPct: 75, lightTargetHours: 15 };
  assert.equal(getCoopComfortStatus(20, 60, limits), 'happy');
  assert.equal(getCoopComfortStatus(26, 60, limits), 'okay');
  assert.equal(getCoopComfortStatus(20, 82, limits), 'okay');
  assert.equal(getCoopComfortStatus(29, 55, limits), 'too_hot');
  assert.equal(getCoopComfortStatus(9, 55, limits), 'too_cold');
});

test('getGreetingKey splits morning, afternoon, evening', () => {
  assert.equal(getGreetingKey(6), 'morning');
  assert.equal(getGreetingKey(14), 'afternoon');
  assert.equal(getGreetingKey(19), 'evening');
});

test('explainConnectionFailure includes mixed content fix when page is https and server is http', () => {
  const result = explainConnectionFailure(new Error('Failed to fetch'), 'http://192.168.1.25:8000/api/v1', 'https:');
  assert.ok(result.mixedContentFix?.includes('frontend/dist'));
  assert.ok(result.reasons.some((r) => r.includes('https')));
});

test('rowsToCsv escapes commas and quotes properly', () => {
  const csv = rowsToCsv(['Time', 'Note'], [['08:00', 'Clean, "fresh" egg']]);
  assert.equal(csv, 'Time,Note\n08:00,"Clean, ""fresh"" egg"');
});
