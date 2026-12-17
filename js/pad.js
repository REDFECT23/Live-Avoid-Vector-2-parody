(function () {
  'use strict';

  var KEY = 'vw.padBindings';
  var DEFAULTS = { jump: 0, slide: 1, brake: 4, pause: 9 };
  var NAMES = {
    0: 'A / ✕', 1: 'B / ○', 2: 'X / □', 3: 'Y / △',
    4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT',
    8: 'Back', 9: 'Start', 10: 'L3', 11: 'R3',
    12: 'D-Pad ↑', 13: 'D-Pad ↓', 14: 'D-Pad ←', 15: 'D-Pad →'
  };
  var ACTIONS = ['jump', 'slide', 'brake', 'pause'];
  var LABELS = {
    jump: 'Прыжок',
    slide: 'Подкат',
    brake: 'Тормоз',
    pause: 'Пауза'
  };

  var Pad = {
    bindings: {},
    connected: false,
    name: '',
    listening: null,
    lastNote: '',
    onChange: null,
    _prevDown: {},
    _prevBtn: {},
    _prevStick: {}
  };

  function load() {
    var b = {};
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) b = JSON.parse(raw) || {};
    } catch (e) { b = {}; }
    /* fix broken saves: every action gets its own button */
    var used = {};
    for (var i = 0; i < ACTIONS.length; i++) {
      var a = ACTIONS[i];
      var v = (typeof b[a] === 'number' && b[a] >= 0) ? b[a] : DEFAULTS[a];
      if (used[v]) v = DEFAULTS[a];
      if (used[v]) {
        for (var d = 0; d < 16; d++) { if (!used[d]) { v = d; break; } }
      }
      used[v] = true;
      b[a] = v;
    }
    Pad.bindings = b;
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(Pad.bindings)); } catch (e) {}
  }

  Pad.nameOf = function (idx) {
    return NAMES[idx] || ('Кнопка ' + idx);
  };

  Pad.getPad = function () {
    if (!navigator.getGamepads) return null;
    var list = navigator.getGamepads();
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      if (p && p.connected !== false && p.buttons && p.buttons.length) return p;
    }
    return null;
  };

  Pad.actionOf = function (idx) {
    for (var i = 0; i < ACTIONS.length; i++) {
      if (Pad.bindings[ACTIONS[i]] === idx) return ACTIONS[i];
    }
    return null;
  };

  Pad.setBinding = function (action, idx) {
    var other = null;
    for (var i = 0; i < ACTIONS.length; i++) {
      var a = ACTIONS[i];
      if (a !== action && Pad.bindings[a] === idx) other = a;
    }
    if (other) {
      var prev = Pad.bindings[action];
      Pad.bindings[other] = prev;
      Pad.lastNote = '«' + LABELS[other] + '» теперь ' + Pad.nameOf(prev) + ' — кнопки поменялись местами.';
    } else {
      Pad.lastNote = '«' + LABELS[action] + '» → ' + Pad.nameOf(idx);
    }
    Pad.bindings[action] = idx;
    save();
    Pad.listening = null;
    Pad._prevDown = {};
    Pad._prevBtn = {};
    Pad.renderUI();
    if (Pad.onChange) Pad.onChange();
  };

  Pad.reset = function () {
    for (var i = 0; i < ACTIONS.length; i++) Pad.bindings[ACTIONS[i]] = DEFAULTS[ACTIONS[i]];
    save();
    Pad.listening = null;
    Pad._prevDown = {};
    Pad._prevBtn = {};
    Pad.lastNote = 'Вернул управление по умолчанию.';
    Pad.renderUI();
    if (Pad.onChange) Pad.onChange();
  };

  Pad.beginListen = function (action) {
    Pad.listening = action;
    Pad.lastNote = '';
    Pad.renderUI();
  };

  Pad.cancelListen = function () {
    Pad.listening = null;
    Pad.renderUI();
  };

  Pad.summary = function () {
    var parts = [];
    for (var i = 0; i < ACTIONS.length; i++) {
      parts.push(LABELS[ACTIONS[i]] + ' — ' + Pad.nameOf(Pad.bindings[ACTIONS[i]]));
    }
    return 'Сейчас: ' + parts.join(' · ');
  };

  Pad.renderUI = function () {
    var rows = document.querySelectorAll('.bind-btn');
    for (var i = 0; i < rows.length; i++) {
      var a = rows[i].getAttribute('data-action');
      if (Pad.listening === a) rows[i].textContent = 'нажми кнопку…';
      else rows[i].textContent = Pad.nameOf(Pad.bindings[a]);
      rows[i].classList.toggle('listening', Pad.listening === a);
    }
    var rowsWrap = document.querySelectorAll('.bind-row');
    for (var j = 0; j < rowsWrap.length; j++) {
      var act = rowsWrap[j].getAttribute('data-action');
      rowsWrap[j].classList.toggle('active', Pad.listening === act);
    }
    var st = document.getElementById('padStatus');
    if (st) {
      if (Pad.listening) {
        st.textContent = 'Слушаю геймпад… нажми любую кнопку. ESC — отмена.';
      } else if (Pad.connected) {
        st.textContent = 'Геймпад: ' + (Pad.name || 'подключён');
      } else {
        st.textContent = 'Геймпад не подключён. Нажми кнопку на нём, чтобы браузер его увидел.';
      }
    }
    var sm = document.getElementById('bindSummary');
    if (sm) sm.textContent = Pad.summary();
    var nt = document.getElementById('padNote');
    if (nt) nt.textContent = Pad.lastNote || '';
  };

  Pad.poll = function () {
    var out = {
      jumpPressed: false, jumpHeld: false,
      slideHeld: false, brakeHeld: false,
      pausePressed: false
    };
    var gp = Pad.getPad();
    if (!gp) {
      Pad.connected = false;
      return out;
    }
    if (!Pad.connected) {
      Pad.connected = true;
      Pad.name = gp.id || '';
      Pad.renderUI();
    }

    var buttons = gp.buttons || [];
    var down = {};
    for (var i = 0; i < buttons.length; i++) {
      var b = buttons[i];
      var pressed = b && (typeof b === 'object' ? (b.pressed || b.value > 0.5) : b > 0.5);
      down[i] = !!pressed;
    }

    /* listening for a new binding */
    if (Pad.listening) {
      for (var k = 0; k < buttons.length; k++) {
        if (down[k] && !Pad._prevBtn[k]) {
          Pad.setBinding(Pad.listening, k);
          Pad._prevBtn = down;
          return out;
        }
      }
      Pad._prevBtn = down;
      return out;
    }

    /* live tester: show the last pressed button */
    for (var t = 0; t < buttons.length; t++) {
      if (down[t] && !Pad._prevBtn[t]) {
        var act = Pad.actionOf(t);
        var el = document.getElementById('padTest');
        if (el) {
          el.textContent = 'Нажата кнопка: ' + Pad.nameOf(t) + (act ? '  →  ' + LABELS[act] : '  (не назначена)');
        }
      }
    }
    Pad._prevBtn = down;

    var axes = gp.axes || [];
    var stickDown = axes.length > 1 && axes[1] > 0.6;
    var stickUp = axes.length > 1 && axes[1] < -0.65;

    out.jumpHeld = !!down[Pad.bindings.jump] || stickUp;
    out.slideHeld = !!down[Pad.bindings.slide] || stickDown;
    out.brakeHeld = !!down[Pad.bindings.brake];
    out.jumpPressed = (out.jumpHeld && !Pad._prevDown.jump);
    out.pausePressed = !!down[Pad.bindings.pause] && !Pad._prevDown.pause;

    Pad._prevDown.jump = out.jumpHeld;
    Pad._prevDown.pause = !!down[Pad.bindings.pause];

    return out;
  };

  Pad.bindUI = function () {
    var rows = document.querySelectorAll('.bind-row');
    for (var i = 0; i < rows.length; i++) {
      (function (row) {
        var action = row.getAttribute('data-action');
        row.addEventListener('click', function (e) {
          e.preventDefault();
          if (Pad.listening === action) Pad.cancelListen();
          else Pad.beginListen(action);
        });
      })(rows[i]);
    }

    var rb = document.getElementById('bindReset');
    if (rb) rb.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      Pad.reset();
    });

    window.addEventListener('gamepadconnected', function (e) {
      Pad.connected = true;
      Pad.name = (e.gamepad && e.gamepad.id) || '';
      Pad.renderUI();
    });
    window.addEventListener('gamepaddisconnected', function () {
      Pad.connected = false;
      Pad.renderUI();
    });

    Pad.renderUI();
  };

  Pad.init = function () {
    load();
    Pad.bindUI();
    var gp = Pad.getPad();
    Pad.connected = !!gp;
    if (gp) Pad.name = gp.id || '';
    Pad.renderUI();
  };

  window.Pad = Pad;
})();
