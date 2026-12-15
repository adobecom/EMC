const PRIMARY_PRODUCT_NAME = 'primaryproductname'
const ZERO_WIDTH_SPACE = String.raw`(?:\u200B|&ZeroWidthSpace;|&#0*8203;|&#[xX]0*200[bB];)`
const PRODUCT_NAME_PADDING = new RegExp(`^${ZERO_WIDTH_SPACE}+|${ZERO_WIDTH_SPACE}+$`, 'g')

/** The catalogue can contain stray zero-width spaces at product name boundaries. */
export function normalizePageMetadataValue(key: string, value: string): string {
  return key === PRIMARY_PRODUCT_NAME ? value.replace(PRODUCT_NAME_PADDING, '') : value
}

export function normalizePageMetadata(metadata: Record<string, string>): Record<string, string> {
  const productName = metadata[PRIMARY_PRODUCT_NAME]
  if (typeof productName !== 'string') return metadata

  const normalized = normalizePageMetadataValue(PRIMARY_PRODUCT_NAME, productName)
  if (normalized === productName) return metadata

  const result = { ...metadata }
  if (normalized) {
    result[PRIMARY_PRODUCT_NAME] = normalized
  } else {
    delete result[PRIMARY_PRODUCT_NAME]
  }
  return result
}

export function getPageMetadataOptionValues(key: string, options: readonly { value: string }[]): string[] {
  if (key !== PRIMARY_PRODUCT_NAME) return options.map(option => option.value)

  const values = options.map(option => normalizePageMetadataValue(key, option.value))
  return [...new Set(values.filter(Boolean))]
}
