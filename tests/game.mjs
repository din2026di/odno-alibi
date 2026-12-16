// Usage: node tests/game.mjs http://127.0.0.1:8787
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const origin = new URL(process.argv[2] || 'http://127.0.0.1:8787');
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname), 'Use a loopback URL');
assert(['http:', 'https:'].includes(origin.protocol));
const endpoint = new URL('/api/game', origin);
const owner = randomUUID();
const guests = [randomUUID(), randomUUID()];
let code, round;

async function post(token, action, data = {}) {
  const body = { action, token, code, ...(!['create', 'join', 'sync'].includes(action) && { round }), ...data };
  const res = await fetch(endpoint, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json', Origin: origin.origin },
    body: JSON.stringify(body)
  });
  const raw = await res.text();
  for (const id of [owner, ...guests]) assert(!raw.includes(id), 'A response exposed a session token');
  let state;
  try { state = JSON.parse(raw); }
  catch { assert.fail(`${action} HTTP ${res.status}, expected JSON, got ${raw.slice(0, 180)}`); }
  if (!res.ok) {
    assert(res.status >= 400 && res.status < 500, `${action} HTTP ${res.status}: ${state.error}`);
    assert.equal(typeof state.error, 'string', `${action}: no error message`);
    assert(state.error.trim());
    return state;
  }
  assert(!state.error, `${action}: error with a successful HTTP status`);
  assert.equal(state.me, token === owner ? 0 : 1);
  if (code) assert.equal(state.code, code);
  assert(['lobby', 'plan', 'quiz', 'result'].includes(state.stage));
  if (state.stage !== 'result') {
    assert.equal(state.questions.length, { lobby: 0, plan: 3, quiz: 5 }[state.stage]);
    assert(!state.results?.length && state.score == null, 'Premature result disclosure');
    assert(!state.otherAnswers && !state.partnerAnswers, 'Peer answers leaked');
    assert(state.answers.every(Number.isInteger), 'Expected only own answer indices');
  }
  return state;
}

async function ok(...args) {
  const state = await post(...args);
  assert(!state.error, `${args[1]} declined: ${state.error}`);
  return state;
}
async function denied(...args) {
  assert((await post(...args)).error, `${args[1]} should have been rejected`);
}

const lobby = await ok(owner, 'create');
({ code, round } = lobby);
assert.equal(lobby.stage, 'lobby');
assert.equal(lobby.players, 1);
assert.equal(typeof code, 'string');
assert(code.length > 0 && Number.isInteger(round));

// Two different devices compete for the last seat in the same room.
const joined = await Promise.all(guests.map(token => post(token, 'join')));
const winner = joined.findIndex(s => !s.error);
assert.equal(joined.filter(s => !s.error).length, 1, 'Expected exactly one successful join');
const players = [owner, guests[winner]];
const stranger = guests[1 - winner];
const both = (action, data) => Promise.all(players.map(t => ok(t, action, data)));
const sync = () => both('sync');
await denied(stranger, 'join');
await denied(stranger, 'sync');
for (const state of await sync()) {
  assert.equal(state.players, 2);
  assert.equal(state.stage, 'lobby');
}
console.log('✓ Two simultaneous joins, room limit, session isolation');

await both('ready');
const firstPlan = await sync();
assert(firstPlan.every(s => s.stage === 'plan'));
const lines = ['У нас был билет!', 'Второй тоже был.'];
await Promise.all(players.map((t, i) => ok(t, 'chat', { text: lines[i] })));
for (const s of await sync()) {
  for (const [i, text] of lines.entries()) {
    assert(s.messages.some(m => m.who === i && m.text === text), 'Lost a concurrent message');
  }
}
console.log('✓ Simultaneous ready and chat actions, three preview questions');

async function play(matches) {
  await both('skip');
  const [a, b] = await sync();
  assert([a, b].every(s => s.stage === 'quiz' && s.answers.length === 0 && s.otherCount === 0));
  await denied(owner, 'answer', { index: 0, choice: 'Несуществующий ответ' });
  await denied(owner, 'answer', { index: 3, choice: a.questions[3].options[0] });
  if (round !== lobby.round) {
    await post(owner, 'answer', { index: 0, choice: a.questions[0].options[0], round: lobby.round });
    assert.equal((await ok(owner, 'sync')).answers.length, 0, 'Stale answer was applied in a new round');
  }
  const expected = [];
  for (let index = 0; index < 5; index++) {
    const q = a.questions[index], other = b.questions[index];
    assert.equal(q.q, other.q);
    assert.equal(new Set(q.options).size, 4);
    assert.deepEqual([...q.options].sort(), [...other.options].sort());
    const x = q.options[index % 4];
    const y = index < matches ? x : other.options.find(value => value !== x);
    expected.push([x, y]);
    if (index === 0) {
      await ok(owner, 'answer', { index, choice: x });
      // Replaying the same request after a lost response must not advance twice.
      await post(owner, 'answer', { index, choice: x });
      const [restored, peer] = await sync();
      assert.equal(restored.answers.length, 1);
      assert.deepEqual(peer.answers, []);
      assert.equal(peer.otherCount, 1);
      assert.equal(restored.otherCount, 0);
      await ok(players[1], 'answer', { index, choice: y });
    } else {
      await Promise.all(players.map((t, i) => ok(t, 'answer', { index, choice: expected[index][i] })));
    }
  }
  for (const state of await sync()) {
    assert.equal(state.stage, 'result');
    assert.equal(state.score, matches);
    assert.equal(state.results.length, 5);
    state.results.forEach(({ q, picks }, i) => {
      assert.equal(q, a.questions[i].q);
      assert.deepEqual([...picks].sort(), [...expected[i]].sort());
    });
  }
  console.log(`✓ Round ${round}, hidden answers, recovery, concurrent submissions, score ${matches}/5`);
}

await play(4);
await both('again');
const nextLobby=await sync();
assert(nextLobby.every(s=>s.stage==='lobby' && s.title!==lobby.title && !s.ready.some(Boolean)));
round=nextLobby[0].round;
await both('ready');
const replay = await sync();
assert(round > lobby.round);
for (const s of replay) {
  assert.equal(s.round, round);
  assert.equal(s.stage, 'plan');
  assert.equal(s.messages.length, 0);
  assert.notDeepEqual(s.questions.map(q => q.q), firstPlan[0].questions.map(q => q.q));
}
await play(0);
console.log('✓ Replay, stale request isolation and score reset');

for(const host of ["https://din2026di.github.io", "https://other.invalid"]) {
  const valid = host === "https://din2026di.github.io";
  const preflight = await fetch(endpoint, {method: "OPTIONS", headers: {
    Origin: host,
    "Access-Control-Request-Method":"POST",
    "Access-Control-Request-Headers":"content-type"
  }});
  assert.equal(preflight.status,204);
  assert.equal(preflight.headers.get("access-control-allow-origin"),valid ? host : null);
  const response = await fetch(endpoint, {
    method:"POST", headers:{Origin:host, "Content-Type":"application/json"},
    body:JSON.stringify({action:"sync",code,token:owner})
  });
  assert.equal(response.status,200);
  assert.equal(response.headers.get("access-control-allow-origin"),valid ? host : null);
}
console.log("✓ GitHub Pages preflight and response policy");
