import { createLucideIcon } from 'lucide-react';

/**
 * Lotus – Symbol für Meditation und mentale Gesundheit (InnerFeeling).
 * Eigenes Icon im Lucide-Stil (24×24, Strich 2), da Lucide kein passendes Motiv hat.
 */
export const LotusIcon = createLucideIcon('lotus', [
  ['path', { d: 'M12 19c-2.6-2.4-3.6-5.6-3-8.6.4-1.8 1.4-3.5 3-5.1 1.6 1.6 2.6 3.3 3 5.1.6 3-.4 6.2-3 8.6z', key: 'center' }],
  ['path', { d: 'M12 19c-3.8.4-7.2-1-9-4.2 1.4-.6 2.9-.8 4.4-.5', key: 'left' }],
  ['path', { d: 'M12 19c3.8.4 7.2-1 9-4.2-1.4-.6-2.9-.8-4.4-.5', key: 'right' }],
  ['path', { d: 'M8 21h8', key: 'water' }],
]);
