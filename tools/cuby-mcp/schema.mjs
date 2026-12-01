export const string = (maxLength, extra = {}) => ({ type: 'string', minLength: 1, maxLength, ...extra })
export const number = (minimum, maximum, integer = false) => ({ type: integer ? 'integer' : 'number', minimum, maximum })
export const choices = (...values) => ({ type: 'string', enum: values })
export const array = (items, minItems, maxItems) => ({ type: 'array', items, minItems, maxItems })
export const object = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false })

// Runtime validation and the public tool schemas use the same definitions.
export function validate(schema, value, field = 'arguments') {
  const bad = (reason) => { throw new Error(`${field} ${reason}.`) }
  switch (schema.type) {
    case 'object':
      if (value === null || typeof value !== 'object' || Array.isArray(value)) bad('must be an object')
      for (const key of schema.required) if (!Object.hasOwn(value, key)) bad(`is missing “${key}”`)
      for (const [key, item] of Object.entries(value)) {
        if (!Object.hasOwn(schema.properties, key)) bad(`has an unknown field “${key}”`)
        validate(schema.properties[key], item, `${field}.${key}`)
      }
      break
    case 'array':
      if (!Array.isArray(value) || value.length < schema.minItems || value.length > schema.maxItems)
        bad(`must be an array of ${schema.minItems}–${schema.maxItems} items`)
      value.forEach((item, i) => validate(schema.items, item, `${field}[${i}]`))
      break
    case 'string':
      if (typeof value !== 'string') bad('must be text')
      if (schema.enum && !schema.enum.includes(value)) bad(`must be one of ${schema.enum.join(', ')}`)
      if (schema.minLength && (!value.trim() || value.length > schema.maxLength)) bad(`must contain 1–${schema.maxLength} characters`)
      if (schema.pattern && !new RegExp(schema.pattern).test(value)) bad('has an invalid format')
      break
    case 'integer':
    case 'number':
      if (!Number.isFinite(value) || value < schema.minimum || value > schema.maximum || (schema.type === 'integer' && !Number.isInteger(value)))
        bad(`must be a finite ${schema.type} between ${schema.minimum} and ${schema.maximum}`)
      break
    default:
      throw new Error('Unsupported tool schema.')
  }
}
