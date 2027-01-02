'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../src/engine.js');

const events = [
  { id: 'p1', entity: 'Loja Centro', type: 'pedido', factDate: '2027-01-03', recordedAt: '2027-01-03T10:00:00-03:00', value: 120, quantity: 2, status: 'entregue' },
  { id: 'p2', entity: 'Loja Centro', type: 'pedido', factDate: '2027-01-04', recordedAt: '2027-01-04T11:00:00-03:00', value: 180, quantity: 3, status: 'entregue' },
  { id: 'p3', entity: 'Loja Norte', type: 'pedido', factDate: '2027-02-02', recordedAt: '2027-02-02T09:00:00-03:00', value: 90, quantity: 1, status: 'entregue' }
];

test('replay ordena por data do fato e preserva valores originais', () => {
  const timeline = engine.replay([...events].reverse(), []);
  assert.deepEqual(timeline.map(e => e.id), ['p1', 'p2', 'p3']);
  assert.equal(engine.summarize(timeline).total, 390);
  assert.equal(timeline.every(e => e.corrected === false), true);
});

test('correção retroativa muda relatório sem apagar o original', () => {
  const corrections = [{
    id: 'c1', targetId: 'p2', recordedAt: '2027-01-20T09:00:00-03:00',
    reason: 'Valor lançado em dobro', patch: { value: 90 }
  }];
  const result = engine.compare(events, corrections);
  assert.equal(result.original.summary.total, 390);
  assert.equal(result.corrected.summary.total, 300);
  assert.equal(result.delta.total, -90);
  const p2 = result.eventComparison.find(item => item.id === 'p2');
  assert.equal(p2.original.value, 180);
  assert.equal(p2.corrected.value, 90);
  assert.equal(p2.corrected.original.value, 180);
  assert.deepEqual(p2.changedFields, ['value']);
  assert.equal(events[1].value, 180, 'entrada não pode ser mutada');
});

test('consulta bitemporal knownAt mostra o que se sabia antes da correção', () => {
  const corrections = [{ id: 'c1', targetId: 'p2', recordedAt: '2027-01-20', patch: { value: 90 } }];
  assert.equal(engine.replay(events, corrections, { knownAt: '2027-01-19' }).find(e => e.id === 'p2').value, 180);
  assert.equal(engine.replay(events, corrections, { knownAt: '2027-01-20' }).find(e => e.id === 'p2').value, 90);
});

test('correção sem impacto é registrada, mas delta fica zero', () => {
  const corrections = [{ id: 'c0', targetId: 'p1', recordedAt: '2027-01-10', reason: 'Conferido', patch: { value: 120 } }];
  const result = engine.compare(events, corrections);
  assert.equal(result.delta.total, 0);
  assert.equal(result.impactTrail[0].hasImpact, false);
  assert.deepEqual(result.impactTrail[0].changedFields, []);
});

test('múltiplas correções são aplicadas em ordem de registro', () => {
  const corrections = [
    { id: 'c2', targetId: 'p2', recordedAt: '2027-01-21', patch: { quantity: 2, status: 'entregue' } },
    { id: 'c1', targetId: 'p2', recordedAt: '2027-01-20', patch: { value: 100 } },
    { id: 'c3', targetId: 'p3', recordedAt: '2027-02-10', patch: { status: 'cancelado' } }
  ];
  const result = engine.compare(events, corrections);
  assert.equal(result.corrected.summary.total, 220);
  assert.equal(result.corrected.summary.count, 2);
  assert.equal(result.corrected.summary.cancelledCount, 1);
  assert.deepEqual(result.impactTrail.map(item => item.correctionId), ['c1', 'c2', 'c3']);
  assert.deepEqual(result.corrected.events.find(e => e.id === 'p2').appliedCorrectionIds, ['c1', 'c2']);
});

test('decisão por regra simples muda quando a correção cruza a meta', () => {
  const corrections = [{ id: 'c1', targetId: 'p2', recordedAt: '2027-01-20', patch: { value: 40 } }];
  const result = engine.compare(events, corrections, {
    decisionRules: [{
      id: 'meta', label: 'Meta de receita', metric: 'total', operator: '>=', threshold: 300,
      trueLabel: 'Meta batida', falseLabel: 'Meta não batida'
    }]
  });
  assert.equal(result.decisions[0].originalOutcome, 'Meta batida');
  assert.equal(result.decisions[0].outcome, 'Meta não batida');
  assert.equal(result.decisions[0].changed, true);
  assert.equal(result.impactTrail[0].changedDecisions[0].id, 'meta');
});

test('comparação por período e entidade isola o impacto', () => {
  const corrections = [
    { id: 'c1', targetId: 'p2', recordedAt: '2027-01-20', patch: { value: 90 } },
    { id: 'c2', targetId: 'p3', recordedAt: '2027-02-10', patch: { value: 10 } }
  ];
  const january = engine.compare(events, corrections, { from: '2027-01-01', to: '2027-01-31', entity: 'Loja Centro' });
  assert.equal(january.original.summary.total, 300);
  assert.equal(january.corrected.summary.total, 210);
  assert.equal(january.byMonth.length, 1);
  assert.equal(january.byEntity[0].key, 'Loja Centro');
});

test('correção de data pode mover evento para dentro do período', () => {
  const corrections = [{ id: 'c1', targetId: 'p3', recordedAt: '2027-02-10', patch: { factDate: '2027-01-31' } }];
  const result = engine.compare(events, corrections, { from: '2027-01-01', to: '2027-01-31' });
  assert.equal(result.original.summary.count, 2);
  assert.equal(result.corrected.summary.count, 3);
  assert.equal(result.eventComparison.find(item => item.id === 'p3').includedOriginal, false);
  assert.equal(result.eventComparison.find(item => item.id === 'p3').includedCorrected, true);
});

test('entrada inválida é rejeitada com mensagens claras', () => {
  const badEvents = [{ id: 'x', entity: '', type: 'pedido', factDate: '2027-02-30', recordedAt: 'ontem', value: 'abc' }];
  const errors = engine.validateDataset(badEvents, [
    { id: 'c1', targetId: 'inexistente', recordedAt: '2027-01-01', patch: { segredo: 1 } }
  ]);
  assert.ok(errors.some(error => error.includes('entity')));
  assert.ok(errors.some(error => error.includes('factDate')));
  assert.ok(errors.some(error => error.includes('não existe')));
  assert.ok(errors.some(error => error.includes('campo não corrigível')));
  assert.throws(() => engine.compare(badEvents, []), /factDate/);
});

test('correção registrada antes do evento original é inválida', () => {
  const errors = engine.validateDataset(events, [
    { id: 'c1', targetId: 'p2', recordedAt: '2027-01-01', patch: { value: 10 } }
  ]);
  assert.ok(errors.some(error => error.includes('antes do evento original')));
});

test('importa CSV brasileiro com ponto e vírgula, aspas e decimal com vírgula', () => {
  const csv = [
    'id;entidade;tipo;data_fato;data_registro;valor;quantidade;status;descricao',
    'p9;"Loja; Centro";pedido;2027-01-05;2027-01-05T12:00:00-03:00;1.234,56;2;entregue;"combo ""grande"""'
  ].join('\n');
  const parsed = engine.parseDataset(csv);
  assert.equal(parsed.events[0].entity, 'Loja; Centro');
  assert.equal(parsed.events[0].value, 1234.56);
  assert.equal(parsed.events[0].description, 'combo "grande"');
  assert.deepEqual(engine.validateDataset(parsed.events, parsed.corrections), []);
});

test('importa JSON com eventos e correções e rejeita JSON quebrado', () => {
  const parsed = engine.parseDataset(JSON.stringify({
    eventos: events,
    correcoes: [{ id: 'c1', targetId: 'p1', recordedAt: '2027-01-09', patch: { value: 100 } }]
  }));
  assert.equal(parsed.events.length, 3);
  assert.equal(parsed.corrections.length, 1);
  assert.throws(() => engine.parseDataset('{quebrado'), /JSON inválido/);
});

test('replay é determinístico mesmo com entrada embaralhada', () => {
  const corrections = [
    { id: 'c2', targetId: 'p1', recordedAt: '2027-01-12', patch: { quantity: 5 } },
    { id: 'c1', targetId: 'p1', recordedAt: '2027-01-11', patch: { value: 110 } }
  ];
  const a = engine.compare(events, corrections);
  const b = engine.compare([...events].reverse(), [...corrections].reverse());
  assert.deepEqual(a.corrected.summary, b.corrected.summary);
  assert.deepEqual(a.impactTrail.map(i => i.correctionId), b.impactTrail.map(i => i.correctionId));
});
