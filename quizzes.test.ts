import { expect, test } from 'bun:test';
import { handleRequest } from './dev-server.ts';
import { questions, topics, exploreLink } from './public/quiz-bank.js';
import { planetQuestions } from './public/quiz-planets.js';
import { draw, localDay, round } from './public/quiz-round.js';
import { SPACE_DATA } from './public/data.js';

test('each clue has a unique prompt, a hint, an explanation and a live study link', () => {
  expect(new Set(questions.map(q => q.prompt)).size).toBe(questions.length);
  expect(questions.length).toBeGreaterThanOrEqual(100);
  const links = new Set<string>();
  for (const q of questions) {
    expect(Object.keys(topics)).toContain(q.topic);
    expect(q.hint.length).toBeGreaterThan(10);
    expect(q.why.length).toBeGreaterThan(10);
    expect(q.alternatives.length).toBeGreaterThanOrEqual(2);
    expect(new Set([q.answer, ...q.alternatives]).size).toBe(q.alternatives.length + 1);
    links.add(exploreLink(q));
  }
  for (const href of links) {
    expect(handleRequest(new Request(new URL(href, 'https://tinyastronomer.com'))).status, href).toBe(200);
  }
});

test('every topic and Quick quiz offer five different questions at both levels', () => {
  for (const mode of [...Object.keys(topics), 'quick']) {
    for (const tricky of [true, false]) {
      const items = round(questions, mode, tricky);
      expect(items).toHaveLength(5);
      expect(new Set(items.map(i => i.prompt)).size).toBe(5);
      expect(new Set(items.map(i => i.topic)).size).toBe(mode === 'quick' ? 5 : 1);
      for (const item of items) {
        if (mode !== 'quick') expect(item.topic).toBe(mode);
        if (!tricky) expect(item.tricky).toBe(false);
        expect(new Set(item.choices).size).toBe(3);
        expect(item.choices).toContain(item.answer);
      }
      const replay = round(questions, mode, tricky, items);
      if (tricky) expect(replay.some(q => items.some(i => i.prompt === q.prompt))).toBe(false);
    }
  }
});

test('the daily round depends only on the local calendar day, including choice order', () => {
  const day = localDay(new Date(2026, 11, 31, 23, 59));
  expect(day).toBe(20261231);
  const today = round(questions, 'daily', false, [], day);
  expect(new Set(today.map(q => q.topic)).size).toBe(5);
  expect(round(questions, 'daily', true, today, day)).toEqual(today);
  expect(round(questions, 'daily', false, [], localDay(new Date(2027, 0, 1)))).not.toEqual(today);
});

test('every 3D planet round visits all eight planets and uses fresh clues on replay', () => {
  const pick = (q: typeof planetQuestions[number]) => q.answer;
  const first = draw(planetQuestions, pick, 8);
  const second = draw(planetQuestions, pick, 8, first);
  expect(planetQuestions.length).toBeGreaterThanOrEqual(40);
  for (const items of [first, second]) {
    expect(items.map(q => q.answer.toLowerCase()).sort()).toEqual([...SPACE_DATA.PLANET_ORDER].sort());
  }
  expect(second.some(q => first.includes(q))).toBe(false);
});
