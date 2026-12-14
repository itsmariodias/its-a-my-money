// The icon fonts' own name lists. They are read from the JSON files rather than through
// MaterialIcons.glyphMap so this module loads without react-native (and so in the jest tests).
import materialGlyphMap from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialIcons.json';
import fontAwesomeMeta from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/FontAwesome6Free_meta.json';

const BRAND_PREFIX = 'fa6:';
/** Shown before Material icon names, the way Home Assistant shows "mdi:". Material names are stored without it. */
const MATERIAL_DISPLAY_PREFIX = 'mi:';

const MATERIAL_ICON_NAMES = Object.keys(materialGlyphMap);
const BRAND_ICONS = fontAwesomeMeta.brands.map((brand) => BRAND_PREFIX + brand);

/**
 * A spoken label for an icon name, for screen readers: 'fa6:cc-visa' gives 'Cc visa', 'local-cafe'
 * gives 'Local cafe'. On screen the name is shown by iconDisplayName instead.
 */
export function iconLabel(name: string): string {
  const words = name.replace(BRAND_PREFIX, '').replace(/-/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The name shown for an icon, family first: 'local-cafe' gives 'mi:local-cafe', 'fa6:cc-visa' stays as it is. */
export function iconDisplayName(name: string): string {
  return name.startsWith(BRAND_PREFIX) ? name : MATERIAL_DISPLAY_PREFIX + name;
}

/**
 * Icon names for the picker list whose name contains the search text, or every icon when the
 * search is empty. Names that start with the search come before names that only contain it.
 * Brand icons are included, with their "fa6:" prefix, only when `includeBrands` is set.
 */
export function searchIcons(query: string, { includeBrands = false }: { includeBrands?: boolean } = {}): readonly string[] {
  let typed = query.trim().toLowerCase();
  // A family prefix typed into the search ("mi:gift", "fa6:visa") is dropped: names are matched without it.
  if (typed.startsWith(MATERIAL_DISPLAY_PREFIX)) typed = typed.slice(MATERIAL_DISPLAY_PREFIX.length);
  if (typed.startsWith(BRAND_PREFIX)) typed = typed.slice(BRAND_PREFIX.length);
  const search = typed.replace(/\s+/g, '-');
  const candidates = includeBrands ? [...MATERIAL_ICON_NAMES, ...BRAND_ICONS] : MATERIAL_ICON_NAMES;
  if (search === '') return candidates;

  const startsWithSearch: string[] = [];
  const containsSearch: string[] = [];
  for (const icon of candidates) {
    const name = icon.replace(BRAND_PREFIX, '');
    if (name.startsWith(search)) startsWithSearch.push(icon);
    else if (name.includes(search)) containsSearch.push(icon);
  }
  return [...startsWithSearch, ...containsSearch];
}
