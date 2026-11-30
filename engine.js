/*!
 * NOVA · 计算引擎
 * 手写词法分析 + 递归下降语法分析，不依赖 eval。
 * 支持：四则运算、幂、阶乘、百分比、括号、隐式乘法、
 *       sin/cos/tan/asin/acos/atan/ln/log/√/abs、常数 π / e。
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CalcEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const PI = Math.PI;
  const E = Math.E;
  const TAU = Math.PI * 2;

  class CalcError extends Error {
    constructor(message) {
      super(message);
      this.name = 'CalcError';
    }
  }

  const CONSTANTS = {
    pi: PI,
    'π': PI,
    e: E,
    tau: TAU,
    'τ': TAU
  };

  const toRad = (x, deg) => (deg ? (x * PI) / 180 : x);
  const fromRad = (x, deg) => (deg ? (x * 180) / PI : x);

  const FUNCS = {
    sin: (x, deg) => Math.sin(toRad(x, deg)),
    cos: (x, deg) => Math.cos(toRad(x, deg)),
    tan: (x, deg) => {
      if (deg) {
        const m = ((x % 180) + 180) % 180;
        if (Math.abs(m - 90) < 1e-9) throw new CalcError('tan 在该角度无定义');
      }
      const v = Math.tan(toRad(x, deg));
      if (!isFinite(v) || Math.abs(v) > 1e15) throw new CalcError('tan 在该角度无定义');
      return v;
    },
    asin: (x, deg) => {
      if (x < -1 || x > 1) throw new CalcError('asin 的定义域为 −1 ~ 1');
      return fromRad(Math.asin(x), deg);
    },
    acos: (x, deg) => {
      if (x < -1 || x > 1) throw new CalcError('acos 的定义域为 −1 ~ 1');
      return fromRad(Math.acos(x), deg);
    },
    atan: (x, deg) => fromRad(Math.atan(x), deg),
    ln: (x) => {
      if (x <= 0) throw new CalcError('对数的真数必须大于 0');
      return Math.log(x);
    },
    log: (x) => {
      if (x <= 0) throw new CalcError('对数的真数必须大于 0');
      return Math.log10(x);
    },
    log2: (x) => {
      if (x <= 0) throw new CalcError('对数的真数必须大于 0');
      return Math.log2(x);
    },
    sqrt: (x) => {
      if (x < 0) throw new CalcError('负数不能开平方');
      return Math.sqrt(x);
    },
    cbrt: (x) => Math.cbrt(x),
    abs: (x) => Math.abs(x),
    exp: (x) => Math.exp(x),
    round: (x) => Math.round(x),
    floor: (x) => Math.floor(x),
    ceil: (x) => Math.ceil(x)
  };

  /* ---------------------------------- 词法 ---------------------------------- */

  const NUMBER_CHAR = /[0-9.]/;
  const IDENT_CHAR = /[A-Za-z\u03c0\u03c4\u00b5]/;

  function tokenize(input) {
    const s = String(input)
      .replace(/\s+/g, '')
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/[−–—]/g, '-')
      .replace(/，/g, ',');
    const tokens = [];
    let i = 0;

    while (i < s.length) {
      const c = s[i];

      if (NUMBER_CHAR.test(c)) {
        const start = i;
        let dots = 0;
        while (i < s.length && NUMBER_CHAR.test(s[i])) {
          if (s[i] === '.') dots++;
          i++;
        }
        if (dots > 1) throw new CalcError('数字格式有误');
        if (s.slice(start, i) === '.') throw new CalcError('数字格式有误');

        // 科学计数法：1e3、2.5e-7（e 后面必须紧跟数字，否则 e 视为常数）
        if (s[i] === 'e' || s[i] === 'E') {
          const eIndex = i;
          let j = i + 1;
          let sign = 1;
          if (s[j] === '+' || s[j] === '-') {
            sign = s[j] === '-' ? -1 : 1;
            j++;
          }
          if (/[0-9]/.test(s[j] || '')) {
            const expStart = j;
            while (j < s.length && /[0-9]/.test(s[j])) j++;
            const exp = sign * parseInt(s.slice(expStart, j), 10);
            const mantissa = parseFloat(s.slice(start, eIndex));
            i = j;
            tokens.push({ type: 'num', value: mantissa * Math.pow(10, exp) });
            continue;
          }
        }

        tokens.push({ type: 'num', value: parseFloat(s.slice(start, i)) });
        continue;
      }

      if (IDENT_CHAR.test(c)) {
        const start = i;
        while (i < s.length && IDENT_CHAR.test(s[i])) i++;
        tokens.push({ type: 'ident', value: s.slice(start, i) });
        continue;
      }

      if ('+-*/^!%(),'.includes(c)) {
        tokens.push({ type: 'op', value: c });
        i++;
        continue;
      }

      throw new CalcError(`无法识别的字符「${c}」`);
    }

    return tokens;
  }

  /* -------------------------------- 语法分析 -------------------------------- */

  function parse(tokens) {
    let pos = 0;
    const peek = () => tokens[pos];
    const eat = (v) => {
      if (peek() && peek().value === v) {
        pos++;
        return true;
      }
      return false;
    };

    function expression() {
      let left = term();
      while (peek() && (peek().value === '+' || peek().value === '-')) {
        const op = tokens[pos++].value;
        left = { t: 'bin', op, l: left, r: term() };
      }
      return left;
    }

    function startsValue(tok) {
      return !!tok && (tok.type === 'num' || tok.type === 'ident' || tok.value === '(');
    }

    function term() {
      let left = unary();
      while (peek()) {
        const tok = peek();
        if (tok.value === '*' || tok.value === '/') {
          pos++;
          left = { t: 'bin', op: tok.value, l: left, r: unary() };
        } else if (startsValue(tok)) {
          // 隐式乘法：2π、3(4+5)、(1+2)(3+4)
          left = { t: 'bin', op: '*', l: left, r: unary() };
        } else {
          break;
        }
      }
      return left;
    }

    function unary() {
      const tok = peek();
      if (tok && tok.value === '-') {
        pos++;
        return { t: 'un', op: '-', e: unary() };
      }
      if (tok && tok.value === '+') {
        pos++;
        return unary();
      }
      return power();
    }

    function power() {
      const base = postfix();
      if (peek() && peek().value === '^') {
        pos++;
        return { t: 'bin', op: '^', l: base, r: unary() };
      }
      return base;
    }

    function postfix() {
      let node = primary();
      while (peek() && (peek().value === '!' || peek().value === '%')) {
        node = { t: 'post', op: tokens[pos++].value, e: node };
      }
      return node;
    }

    function primary() {
      const tok = peek();
      if (!tok) throw new CalcError('表达式不完整');

      if (tok.type === 'num') {
        pos++;
        return { t: 'num', v: tok.value };
      }

      if (tok.value === '(') {
        pos++;
        const node = expression();
        if (!eat(')')) throw new CalcError('缺少右括号');
        return node;
      }

      if (tok.type === 'ident') {
        pos++;
        const name = tok.value.toLowerCase();
        if (Object.prototype.hasOwnProperty.call(CONSTANTS, name)) {
          return { t: 'const', name };
        }
        if (!Object.prototype.hasOwnProperty.call(FUNCS, name)) {
          throw new CalcError(`未知符号「${tok.value}」`);
        }
        let arg;
        if (peek() && peek().value === '(') {
          pos++;
          arg = expression();
          if (!eat(')')) throw new CalcError('缺少右括号');
        } else {
          arg = unary();
        }
        return { t: 'fn', name, arg };
      }

      throw new CalcError('表达式有误');
    }

    const ast = expression();
    if (pos < tokens.length) {
      throw new CalcError(`多余的内容「${tokens[pos].value}」`);
    }
    return ast;
  }

  /* --------------------------------- 求值 --------------------------------- */

  function factorial(n) {
    if (!Number.isInteger(n)) throw new CalcError('阶乘仅支持非负整数');
    if (n < 0) throw new CalcError('阶乘仅支持非负整数');
    if (n > 170) throw new CalcError('阶乘结果超出范围');
    let r = 1;
    for (let i = 2; i <= n; i++) r *= i;
    return r;
  }

  const isPercent = (node) => node && node.t === 'post' && node.op === '%';

  function evaluate(node, deg) {
    switch (node.t) {
      case 'num':
        return node.v;

      case 'const':
        return CONSTANTS[node.name];

      case 'un':
        return -evaluate(node.e, deg);

      case 'post': {
        const v = evaluate(node.e, deg);
        return node.op === '!' ? factorial(v) : v / 100;
      }

      case 'fn': {
        const v = evaluate(node.arg, deg);
        return FUNCS[node.name](v, deg);
      }

      case 'bin': {
        const { op } = node;
        const left = evaluate(node.l, deg);

        // 百分比语义：200 + 10% → 220，200 − 10% → 180
        if ((op === '+' || op === '-') && isPercent(node.r)) {
          const p = evaluate(node.r.e, deg) / 100;
          return op === '+' ? left + left * p : left - left * p;
        }

        if (op === '*' && isPercent(node.r)) {
          return left * (evaluate(node.r.e, deg) / 100);
        }
        if (op === '/' && isPercent(node.r)) {
          return left / (evaluate(node.r.e, deg) / 100);
        }

        const right = evaluate(node.r, deg);

        switch (op) {
          case '+':
            return left + right;
          case '-':
            return left - right;
          case '*':
            return left * right;
          case '/':
            if (right === 0) throw new CalcError('不能除以 0');
            return left / right;
          case '^': {
            const v = Math.pow(left, right);
            if (Number.isNaN(v)) throw new CalcError('幂运算无实数值');
            return v;
          }
          default:
            throw new CalcError('未知运算符');
        }
      }

      default:
        throw new CalcError('表达式有误');
    }
  }

  /* -------------------------------- 对外 API -------------------------------- */

  function computeSafe(expression, opts) {
    const deg = (opts && opts.angle) === 'deg';
    const tokens = tokenize(expression);
    if (!tokens.length) throw new CalcError('表达式为空');
    const ast = parse(tokens);
    const value = evaluate(ast, deg);
    if (typeof value !== 'number' || Number.isNaN(value)) {
      throw new CalcError('无法得到有效数值');
    }
    if (!isFinite(value)) throw new CalcError('结果超出可表示范围');
    return value;
  }

  function trimZeros(s) {
    return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s;
  }

  function group(intPart) {
    return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  /** 数值 → 展示字符串（15 位精度 → 12 位小数，自动分组 / 科学计数） */
  function format(n, opts) {
    const useGroup = !opts || opts.group !== false;
    if (typeof n !== 'number' || Number.isNaN(n)) return '错误';
    if (!isFinite(n)) return n > 0 ? '∞' : '−∞';
    if (Object.is(n, -0)) n = 0;

    const r = Number(n.toPrecision(15));
    const abs = Math.abs(r);

    if (r === 0) return '0';

    if (abs >= 1e15 || abs < 1e-9) {
      const [m, ex] = r.toExponential(8).split('e');
      const mantissa = trimZeros(m);
      const sign = ex[0] === '-' ? '−' : '+';
      const exp = ex.replace(/^[+-]/, '');
      return `${mantissa}e${sign}${exp}`;
    }

    let s;
    if (abs < 1) {
      // 小数：最多 12 位小数，规避 0.1 + 0.2 这类浮点噪声
      s = trimZeros(r.toFixed(12));
    } else if (Number.isInteger(r)) {
      s = String(r);
    } else {
      s = trimZeros(r.toFixed(10));
    }

    const neg = s.startsWith('-');
    const body = neg ? s.slice(1) : s;
    const [ip, fp] = body.split('.');
    const intPart = useGroup ? group(ip) : ip;
    return (neg ? '−' : '') + intPart + (fp ? '.' + fp : '');
  }

  /** 数值 → 可继续参与输入的纯文本（无分组、无负号美化） */
  function toPlain(n) {
    if (typeof n !== 'number' || !isFinite(n)) return '0';
    return format(n, { group: false }).replace(/−/g, '-');
  }

  return {
    CalcError,
    compute: computeSafe,
    format,
    toPlain,
    tokenize,
    parse
  };
});
