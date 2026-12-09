/**
 * Gedämpfte Plot-Palette. Jede Farbe hat eine Light- und eine Dark-Variante;
 * gespeichert wird die Light-Variante, beim Rendern wird im Dark Mode gemappt.
 */
export const PLOT_COLORS: Array<{ name: string; light: string; dark: string }> = [
  { name: 'Himmelblau', light: '#2B6E9E', dark: '#7BB6E3' },
  { name: 'Ziegel', light: '#B4442C', dark: '#F28B6E' },
  { name: 'Waldgrün', light: '#166534', dark: '#4ADE80' },
  { name: 'Ocker', light: '#A16207', dark: '#FACC15' },
  { name: 'Anthrazit', light: '#3F3F46', dark: '#D4D4D8' },
  { name: 'Pflaume', light: '#86198F', dark: '#E59AEB' },
];

const lightToDark = new Map(PLOT_COLORS.map((c) => [c.light.toLowerCase(), c.dark]));
// Farben älterer Versionen weiterhin korrekt abbilden
lightToDark.set('#1e3a8a', '#93B4F5');

export function themedPlotColor(color: string, dark: boolean): string {
  if (!dark) return color;
  return lightToDark.get(color.toLowerCase()) ?? color;
}
