import materialGlyphMap from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialIcons.json';
import fontAwesomeMeta from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/FontAwesome6Free_meta.json';
import { iconDisplayName, iconLabel, searchIcons } from './icons';

describe('searchIcons', () => {
  it('treats spaces in the search as hyphens', () => {
    // Given a search typed the way people write it
    // When searching for "Credit Card"
    // Then the hyphenated icon name matches
    expect(searchIcons('Credit Card')).toContain('credit-card');
  });

  it('lists names that start with the search before names that only contain it', () => {
    // Given 'gift', which starts with 'gif', and 'card-giftcard', which only contains it
    // When searching for "gif"
    const results = searchIcons('gif');

    // Then the icon whose name starts with it comes first
    expect(results).toContain('gif');
    expect(results.indexOf('gif')).toBeLessThan(results.indexOf('card-giftcard'));
  });

  it('ignores a family prefix typed into the search', () => {
    // Given searches typed the way names are shown
    // When searching for "mi:gift" and "fa6:visa"
    // Then they match exactly as the bare words do
    expect(searchIcons('mi:gift')).toEqual(searchIcons('gift'));
    expect(searchIcons('fa6:visa', { includeBrands: true })).toEqual(searchIcons('visa', { includeBrands: true }));
    expect(searchIcons('mi:gift')).toContain('card-giftcard');
  });

  it('offers brand icons only when asked', () => {
    // Given a search for Visa
    // When searching with and without brands
    // Then the brand appears, prefixed, only in the brand search
    expect(searchIcons('visa', { includeBrands: true })).toContain('fa6:cc-visa');
    expect(searchIcons('visa')).toEqual([]);
  });

  it('lists every icon once for an empty search', () => {
    // Given no search text
    // When listing icons with and without brands
    const material = searchIcons('');
    const withBrands = searchIcons('', { includeBrands: true });

    // Then every Material icon is there, plus every brand when asked, none twice
    expect(material).toHaveLength(Object.keys(materialGlyphMap).length);
    expect(withBrands).toHaveLength(material.length + fontAwesomeMeta.brands.length);
    expect(new Set(withBrands).size).toBe(withBrands.length);
  });
});

describe('iconLabel', () => {
  it('turns an icon name into a readable label', () => {
    // Given hyphenated and brand-prefixed names
    // When labelling them
    // Then the prefix and hyphens go and the first letter is capitalised
    expect(iconLabel('local-grocery-store')).toBe('Local grocery store');
    expect(iconLabel('fa6:cc-visa')).toBe('Cc visa');
  });
});

describe('iconDisplayName', () => {
  it('shows the icon family before the name', () => {
    // Given a Material icon, stored without a prefix, and a brand icon, stored with one
    // When showing their names
    // Then Material gets "mi:" and the brand keeps its "fa6:"
    expect(iconDisplayName('local-cafe')).toBe('mi:local-cafe');
    expect(iconDisplayName('fa6:cc-visa')).toBe('fa6:cc-visa');
  });
});
