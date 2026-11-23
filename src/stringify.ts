import { isLosslessNumber } from './LosslessNumber.js'
import type { GenericObject, NumberStringifier, Replacer } from './types'
import { isNumber } from './utils.js'

/**
 * The LosslessJSON.stringify() method converts a JavaScript value to a JSON string,
 * optionally replacing values if a replacer function is specified, or
 * optionally including only the specified properties if a replacer array is specified.
 *
 * @param value
 * The value to convert to a JSON string.
 *
 * @param [replacer]
 * A function that alters the behavior of the stringification process,
 * or an array of String and Number objects that serve as a whitelist for
 * selecting the properties of the value object to be included in the JSON string.
 * If this value is null or not provided, all properties of the object are
 * included in the resulting JSON string.
 *
 * @param [space]
 * A String or Number object that's used to insert white space into the output
 * JSON string for readability purposes. If this is a Number, it indicates the
 * number of space characters to use as white space; this number is capped at 10
 * if it's larger than that. Values less than 1 indicate that no space should be
 * used. If this is a String, the string (or the first 10 characters of the string,
 * if it's longer than that) is used as white space. If this parameter is not
 * provided (or is null), no white space is used.
 *
 * @param [numberStringifiers]
 * An optional list with additional number stringifiers, for example to serialize
 * a BigNumber. The output of the function must be valid stringified JSON.
 * When `undefined` is returned, the property will be deleted from the object.
 * The difference with using a `replacer` is that the output of a `replacer`
 * must be JSON and will be stringified afterwards, whereas the output of the
 * `numberStringifiers` is already stringified JSON.
 *
 * @returns Returns the string representation of the JSON object.
 */
export function stringify(
  value: unknown,
  replacer?: Replacer | null,
  space?: number | string,
  numberStringifiers?: NumberStringifier[]
): string | undefined {
  const resolvedSpace = resolveSpace(space)

  const replacedValue =
    typeof replacer === 'function' ? replacer.call({ '': value }, '', value) : value

  return stringifyValue(replacedValue, '')

  /**
   * Stringify a value
   */
  function stringifyValue(
    value: unknown,
    indent: string | undefined,
    calledToJSON?: unknown
  ): string | undefined {
    if (Array.isArray(numberStringifiers)) {
      const stringifier = numberStringifiers.find((item) => item.test(value))
      if (stringifier) {
        const str: unknown = stringifier.stringify(value)
        if (typeof str !== 'string' || !isNumber(str)) {
          throw new Error(
            `Invalid JSON number: output of a number stringifier must be a string containing a JSON number (output: ${str})`
          )
        }
        return str
      }
    }

    // primitives: same output as JSON.stringify, without calling it
    if (typeof value === 'string') {
      return JSON.stringify(value)
    }
    if (typeof value === 'number') {
      return Number.isFinite(value) ? String(value) : 'null'
    }
    if (typeof value === 'boolean') {
      return value ? 'true' : 'false'
    }
    if (value === null) {
      return 'null'
    }

    // boxed boolean, number, or string, or date
    if (
      value instanceof Date ||
      value instanceof Boolean ||
      value instanceof Number ||
      value instanceof String
    ) {
      return JSON.stringify(value)
    }

    // lossless number, the secret ingredient :)
    if (isLosslessNumber(value)) {
      return value.toString()
    }

    // BigInt
    if (typeof value === 'bigint') {
      return value.toString()
    }

    // Array
    if (Array.isArray(value)) {
      return stringifyArray(value, indent)
    }

    // Object (test lastly!)
    if (value && typeof value === 'object') {
      return stringifyObject(value as GenericObject<unknown>, indent, calledToJSON)
    }

    return undefined
  }

  /**
   * Stringify an array
   */
  function stringifyArray(array: Array<unknown>, indent: string | undefined): string {
    if (array.length === 0) {
      return '[]'
    }

    const childIndent = resolvedSpace ? indent + resolvedSpace : undefined
    let str = resolvedSpace ? '[\n' : '['

    for (let i = 0; i < array.length; i++) {
      const item =
        typeof replacer === 'function' ? replacer.call(array, String(i), array[i]) : array[i]

      if (resolvedSpace) {
        str += childIndent
      }

      if (typeof item !== 'undefined' && typeof item !== 'function') {
        const serialized = stringifyValue(item, childIndent)
        // Values without a JSON representation (a symbol, or an object whose
        // toJSON() returns undefined) become null inside an array.
        str += serialized === undefined ? 'null' : serialized
      } else {
        str += 'null'
      }

      if (i < array.length - 1) {
        str += resolvedSpace ? ',\n' : ','
      }
    }

    str += resolvedSpace ? `\n${indent}]` : ']'
    return str
  }

  /**
   * Stringify an object
   */
  function stringifyObject(
    object: GenericObject<unknown>,
    indent: string | undefined,
    calledToJSON?: unknown
  ): string | undefined {
    // don't call the same toJSON again on its result (like `{ ...this }`), it would never end
    if (typeof object.toJSON === 'function' && object.toJSON !== calledToJSON) {
      return stringifyValue(object.toJSON(), indent, object.toJSON)
    }

    // A replacer array is a property whitelist: duplicates must not produce
    // duplicate keys in the output.
    const keys: string[] = Array.isArray(replacer)
      ? [...new Set(replacer.map(String))]
      : Object.keys(object)

    if (keys.length === 0) {
      return '{}'
    }

    const childIndent = resolvedSpace ? indent + resolvedSpace : undefined
    let first = true
    let str = resolvedSpace ? '{\n' : '{'

    for (const key of keys) {
      const value =
        typeof replacer === 'function' ? replacer.call(object, key, object[key]) : object[key]

      if (includeProperty(key, value)) {
        const serialized = stringifyValue(value, childIndent)
        // Like JSON.stringify, omit properties that have no JSON
        // representation (e.g. an object whose toJSON() returns undefined).
        if (serialized === undefined) {
          continue
        }

        if (first) {
          first = false
        } else {
          str += resolvedSpace ? ',\n' : ','
        }

        const keyStr = JSON.stringify(key)
        str += resolvedSpace ? `${childIndent + keyStr}: ` : `${keyStr}:`

        str += serialized
      }
    }

    str += resolvedSpace ? `\n${indent}}` : '}'
    return str
  }

  /**
   * Test whether to include a property in a stringified object or not.
   */
  function includeProperty(_key: string, value: unknown): boolean {
    return typeof value !== 'undefined' && typeof value !== 'function' && typeof value !== 'symbol'
  }
}

/**
 * The number of spaces or characters a space is capped to, like JSON.stringify does
 */
const MAX_SPACE_LENGTH = 10

/**
 * Resolve a JSON stringify space:
 * replace a number with a string containing that number of spaces
 */
function resolveSpace(space: number | string | undefined): string | undefined {
  if (typeof space === 'number') {
    // same rules as JSON.stringify: truncate towards zero, cap at 10,
    // and treat anything below 1 (including NaN and negatives) as no indent
    const count = Math.min(Math.trunc(space), MAX_SPACE_LENGTH)
    return count >= 1 ? ' '.repeat(count) : undefined
  }

  if (typeof space === 'string' && space !== '') {
    return space.slice(0, MAX_SPACE_LENGTH)
  }

  return undefined
}
