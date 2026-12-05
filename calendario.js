(function (root) {
  'use strict';
  var DAY = 86400000;
  var DAYS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];

  function mod(number, divisor) {
    return ((number % divisor) + divisor) % divisor;
  }

  function minutes(value) {
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new Error('Hora inválida: ' + value);
    return Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  }

  function dayNumber(text) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new Error('Fecha de referencia inválida');
    var date = new Date(text + 'T00:00:00Z');
    if (!isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== text) throw new Error('Fecha de referencia inválida');
    return date.getTime() / DAY;
  }

  function compile(config) {
    var entries = config.presentaciones;
    if (config.menus) {
      if (config.menuActivo !== 'invierno' && config.menuActivo !== 'verano') {
        throw new Error('Menú activo inválido');
      }
      entries = config.menus[config.menuActivo];
    }
    if (!entries || typeof entries !== 'object') throw new Error('Faltan las rutas');
    var anchor = dayNumber(config.fechaReferencia);
    if (config.semanaInicial !== 1 && config.semanaInicial !== 2) throw new Error('Semana inicial inválida');
    if (typeof config.comprobarActualizacionesSegundos !== 'number' ||
        config.comprobarActualizacionesSegundos < 5 || config.comprobarActualizacionesSegundos > 86400) throw new Error('Intervalo inválido');
    var start = minutes(config.horario.inicioCena);
    var end = minutes(config.horario.inicioComidaSiguiente);
    if (start >= end) throw new Error('El inicio de cena debe preceder al corte de comida');
    var monday = anchor - mod(anchor + 3, 7);
    var formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false
    });
    function local(date) {
      // en-GB fixes the date order. All arithmetic after this parse uses civil days.
      var match = formatter.format(date).match(/(\d{2})\/(\d{2})\/(\d{4}).*?(\d{2}):(\d{2})/);
      if (!match) throw new Error('El navegador no puede leer la hora de Madrid');
      return {
        day: Date.UTC(+match[3], +match[2] - 1, +match[1]) / DAY,
        minute: (+match[4] % 24) * 60 + +match[5]
      };
    }
    function select(date) {
      var now = local(date);
      var dinner = now.minute >= start && now.minute < end;
      var day = now.day + (now.minute >= end ? 1 : 0);
      var week = 1 + mod(Math.floor((day - monday) / 7) + config.semanaInicial - 1, 2);
      var key = 'semana-' + week + '/' + DAYS[mod(day + 3, 7)] + '-' + (dinner ? 'cena' : 'comida');
      return { key: key, date: new Date(day * DAY).toISOString().slice(0,10), entry: entries[key] };
    }
    local(new Date());
    return { select: select, interval: config.comprobarActualizacionesSegundos * 1000 };
  }

  var api = { compile: compile };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Calendario = api;
}(this));
