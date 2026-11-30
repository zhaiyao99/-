/*!
 * NOVA · 交互层
 */
(function () {
  'use strict';

  const E = window.CalcEngine;
  const $ = (sel) => document.querySelector(sel);

  const STORAGE = {
    history: 'nova.history.v1',
    theme: 'nova.theme.v1',
    angle: 'nova.angle.v1',
    sci: 'nova.sci.v1'
  };

  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (err) {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch (err) {
        /* 隐私模式下忽略 */
      }
    }
  };

  const els = {
    card: $('.calc-card'),
    display: $('#display'),
    exprLine: $('#exprLine'),
    exprText: $('#exprText'),
    caret: $('#caret'),
    result: $('#result'),
    resultLine: $('#resultLine'),
    liveDot: $('#liveDot'),
    angleBtn: $('#angleBtn'),
    angleLabel: $('#angleLabel'),
    copyBtn: $('#copyBtn'),
    themeBtn: $('#themeBtn'),
    sciBtn: $('#sciBtn'),
    sciWrap: $('#sciWrap'),
    sciPanel: $('#sciPanel'),
    keypad: $('#keypad'),
    historyList: $('#historyList'),
    historyEmpty: $('#historyEmpty'),
    historyCount: $('#historyCount'),
    clearHistory: $('#clearHistory'),
    toast: $('#toast')
  };

  const savedHistory = store.get(STORAGE.history, []);
  const state = {
    expr: '',
    evaluated: false,
    stale: false,
    flashError: false,
    errorText: null,
    display: '0',
    lastValue: 0,
    angle: store.get(STORAGE.angle, 'DEG') === 'RAD' ? 'RAD' : 'DEG',
    theme: store.get(STORAGE.theme, 'dark') === 'light' ? 'light' : 'dark',
    sci: store.get(STORAGE.sci, true) !== false,
    history: Array.isArray(savedHistory) ? savedHistory.filter((h) => h && typeof h === 'object') : []
  };

  /* ------------------------------ 表达式工具 ------------------------------ */

  const VALUE_END = /[\d)π!%e]$/;
  // 只有「非数字结尾」才需要补乘号：2π、3(、5sin(
  const IMPLICIT_END = /[)π!%e]$/;
  const FUNCTION_SUFFIXES = [
    'sqrt(', 'sin(', 'cos(', 'tan(', 'asin(', 'acos(', 'atan(',
    'ln(', 'log(', 'abs(', 'exp('
  ];

  function beautify(expr) {
    return expr
      .replace(/sqrt\(/g, '√(')
      .replace(/\*/g, '×')
      .replace(/\//g, '÷')
      .replace(/-/g, '−');
  }

  function prepareForEval(expr) {
    let t = expr.replace(/[+\-*/^]+$/, '');
    let open = 0;
    for (const ch of t) {
      if (ch === '(') open++;
      else if (ch === ')') open = Math.max(0, open - 1);
    }
    if (open > 0) t += ')'.repeat(open);
    return t;
  }

  function evaluatePrepared(prepared) {
    if (!prepared) return null;
    try {
      const value = E.compute(prepared, { angle: state.angle === 'DEG' ? 'deg' : 'rad' });
      return { value, text: E.format(value) };
    } catch (err) {
      return { error: err.message || '无法计算' };
    }
  }

  function evaluateExpr(expr) {
    return evaluatePrepared(prepareForEval(expr).trim());
  }

  /* -------------------------------- 渲染 -------------------------------- */

  function fitResult() {
    const len = els.result.textContent.length;
    const base = window.innerWidth < 520 ? 44 : 52;
    let size = base;
    if (len > 8) size = base * 0.88;
    if (len > 11) size = base * 0.75;
    if (len > 15) size = base * 0.62;
    if (len > 20) size = base * 0.52;
    if (len > 26) size = base * 0.44;
    if (len > 34) size = base * 0.36;
    els.result.style.fontSize = size.toFixed(1) + 'px';
  }

  function render() {
    const pretty = beautify(state.expr);
    els.exprText.textContent = state.evaluated && pretty ? pretty + ' =' : pretty;
    els.exprLine.classList.toggle('is-error', state.flashError);
    els.exprLine.scrollLeft = els.exprLine.scrollWidth;

    els.caret.classList.toggle('is-hidden', state.evaluated);
    els.liveDot.classList.toggle('on', Boolean(state.expr) && !state.evaluated);

    els.result.textContent = state.display;
    els.result.classList.toggle('is-live', !state.evaluated && Boolean(state.expr));
    els.result.classList.toggle('is-stale', Boolean(state.stale));
    els.result.classList.toggle('is-final', state.evaluated);
    els.result.classList.toggle('is-error', Boolean(state.errorText));
    if (state.errorText) els.result.textContent = state.errorText;

    fitResult();
    els.resultLine.scrollLeft = els.resultLine.scrollWidth;
  }

  function refreshLive() {
    if (state.evaluated) {
      state.display = E.format(state.lastValue);
      state.stale = false;
      render();
      return;
    }
    if (!state.expr) {
      state.display = '0';
      state.stale = false;
      render();
      return;
    }
    const res = evaluateExpr(state.expr);
    if (res && !res.error) {
      state.display = res.text;
      state.stale = false;
    } else {
      state.stale = true;
    }
    render();
  }

  function resetExpression() {
    state.expr = '';
    state.evaluated = false;
    state.stale = false;
    state.errorText = null;
  }

  /* -------------------------------- 提示 -------------------------------- */

  function announce(message) {
    const node = document.getElementById('srStatus');
    if (node) node.textContent = message;
  }

  let toastTimer = null;
  function toast(message, isError) {
    els.toast.textContent = message;
    els.toast.classList.toggle('error', Boolean(isError));
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), isError ? 2600 : 1700);
  }

  function showCalcError(message) {
    state.errorText = '无法计算';
    render();
    toast(message, true);
    announce(message);
    els.card.classList.remove('shake');
    void els.card.offsetWidth;
    els.card.classList.add('shake');
    clearTimeout(showCalcError._t);
    showCalcError._t = setTimeout(() => {
      state.errorText = null;
      render();
    }, 1300);
  }

  /* -------------------------------- 输入 -------------------------------- */

  function detachFromResult() {
    if (state.evaluated) {
      state.expr = '';
      state.evaluated = false;
      state.stale = false;
    }
  }

  function insertDigit(digit) {
    detachFromResult();
    if (IMPLICIT_END.test(state.expr)) state.expr += '*';
    const zeroPattern = /(^|[+\-*/^(])0$/;
    if (zeroPattern.test(state.expr)) {
      state.expr = state.expr.replace(zeroPattern, (m, prefix) => prefix + digit);
    } else {
      state.expr += digit;
    }
  }

  function insertDot() {
    detachFromResult();
    const s = state.expr;
    if (!s) {
      state.expr = '0.';
      return;
    }
    const tail = s.match(/[\d.]+$/);
    if (tail && tail[0].includes('.')) return;
    if (tail) state.expr = s + '.';
    else if (IMPLICIT_END.test(s)) state.expr = s + '*0.';
    else state.expr = s + '0.';
  }

  function insertOperator(op) {
    if (state.evaluated) {
      state.expr = E.toPlain(state.lastValue);
      state.evaluated = false;
      state.stale = false;
    }
    if (!state.expr) {
      if (op === '-') state.expr = '-';
      return;
    }
    const stripped = state.expr.replace(/[+\-*/^]+$/, '');
    if (!stripped) {
      state.expr = op === '-' ? '-' : '';
      return;
    }
    const trailing = state.expr.slice(stripped.length);
    // 10^-3、2*-3 这类「运算符 + 负号」要保留
    if (op === '-' && trailing.length === 1 && '*/^'.includes(trailing)) {
      state.expr += '-';
      return;
    }
    state.expr = stripped + op;
  }

  function insertFunction(token) {
    if (state.evaluated) {
      state.expr = E.toPlain(state.lastValue);
      state.evaluated = false;
      state.stale = false;
    }
    if (VALUE_END.test(state.expr)) state.expr += '*';
    state.expr += token;
  }

  function insertConstant(token) {
    detachFromResult();
    if (VALUE_END.test(state.expr)) state.expr += '*';
    state.expr += token;
  }

  function insertPowerSuffix(suffix) {
    if (state.evaluated) {
      state.expr = E.toPlain(state.lastValue);
      state.evaluated = false;
      state.stale = false;
    }
    if (VALUE_END.test(state.expr) || state.expr.endsWith(')')) {
      state.expr += suffix;
    }
  }

  function insertPostfix(token) {
    if (state.evaluated) {
      state.expr = E.toPlain(state.lastValue);
      state.evaluated = false;
      state.stale = false;
    }
    if (VALUE_END.test(state.expr)) state.expr += token;
  }

  function insertParen(which) {
    if (which === '(') {
      detachFromResult();
      if (VALUE_END.test(state.expr)) state.expr += '*';
      state.expr += '(';
      return;
    }
    let open = 0;
    for (const ch of state.expr) {
      if (ch === '(') open++;
      else if (ch === ')') open = Math.max(0, open - 1);
    }
    if (open > 0 && VALUE_END.test(state.expr)) state.expr += ')';
  }

  function insertRaw(text) {
    detachFromResult();
    if (VALUE_END.test(state.expr)) state.expr += '*';
    state.expr += text;
  }

  function backspace() {
    if (state.evaluated || state.errorText) {
      resetExpression();
      state.display = '0';
      render();
      return;
    }
    if (!state.expr) return;
    const suffix = FUNCTION_SUFFIXES.find((s) => state.expr.endsWith(s));
    state.expr = suffix
      ? state.expr.slice(0, -suffix.length)
      : state.expr.slice(0, -1);
    if (suffix && /[\d)π!%e]\*$/.test(state.expr)) state.expr = state.expr.slice(0, -1);
    pickUpFromExpression();
  }

  function clearAll() {
    resetExpression();
    state.display = '0';
    render();
  }

  function toggleSign() {
    if (state.evaluated) {
      state.expr = E.toPlain(-state.lastValue);
      state.evaluated = false;
      state.stale = false;
      pickUpFromExpression();
      return;
    }
    const s = state.expr;
    if (!s) {
      state.expr = '-';
    } else if (/^-?\d*\.?\d+$/.test(s)) {
      state.expr = s.startsWith('-') ? s.slice(1) : '-' + s;
    } else if (s.startsWith('-(') && s.endsWith(')')) {
      state.expr = s.slice(2, -1);
    } else {
      state.expr = '-(' + s + ')';
    }
    pickUpFromExpression();
  }

  function pickUpFromExpression() {
    state.errorText = null;
    refreshLive();
  }

  function insertAnswer() {
    insertRaw(E.toPlain(state.lastValue));
  }

  function pushHistory(exprText, value) {
    const pretty = beautify(exprText);
    const display = E.format(value);
    const first = state.history[0];
    if (first && first.expr === pretty && first.display === display) return;

    state.history.unshift({ expr: pretty, display, raw: value, at: Date.now() });
    if (state.history.length > 80) state.history.length = 80;
    store.set(STORAGE.history, state.history);
    renderHistory();
  }

  function equals() {
    if (!state.expr.trim()) return;
    const prepared = prepareForEval(state.expr).trim();
    const res = evaluatePrepared(prepared);
    if (!res || res.error) {
      showCalcError(res ? res.error : '表达式为空');
      return;
    }
    state.expr = prepared;
    state.errorText = null;
    state.evaluated = true;
    state.stale = false;
    state.lastValue = res.value;
    state.display = res.text;
    pushHistory(prepared, res.value);
    announce(`${beautify(prepared)} 等于 ${res.text}`);
    render();

    els.result.classList.remove('is-final');
    void els.result.offsetWidth;
    els.result.classList.add('is-final');
  }

  /* ------------------------------ 历史记录 ------------------------------ */

  function renderHistory() {
    els.historyList.innerHTML = '';
    const count = state.history.length;
    els.historyCount.textContent = String(Math.min(count, 99));
    els.historyEmpty.style.display = count ? 'none' : 'flex';
    els.historyList.style.display = count ? 'flex' : 'none';
    els.clearHistory.disabled = count === 0;

    const frag = document.createDocumentFragment();
    state.history.forEach((entry, index) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'history-item';
      item.dataset.index = String(index);
      item.style.animationDelay = Math.min(index, 8) * 18 + 'ms';
      item.title = '载入该结果';

      const expr = document.createElement('span');
      expr.className = 'h-expr';
      expr.textContent = entry.expr;

      const val = document.createElement('span');
      val.className = 'h-val';
      val.textContent = entry.display;

      item.append(expr, val);
      frag.appendChild(item);
    });
    els.historyList.appendChild(frag);
  }

  /* -------------------------------- 复制 -------------------------------- */

  function legacyCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
    } catch (err) {
      /* noop */
    }
    document.body.removeChild(ta);
  }

  async function copyResult() {
    if (state.errorText) {
      toast('当前没有可复制的结果', true);
      return;
    }
    const text = state.display.replace(/,/g, '').replace(/−/g, '-');
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        legacyCopy(text);
      }
      toast('已复制  ' + state.display);
    } catch (err) {
      legacyCopy(text);
      toast('已复制  ' + state.display);
    }
  }

  /* -------------------------------- 主题 -------------------------------- */

  function applyTheme() {
    document.documentElement.dataset.theme = state.theme;
    els.themeBtn.setAttribute(
      'aria-label',
      state.theme === 'dark' ? '切换为浅色主题' : '切换为深色主题'
    );
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', state.theme === 'dark' ? '#06070a' : '#eceef5');
  }

  function applyAngle() {
    els.angleLabel.textContent = state.angle;
    els.angleBtn.setAttribute('aria-label', `角度单位：${state.angle}，点击切换`);
  }

  function applySci() {
    els.card.classList.toggle('sci-off', !state.sci);
    els.sciBtn.setAttribute('aria-pressed', String(state.sci));
  }

  /* -------------------------------- 按键 -------------------------------- */

  function flashKey(key) {
    const el = document.querySelector(`.key[data-key="${key}"]`);
    if (!el) return;
    el.classList.add('is-pressed');
    setTimeout(() => el.classList.remove('is-pressed'), 130);
  }

  function handleAction(btn) {
    const { insert, action } = btn.dataset;

    if (insert) {
      if (/^\d$/.test(insert)) insertDigit(insert);
      else if (insert === '.') insertDot();
      else if (insert === '+' || insert === '-' || insert === '*' || insert === '/')
        insertOperator(insert);
      else if (insert === '(' || insert === ')') insertParen(insert);
      else if (insert === '%' || insert === '!') insertPostfix(insert);
      else if (insert === '^') insertOperator('^');
      else if (insert === '^2' || insert === '^-1') insertPowerSuffix(insert);
      else if (insert === 'π' || insert === 'e') insertConstant(insert);
      else insertFunction(insert);
      pickUpFromExpression();
      return;
    }

    switch (action) {
      case 'clear':
        clearAll();
        break;
      case 'back':
        backspace();
        break;
      case 'equals':
        equals();
        break;
      case 'sign':
        toggleSign();
        break;
      case 'ans':
        insertAnswer();
        pickUpFromExpression();
        break;
      default:
        break;
    }
  }

  function bindEvents() {
    document.querySelectorAll('.key').forEach((btn) => {
      btn.addEventListener('click', () => handleAction(btn));
    });

    // 涟漪
    els.card.addEventListener('pointerdown', (e) => {
      const key = e.target.closest('.key');
      if (!key) return;
      const rect = key.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height) * 1.7;
      const ripple = document.createElement('span');
      ripple.className = 'ripple';
      ripple.style.width = ripple.style.height = size + 'px';
      ripple.style.left = e.clientX - rect.left + 'px';
      ripple.style.top = e.clientY - rect.top + 'px';
      key.appendChild(ripple);
      setTimeout(() => ripple.remove(), 560);
    });

    els.angleBtn.addEventListener('click', () => {
      state.angle = state.angle === 'DEG' ? 'RAD' : 'DEG';
      store.set(STORAGE.angle, state.angle);
      applyAngle();
      pickUpFromExpression();
    });

    els.themeBtn.addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      store.set(STORAGE.theme, state.theme);
      applyTheme();
    });

    els.sciBtn.addEventListener('click', () => {
      state.sci = !state.sci;
      store.set(STORAGE.sci, state.sci);
      applySci();
    });

    els.copyBtn.addEventListener('click', copyResult);

    els.clearHistory.addEventListener('click', () => {
      if (!state.history.length) return;
      state.history = [];
      store.set(STORAGE.history, state.history);
      renderHistory();
      toast('历史记录已清空');
    });

    els.historyList.addEventListener('click', (e) => {
      const item = e.target.closest('.history-item');
      if (!item) return;
      const entry = state.history[Number(item.dataset.index)];
      if (!entry) return;
      state.expr = E.toPlain(entry.raw);
      state.evaluated = false;
      state.stale = false;
      state.errorText = null;
      pickUpFromExpression();
      els.result.classList.remove('is-final');
      void els.result.offsetWidth;
      els.result.classList.add('is-final');
    });

    // 滚动 / 缩放后重新适配字号
    window.addEventListener('resize', fitResult);

    // 键盘
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key;

      if (/^\d$/.test(key)) {
        e.preventDefault();
        insertDigit(key);
        pickUpFromExpression();
        flashKey(key);
        return;
      }

      const simple = { '.': insertDot, ',': insertDot };
      if (simple[key]) {
        e.preventDefault();
        simple[key]();
        pickUpFromExpression();
        flashKey('.');
        return;
      }

      if (key === '+' || key === '-' || key === '*' || key === '/' || key === '^') {
        e.preventDefault();
        insertOperator(key);
        pickUpFromExpression();
        flashKey(key);
        return;
      }

      if (key === 'x' || key === 'X' || key === '×') {
        e.preventDefault();
        insertOperator('*');
        pickUpFromExpression();
        flashKey('*');
        return;
      }

      if (key === '(' || key === ')') {
        e.preventDefault();
        insertParen(key);
        pickUpFromExpression();
        return;
      }

      if (key === '%' || key === '!') {
        e.preventDefault();
        insertPostfix(key);
        pickUpFromExpression();
        return;
      }

      if (key === 'Enter' || key === '=') {
        e.preventDefault();
        equals();
        flashKey('Enter');
        return;
      }

      if (key === 'Backspace') {
        e.preventDefault();
        backspace();
        flashKey('Backspace');
        return;
      }

      if (key === 'Escape' || key === 'Delete') {
        e.preventDefault();
        clearAll();
        flashKey('Escape');
        return;
      }

      if (key === 'c' || key === 'C') {
        e.preventDefault();
        clearAll();
        flashKey('Escape');
      }
    });
  }

  /* -------------------------------- 启动 -------------------------------- */

  applyTheme();
  applyAngle();
  applySci();
  renderHistory();
  bindEvents();
  refreshLive();
})();
