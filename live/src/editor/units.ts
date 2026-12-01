// Bare numbers are metres. Accept the units used in the plan labels and common typed forms.
export function parseLength(input: string): number | null {
  const text = input.trim().toLowerCase().replaceAll('′', "'").replaceAll('″', '"')
  const imperial = /^(\d+(?:\.\d+)?|\.\d+)\s*(?:'|ft)(?:\s*-?\s*(\d+(?:\.\d+)?|\.\d+)\s*(?:"|in)?)?$/.exec(text)
  const length = imperial
    ? Number(imperial[1]) * 0.3048 + Number(imperial[2] ?? 0) * 0.0254
    : (() => {
      const match = /^(\d+(?:\.\d+)?|\.\d+)\s*(mm|cm|m|in|")?$/.exec(text)
      if (!match) return NaN
      const unit = match[2]
      return Number(match[1]) * (unit === 'mm' ? 0.001 : unit === 'cm' ? 0.01 : unit === 'in' || unit === '"' ? 0.0254 : 1)
    })()
  return Number.isFinite(length) && length > 0 ? length : null
}
