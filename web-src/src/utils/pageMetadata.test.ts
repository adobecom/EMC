import { getPageMetadataOptionValues, normalizePageMetadata, normalizePageMetadataValue } from './pageMetadata'

const PRODUCT = 'primaryproductname'

describe('primary product metadata', () => {
  it('uses clean, distinct keys for both affected production catalogue options', () => {
    const options = ['Frame.io\u200B', 'Creative Cloud for Enterprise\u200B', 'Frame.io', '\u200B']
      .map(value => ({ value }))

    expect(getPageMetadataOptionValues(PRODUCT, options)).toEqual([
      'Frame.io',
      'Creative Cloud for Enterprise',
    ])
    expect(normalizePageMetadataValue(PRODUCT, options[0].value)).toBe('Frame.io')
  })

  it.each(['\u200B', '&ZeroWidthSpace;', '&#8203;', '&#x200B;'])(
    'cleans legacy publishing profile values with padding %j without mutating the profile',
    padding => {
      const previous = { [PRODUCT]: `${padding}Frame.io${padding}`, other: `Keep${padding}` }

      expect(normalizePageMetadata(previous)).toEqual({ [PRODUCT]: 'Frame.io', other: previous.other })
      expect(previous[PRODUCT]).toBe(`${padding}Frame.io${padding}`)
    }
  )

  it('leaves other metadata and meaningful localized text alone', () => {
    const localized = '\u0646\u0631\u0645\u200C\u0627\u0641\u0632\u0627\u0631 \u0E0A\u0E37\u0E48\u0E2D\u200B\u0E1C\u0E25\u0E34\u0E15 & R&D'

    expect(normalizePageMetadataValue(PRODUCT, localized)).toBe(localized)
    expect(getPageMetadataOptionValues('other', [{ value: 'Frame.io\u200B' }])).toEqual(['Frame.io\u200B'])
    expect(normalizePageMetadata({ [PRODUCT]: '\u200B', other: 'keep' })).toEqual({ other: 'keep' })
  })
})
