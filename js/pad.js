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
    jump: 'Прыжок / зацеп',
    slide: 'Подкат',
    brake: 'Тормоз',
    pause: 'Пауза'
  };

  var Pad = {
    bindings: {},
    connected: false,
    name: '',
    listening: null,
    onChange: null,
    _prevDown: {},
    _prevBtn: {}
  };

  function load() {
    var b = {};
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) b = JSON.parse(raw) || {};
    } catch (e) { b = {}; }
    for (var i = 0; i < ACTIONS.length; i++) {
      var a = ACTIONS[i];
      b[a] = (typeof b[a] === 'number') ? b[a] : DEFAULTS[a];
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
      if (list[i] && list[i].connected) return list[i];
    }
    return null;
  };

  Pad.setBinding = function (action, idx) {
    Pad.bindings[action] = idx;
    save();
    Pad.renderUI();
    if (Pad.onChange) Pad.onChange();
  };

  Pad.beginListen = function (action) {
    Pad.listening = action;
    Pad.renderUI();
  };

  Pad.cancelListen = function () {
    Pad.listening = null;
    Pad.renderUI();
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
          Pad.listening = null;
          Pad.renderUI();
          break;
        }
      }
      Pad._prevBtn = down;
      return out;
    }
    Pad._prevBtn = down;

    var axes = gp.axes || [];
    var stickDown = axes.length > 1 && axes[1] > 0.55;

    out.jumpHeld = !!down[Pad.bindings.jump];
    out.slideHeld = !!down[Pad.bindings.slide] || stickDown;
    out.brakeHeld = !!down[Pad.bindings.brake];
    out.jumpPressed = !!down[Pad.bindings.jump] && !Pad._prevDown.jump;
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
    Pad.connected = !!Pad.getPad();
    if (Pad.connected) Pad.name = Pad.getPad().id || '';
    Pad.renderUI();
  };

  window.Pad = Pad;
})();
