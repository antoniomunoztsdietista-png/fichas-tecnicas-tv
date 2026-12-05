const assert = require('node:assert/strict');
const test = require('node:test');
const { compile } = require('../calendario.js');
const config = {
  fechaReferencia: '2026-11-30',
  semanaInicial: 1,
  horario: { inicioCena: '07:00', inicioComidaSiguiente: '14:01' },
  comprobarActualizacionesSegundos: 60,
  presentaciones: Object.fromEntries([1, 2].flatMap(week =>
    ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'].flatMap(day =>
      ['comida', 'cena'].map(meal => {
        const key = 'semana-' + week + '/' + day + '-' + meal;
        return [key, { pptx: key + '/presentacion.pptx', mp4: key + '/presentacion.mp4' }];
      })
    )
  ))
};

const calendar = compile(config);
const key = (utc, schedule = calendar) => schedule.select(new Date(utc)).key;
const samples = [
  ['2026-12-05T05:59:59Z','semana-1/sabado-comida'],
  ['2026-12-05T06:00:00Z','semana-1/sabado-cena'],
  ['2026-12-05T13:00:59Z','semana-1/sabado-cena'],
  ['2026-12-05T13:01:00Z','semana-1/domingo-comida'],
  ['2026-11-30T05:59:59Z','semana-1/lunes-comida'],
  ['2026-11-30T06:00:00Z','semana-1/lunes-cena'],
  ['2026-11-30T13:00:59Z','semana-1/lunes-cena'],
  ['2026-11-30T13:01:00Z','semana-1/martes-comida'],
  ['2026-11-30T21:00:00Z','semana-1/martes-comida'],
  ['2026-11-30T23:00:00Z','semana-1/martes-comida'],
  ['2026-12-01T05:59:59Z','semana-1/martes-comida'],
  ['2026-12-01T06:00:00Z','semana-1/martes-cena'],
  ['2026-12-06T13:00:59Z','semana-1/domingo-cena'],
  ['2026-12-06T13:01:00Z','semana-2/lunes-comida'],
  ['2026-12-07T05:59:59Z','semana-2/lunes-comida'],
  ['2026-12-07T06:00:00Z','semana-2/lunes-cena'],
  ['2026-12-13T21:00:00Z','semana-1/lunes-comida'],
  ['2026-11-29T13:00:59Z','semana-2/domingo-cena'],
  ['2026-11-29T13:01:00Z','semana-1/lunes-comida'],
  ['2027-03-28T00:59:00Z','semana-1/domingo-comida'],
  ['2027-03-28T01:00:00Z','semana-1/domingo-comida'],
  ['2027-03-28T05:00:00Z','semana-1/domingo-cena'],
  ['2027-10-31T00:59:00Z','semana-2/domingo-comida'],
  ['2027-10-31T01:00:00Z','semana-2/domingo-comida'],
  ['2027-10-31T06:00:00Z','semana-2/domingo-cena']
];
for (const [instant, expected] of samples) test(instant, () => assert.equal(key(instant), expected));

test('Las 28 tomas se seleccionan al menos una vez en cada ciclo', () => {
  const keys = new Set();
  for (let day = 0; day < 14; day++) {
    for (const hour of [4, 9]) {
      const match = calendar.select(new Date(Date.UTC(2026, 10, 30 + day, hour)));
      assert.ok(match.entry.pptx && match.entry.mp4);
      keys.add(match.key);
    }
  }
  assert.equal(keys.size, 28);
  assert.deepEqual([...keys].sort(), Object.keys(config.presentaciones).sort());
});
test('La fecha de referencia puede caer en mitad de su semana', () => {
  const custom = compile({ ...config, fechaReferencia: '2026-12-02', semanaInicial: 2 });
  assert.equal(key('2026-11-30T08:00:00Z', custom), 'semana-2/lunes-cena');
  assert.equal(key('2026-12-07T08:00:00Z', custom), 'semana-1/lunes-cena');
});
test('Cambiar el horario solo requiere editar config.json', () => {
  const custom = compile({ ...config, horario: { inicioCena: '08:00', inicioComidaSiguiente: '15:30' } });
  assert.equal(key('2026-11-30T06:59:00Z', custom), 'semana-1/lunes-comida');
  assert.equal(key('2026-11-30T07:00:00Z', custom), 'semana-1/lunes-cena');
  assert.equal(key('2026-11-30T14:30:00Z', custom), 'semana-1/martes-comida');
});
test('Valida fechas, semana y horarios imposibles', () => {
  assert.throws(() => compile({ ...config, fechaReferencia: '2026-02-30' }));
  assert.throws(() => compile({ ...config, semanaInicial: 3 }));
  assert.throws(() => compile({ ...config, horario: { inicioCena: '23:00', inicioComidaSiguiente: '07:00' } }));
});

test('Cambiar de menú mantiene el día, la toma y la semana de destino', () => {
  const seasonal = require('../config.json');
  const instant = new Date('2026-12-06T13:01:00Z');
  const winter = compile({ ...seasonal, menuActivo: 'invierno' }).select(instant);
  const summer = compile({ ...seasonal, menuActivo: 'verano' }).select(instant);
  assert.equal(winter.key, summer.key);
  assert.equal(winter.date, summer.date);
  assert.equal(winter.entry.mp4, 'presentaciones/invierno/segunda-semana/lunes/comida/presentacion.mp4');
  assert.equal(summer.entry.mp4, 'presentaciones/verano/segunda-semana/lunes/comida/presentacion.mp4');
  assert.throws(() => compile({ ...seasonal, menuActivo: 'otro' }));
});
