(function () {
  'use strict';
  var video = document.getElementById('video');
  var status = document.getElementById('estado');
  var button = document.getElementById('iniciar');
  var schedule, versions, current, target;
  var nextPoll = 0, pending = false, retryAt = 0, lastProgress = Date.now(), lastTime = -1;

  function message(text) { status.textContent = text; status.hidden = !text; }
  function stop() {
    current = null;
    video.pause();
    video.removeAttribute('src');
    video.load();
    button.hidden = true;
  }
  function read(path, done) {
    var request = new XMLHttpRequest();
    request.open('GET', path + '?consulta=' + Date.now(), true);
    request.timeout = 12000;
    request.onload = function () {
      var result;
      try { if (request.status === 200) result = JSON.parse(request.responseText); }
      catch (error) { console.warn(path, error); }
      done(result);
    };
    request.onerror = request.ontimeout = function () { done(null); };
    request.send();
  }
  function refresh() {
    if (pending) return;
    pending = true;
    nextPoll = Date.now() + (schedule ? schedule.interval : 15000);
    read('config.json', function (config) {
      if (config) {
        try { schedule = window.Calendario.compile(config); }
        catch (error) {
          console.warn(error);
          if (!schedule) message('Configuración inválida o navegador incompatible');
        }
      } else if (!schedule) message('Esperando conexión para leer la programación…');
      read('versiones.json', function (manifest) {
        if (manifest && manifest.videos) versions = manifest.videos;
        pending = false;
        tick();
      });
    });
  }
  function play() {
    var source = current;
    video.muted = true;
    var result = video.play();
    if (result && result.catch) result.catch(function (error) {
      if (current !== source || !source || error.name === 'AbortError') return;
      if (error.name === 'NotAllowedError') {
        button.hidden = false;
        button.focus();
        message('Este navegador necesita una pulsación para iniciar el vídeo');
      } else recover();
    });
  }
  function recover() {
    if (!current) return;
    stop();
    retryAt = Date.now() + 15000;
    message('No se puede reproducir la ficha. Reintentando…');
  }
  function load(wanted) {
    current = wanted;
    button.hidden = true;
    lastTime = -1;
    lastProgress = Date.now();
    message('Cargando ficha técnica…');
    video.src = wanted;
    video.load();
    play();
  }
  function tick() {
    var now = Date.now();
    if (now >= nextPoll) refresh();
    if (!schedule) return;
    var selected = schedule.select(new Date(now));
    var path = selected.entry && selected.entry.mp4;
    var version = versions && Object.prototype.hasOwnProperty.call(versions, path) && versions[path];
    // Before the manifest is available, try the configured path directly.
    var wanted = path && (version || !versions) ? path + (version ? '?v=' + version : '') : null;
    if (wanted !== target) { target = wanted; retryAt = 0; }
    if (!wanted) {
      if (current) stop();
      message('Ficha no disponible · ' + selected.key.replace('/', ' · ').replace(/-/g, ' '));
      return;
    }
    if (current !== wanted) {
      if (now >= retryAt) load(wanted);
      return;
    }
    if (video.currentTime !== lastTime) { lastTime = video.currentTime; lastProgress = now; }
    if (button.hidden && now - lastProgress >= 25000) recover();
  }
  video.addEventListener('playing', function () { button.hidden = true; message(''); lastProgress = Date.now(); });
  video.addEventListener('error', function () { if (video.error) recover(); });
  video.addEventListener('ended', function () { if (current) { video.currentTime = 0; play(); } });
  function fullscreen() {
    var doc = document.documentElement;
    var full = doc.requestFullscreen || doc.webkitRequestFullscreen;
    if (full) {
      try { var result = full.call(doc); if (result && result.catch) result.catch(function () {}); }
      catch (error) { console.warn(error); }
    }
  }
  button.addEventListener('click', function () {
    fullscreen();
    play();
  });
  document.addEventListener('keydown', function (event) {
    if (button.hidden && (event.key === 'Enter' || event.key === 'f' ||
        event.key === 'F' || event.keyCode === 13)) fullscreen();
  });
  document.addEventListener('visibilitychange', tick);
  window.addEventListener('online', function () { nextPoll = 0; retryAt = 0; tick(); });
  window.setInterval(tick, 1000);
  tick();
}());
