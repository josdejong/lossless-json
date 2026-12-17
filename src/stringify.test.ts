import Decimal from 'decimal.js'
import { expect, test } from 'vitest'
import { LosslessNumber, type NumberStringifier, parse, stringify } from './index'
import type { GenericObject } from './types'

// helper function to create a lossless number
function lln(value: string) {
  return new LosslessNumber(value)
}

test('stringify', () => {
  expect(stringify(undefined)).toEqual(undefined)
  expect(stringify(() => {})).toEqual(undefined)
  expect(stringify(Symbol('test'))).toEqual(undefined)

  expect(stringify(null)).toEqual('null')

  expect(stringify(true)).toEqual('true')
  expect(stringify(false)).toEqual('false')
  expect(stringify(new Boolean(true))).toEqual('true')
  expect(stringify(new Boolean(false))).toEqual('false')

  expect(stringify(2.3)).toEqual('2.3')
  expect(stringify(new Number(2.3))).toEqual('2.3')
  expect(stringify(-2.3)).toEqual('-2.3')
  expect(stringify(Number.POSITIVE_INFINITY)).toEqual('null')
  expect(stringify(Number.NaN)).toEqual('null')

  expect(stringify('str')).toEqual('"str"')
  expect(stringify(new String('str'))).toEqual('"str"')
  expect(stringify('"')).toEqual('"\\""')
  expect(stringify('\\')).toEqual('"\\\\"')
  expect(stringify('\b')).toEqual('"\\b"')
  expect(stringify('\f')).toEqual('"\\f"')
  expect(stringify('\n')).toEqual('"\\n"')
  expect(stringify('\r')).toEqual('"\\r"')
  expect(stringify('\t')).toEqual('"\\t"')
  expect(stringify('"\\/\b\f\n\r\t')).toEqual('"\\"\\\\/\\b\\f\\n\\r\\t"')

  // validate expected outcome against native JSON.stringify
  expect(JSON.stringify('"\\/\b\f\n\r\t')).toEqual('"\\"\\\\/\\b\\f\\n\\r\\t"')

  expect(stringify(new Date('2016-02-08T14:00:00Z'))).toEqual('"2016-02-08T14:00:00.000Z"')

  expect(
    stringify([
      2,
      'str',
      null,
      undefined,
      true,
      () => {
        console.log('test')
      }
    ])
  ).toEqual('[2,"str",null,null,true,null]')

  expect(
    stringify({
      a: 2,
      b: 'str',
      c: null,
      d: undefined,
      e: () => {
        console.log('test')
      }
    })
  ).toEqual('{"a":2,"b":"str","c":null}')

  expect(stringify({ '\\\\d': 1 })).toEqual('{"\\\\\\\\d":1}')

  // validate exepected outcome against native JSON.stringify
  expect(JSON.stringify({ '\\\\d': 1 })).toEqual('{"\\\\\\\\d":1}')

  expect(
    stringify({
      a: 2,
      toJSON: () => 'foo'
    })
  ).toEqual('"foo"')

  // TODO: Symbol
  // TODO: ignore non-enumerable properties
})

test('stringify a full JSON object', () => {
  const expected = '{"a":123,"b":"str","c":null,"d":false,"e":[1,2,3]}'
  const json: GenericObject<unknown> = {
    a: lln('123'),
    b: 'str',
    c: null,
    d: false,
    e: [1, 2, 3]
  }

  const stringified = stringify(json)

  expect(stringified).toEqual(expected)
})

test('stringify bigint', () => {
  expect(stringify(123n)).toEqual('123')
  expect(stringify({ bigint: 123n })).toEqual('{"bigint":123}')
})

test('stringify Date', () => {
  expect(stringify([new Date('2022-08-25T09:39:19.288Z')])).toEqual('["2022-08-25T09:39:19.288Z"]')
})

test('stringify Decimal', () => {
  const decimalStringifier: NumberStringifier = {
    test: (value: unknown) => Decimal.isDecimal(value),
    stringify: (value: unknown) => (value as Decimal).toString()
  }
  const numberStringifiers = [decimalStringifier]

  const a = new Decimal('123456789123456789123456789')

  expect(stringify(a, undefined, undefined, numberStringifiers)).toEqual(
    '1.23456789123456789123456789e+26'
  )

  const values = [
    new Decimal('1.23456789123456789123456789e+26'),
    new Decimal('2.3'),
    new Decimal('123')
  ]

  expect(stringify(values, undefined, undefined, numberStringifiers)).toEqual(
    '[1.23456789123456789123456789e+26,2.3,123]'
  )
})

test('should not have a .toJSON method implemented', () => {
  expect('toJSON' in lln('123')).toBe(false)
})

test('should throw an error when the output of a number stringifier is not a number', () => {
  const wrongStringifier = {
    test: (value: unknown) => typeof value === 'number',
    stringify: (value: unknown) => `oopsie${value}` // <-- does not return a valid number
  }

  expect(() => stringify([4], undefined, undefined, [wrongStringifier])).toThrow(
    'Invalid JSON number: output of a number stringifier must be a string containing a JSON number (output: oopsie4)'
  )
})

test('stringify should keep formatting of a lossless number', () => {
  expect(stringify([lln('4.0')])).toEqual('[4.0]')
})

test('stringify with replacer function', () => {
  const json: GenericObject<unknown> = {
    a: 123,
    b: 'str',
    c: null,
    d: false,
    e: [1, 2, 3]
  }

  interface Log {
    context: unknown
    key: string
    value: unknown
  }

  const expected: Log[] = [
    {
      context: { '': { a: 123, b: 'str', c: null, d: false, e: [1, 2, 3] } },
      key: '',
      value: { a: 123, b: 'str', c: null, d: false, e: [1, 2, 3] }
    },
    {
      context: { a: 123, b: 'str', c: null, d: false, e: [1, 2, 3] },
      key: 'a',
      value: 123
    },
    {
      context: { a: 123, b: 'str', c: null, d: false, e: [1, 2, 3] },
      key: 'b',
      value: 'str'
    },
    {
      context: { a: 123, b: 'str', c: null, d: false, e: [1, 2, 3] },
      key: 'c',
      value: null
    },
    {
      context: { a: 123, b: 'str', c: null, d: false, e: [1, 2, 3] },
      key: 'd',
      value: false
    },
    {
      context: { a: 123, b: 'str', c: null, d: false, e: [1, 2, 3] },
      key: 'e',
      value: [1, 2, 3]
    },
    {
      context: [1, 2, 3],
      key: '0',
      value: 1
    },
    {
      context: [1, 2, 3],
      key: '1',
      value: 2
    },
    {
      context: [1, 2, 3],
      key: '2',
      value: 3
    }
  ]

  const logs: Log[] = []
  stringify(json, function (key, value) {
    // @ts-expect-error
    logs.push({ context: this, key, value })
    return value
  })
  expect(logs).toEqual(expected)

  // validate expected outcome against native JSON.stringify
  const logs2: Log[] = []
  JSON.stringify(json, function (key, value) {
    logs2.push({ context: this, key, value })
    return value
  })
  expect(logs2).toEqual(expected)
})

test('stringify with replacer function (2)', () => {
  const json = { a: 123, b: 'str', c: 'ignoreMe' }

  const expected = '{"a":"number:a:123","b":"string:b:str"}'

  function replacer(key: string, value: unknown): unknown {
    if (key === 'c') {
      return undefined
    }

    if (typeof value === 'number') {
      return `number:${key}:${value}`
    }
    if (typeof value === 'string') {
      return `string:${key}:${value}`
    }

    return value
  }

  expect(stringify(json, replacer)).toEqual(expected)

  // validate expected outcome against native JSON.stringify
  expect(JSON.stringify(json, replacer)).toEqual(expected)
})

test('stringify with replacer Array', () => {
  const json = {
    a: 1,
    c: { a: 1, b: 2, c: 3, d: 4 },
    b: [1, 2, 3],
    d: 4,
    42: 'universe'
  }
  const replacer = ['a', 'b', 'c', 42]

  // validate expected outcome against native JSON.stringify
  const expected = '{"a":1,"b":[1,2,3],"c":{"a":1,"b":2,"c":3},"42":"universe"}'
  expect(JSON.stringify(json, replacer)).toEqual(expected)

  expect(stringify(json, replacer)).toEqual(expected)
})

test('stringify with replacer Array containing duplicates', () => {
  const json = { a: 1, b: 2, c: 3 }
  const replacer = ['b', 'b', 'a', 'b', 'missing', 'a']

  expect(stringify(json, replacer)).toBe(JSON.stringify(json, replacer))
  expect(stringify(json, replacer)).toBe('{"b":2,"a":1}')
})

test.each(['append', 'remove'])(
  'snapshot the replacer Array before getters %s entries',
  (change) => {
    function run(stringifier: (value: unknown, replacer: string[]) => string | undefined) {
      const replacer = ['child', 'first']
      const json = {
        get child() {
          if (change === 'append') {
            replacer.push('later')
          } else {
            replacer.splice(1, 1)
          }
          return { first: 'selected', later: 'extra' }
        }
      }

      return stringifier(json, replacer)
    }

    expect(run(stringify)).toBe(run(JSON.stringify))
    expect(run(stringify)).toBe('{"child":{"first":"selected"}}')
  }
)

test('snapshot the replacer Array before toJSON changes it', () => {
  function run(stringifier: (value: unknown, replacer: string[]) => string | undefined) {
    const replacer = ['first']
    const json = {
      toJSON() {
        replacer.push('later')
        return { first: 'selected', later: 'extra' }
      }
    }

    return stringifier(json, replacer)
  }

  expect(run(stringify)).toBe(run(JSON.stringify))
  expect(run(stringify)).toBe('{"first":"selected"}')
})

test('read replacer Array entries once for the whole document', () => {
  function run(stringifier: (value: unknown, replacer: string[]) => string | undefined) {
    let reads = 0
    const replacer = ['first']
    Object.defineProperty(replacer, '0', {
      get() {
        reads++
        return reads === 1 ? 'first' : 'later'
      }
    })
    const json = [
      { first: 'first', later: 'extra' },
      { first: 'second', later: 'extra' }
    ]

    return { text: stringifier(json, replacer), reads }
  }

  expect(run(stringify)).toEqual(run(JSON.stringify))
  expect(run(stringify)).toEqual({ text: '[{"first":"first"},{"first":"second"}]', reads: 1 })
})

test.each([null, true, 'value', 42, []])('read a replacer Array even for %j', (json) => {
  function run(stringifier: (value: unknown, replacer: string[]) => string | undefined) {
    let reads = 0
    const replacer = ['first']
    Object.defineProperty(replacer, '0', {
      get() {
        reads++
        return 'first'
      }
    })

    return { text: stringifier(json, replacer), reads }
  }

  expect(run(stringify)).toEqual(run(JSON.stringify))
})

test('read a proxied replacer Array length and indices once', () => {
  function run(stringifier: (value: unknown, replacer: string[]) => string | undefined) {
    const reads: string[] = []
    const replacer = new Proxy(['child', 'first'], {
      get(target, key, receiver) {
        if (key === 'length' || key === '0' || key === '1') {
          reads.push(key)
        }
        return Reflect.get(target, key, receiver)
      }
    })
    const json = { child: [{ first: 1 }, { first: 2 }] }

    return { text: stringifier(json, replacer), reads }
  }

  expect(run(stringify)).toEqual(run(JSON.stringify))
  expect(run(stringify)).toEqual({
    text: '{"child":[{"first":1},{"first":2}]}',
    reads: ['length', '0', '1']
  })
})

test('keep function replacer traversal unchanged', () => {
  function run(
    stringifier: (
      value: unknown,
      replacer: (key: string, value: unknown) => unknown
    ) => string | undefined
  ) {
    const keys: string[] = []
    const json = { child: [{ first: 1, later: 2 }] }
    const text = stringifier(json, (key, value) => {
      keys.push(key)
      return key === 'later' ? undefined : value
    })

    return { text, keys }
  }

  expect(run(stringify)).toEqual(run(JSON.stringify))
})

test('stringify with numeric space', () => {
  const json: unknown = { a: 1, b: [1, 2, null, undefined, { c: 3 }], d: null }

  const expected =
    '{\n' +
    '  "a": 1,\n' +
    '  "b": [\n' +
    '    1,\n' +
    '    2,\n' +
    '    null,\n' +
    '    null,\n' +
    '    {\n' +
    '      "c": 3\n' +
    '    }\n' +
    '  ],\n' +
    '  "d": null\n' +
    '}'

  expect(stringify(json, null, 2)).toEqual(expected)

  // validate expected outcome against native JSON.stringify
  expect(JSON.stringify(json, null, 2)).toEqual(expected)
})

test('stringify with string space', () => {
  const json: unknown = { a: 1, b: [1, 2, null, undefined, { c: 3 }], d: null }

  const expected =
    '{\n' +
    '~"a": 1,\n' +
    '~"b": [\n' +
    '~~1,\n' +
    '~~2,\n' +
    '~~null,\n' +
    '~~null,\n' +
    '~~{\n' +
    '~~~"c": 3\n' +
    '~~}\n' +
    '~],\n' +
    '~"d": null\n' +
    '}'

  expect(stringify(json, null, '~')).toEqual(expected)

  // validate expected outcome against native JSON.stringify
  expect(JSON.stringify(json, null, '~')).toEqual(expected)
})

test('stringify an empty array', () => {
  expect(stringify([], null, 2)).toEqual('[]')
  expect(stringify([], null, '    ')).toEqual('[]')
})

test('stringify an empty object', () => {
  expect(stringify({}, null, 2)).toEqual('{}')
  expect(stringify({}, null, '    ')).toEqual('{}')
})

test('stringify should omit object properties whose toJSON returns undefined', () => {
  const json = { a: 1, b: { toJSON: () => undefined }, c: 2 }
  expect(stringify(json)).toBe('{"a":1,"c":2}')
  expect(stringify(json)).toBe(JSON.stringify(json))
})

test('stringify should serialize array elements without JSON representation as null', () => {
  const json = [Symbol('test'), { toJSON: () => undefined }]
  expect(stringify(json)).toBe('[null,null]')
  expect(stringify(json)).toBe(JSON.stringify(json))
})

test('stringify should forward numberStringifiers when object defines toJSON', () => {
  const decimalStringifier: NumberStringifier = {
    test: (value: unknown) => Decimal.isDecimal(value),
    stringify: (value: unknown) => (value as Decimal).toString()
  }
  const obj = {
    toJSON: () => ({ num: new Decimal('123456789123456789123456789') })
  }
  expect(stringify(obj, undefined, undefined, [decimalStringifier])).toBe(
    '{"num":1.23456789123456789123456789e+26}'
  )
})

test('stringify should respect indentation when nested object defines toJSON', () => {
  const json = {
    nested: {
      toJSON: () => ({ a: 1, b: [2, 3] })
    }
  }
  expect(stringify(json, null, 2)).toBe(JSON.stringify(json, null, 2))
})

test('stringify should respect indentation with deeply nested toJSON', () => {
  const json = {
    level1: {
      toJSON: () => ({
        level2: {
          toJSON: () => ({
            leaf: 'value'
          })
        }
      })
    }
  }
  expect(stringify(json, null, 2)).toBe(JSON.stringify(json, null, 2))
})

test.each([
  '{"isLosslessNumber":true,"value":"42"}',
  '{"isLosslessNumber":"yes","nested":[9007199254740993]}',
  '{"isLosslessNumber":true,"toString":"literal","valueOf":"literal"}'
])('preserve ordinary marker fields when stringifying %s', (code) => {
  expect(stringify(parse(code))).toBe(code)
})

test('stringify should call toJSON of boxed primitives', () => {
  class Price extends Number {
    toJSON() {
      return `${this.valueOf()} EUR`
    }
  }
  class Flag extends Boolean {
    toJSON() {
      return 'flag'
    }
  }
  class Name extends String {
    toJSON() {
      return this.toUpperCase()
    }
  }
  const json = { price: new Price(2.5), flag: new Flag(true), name: new Name('abc') }

  expect(stringify(json)).toEqual('{"price":"2.5 EUR","flag":"flag","name":"ABC"}')
  expect(stringify(json)).toEqual(JSON.stringify(json))
})

test('apply toJSON to ordinary objects bearing a lossless number marker', () => {
  expect(stringify({ isLosslessNumber: true, toJSON: () => 'literal' })).toBe('"literal"')
})

// The `space` parameter is capped at 10, see
// https://tc39.es/ecma262/#sec-json.stringify
const stringifiers = [
  { name: 'lossless-json', stringifier: stringify },
  { name: 'native', stringifier: JSON.stringify }
]

test.each(stringifiers)('stringify with numeric space capped at 10 ($name)', ({ stringifier }) => {
  const json = { a: 1 }

  // around the cap of 10: 9 and 10 are used as is, 11 and 100 are capped at 10
  expect(stringifier(json, null, 9)).toEqual('{\n         "a": 1\n}')
  expect(stringifier(json, null, 10)).toEqual('{\n          "a": 1\n}')
  expect(stringifier(json, null, 11)).toEqual('{\n          "a": 1\n}')
  expect(stringifier(json, null, 100)).toEqual('{\n          "a": 1\n}')

  // a fractional space is truncated towards zero
  expect(stringifier(json, null, 2.5)).toEqual('{\n  "a": 1\n}')

  // values below 1 mean no indentation
  expect(stringifier(json, null, 0)).toEqual('{"a":1}')
  expect(stringifier(json, null, -1)).toEqual('{"a":1}')
  expect(stringifier(json, null, -10)).toEqual('{"a":1}')
  expect(stringifier(json, null, Number.NaN)).toEqual('{"a":1}')
})

test.each(stringifiers)('stringify with string space capped at 10 ($name)', ({ stringifier }) => {
  const json = { a: 1 }

  expect(stringifier(json, null, '~')).toEqual('{\n~"a": 1\n}')

  // a string longer than 10 characters is capped to its first 10 characters
  expect(stringifier(json, null, 'abcdefghijklm')).toEqual('{\nabcdefghij"a": 1\n}')
})
