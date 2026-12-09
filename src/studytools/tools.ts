/**
 * The Study Tools, as data: what each is called, where it lives, and the words that find it. The home screen, search and
 * the Profile entry all read this one list.
 */

export type ToolId = 'calculator' | 'periodic-table' | 'unit-converter' | 'formulas' | 'graph' | 'chemistry' | 'code' | 'room' | 'practical';

export type ToolCategory = 'mathematics' | 'chemistry' | 'physics' | 'engineering' | 'coding' | 'general';

export const TOOL_CATEGORIES: { id: ToolCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'mathematics', label: 'Mathematics' },
  { id: 'chemistry', label: 'Chemistry' },
  { id: 'physics', label: 'Physics' },
  { id: 'engineering', label: 'Engineering' },
  { id: 'coding', label: 'Coding' },
  { id: 'general', label: 'General' },
];

export interface ToolInfo {
  id: ToolId;
  title: string;
  description: string;
  /** Material Symbols name. */
  icon: string;
  /** Route inside the Study Tools stack. */
  href: '/study-tools/calculator' | '/study-tools/periodic-table' | '/study-tools/unit-converter' | '/study-tools/formulas' | '/study-tools/graph' | '/study-tools/chemistry' | '/study-tools/code' | '/study-tools/rooms' | '/study-tools/practical';
  categories: ToolCategory[];
  keywords: string[];
  /** Which of the app's colour pairs (background token, icon token) decorates the card. */
  accent: 'primary' | 'secondary' | 'tertiary' | 'mint' | 'rose' | 'amber';
}

export const TOOLS: readonly ToolInfo[] = [
  {
    id: 'calculator',
    title: 'Scientific Calculator',
    description: 'Solve calculations with advanced mathematical functions.',
    icon: 'calculate',
    href: '/study-tools/calculator',
    categories: ['mathematics', 'general'],
    keywords: ['calculate', 'sin', 'cos', 'tan', 'log', 'sqrt', 'root', 'power', 'factorial', 'fraction', 'percentage', 'trigonometry', 'scientific notation'],
    accent: 'primary',
  },
  {
    id: 'periodic-table',
    title: 'Periodic Table',
    description: 'Explore all 118 chemical elements.',
    icon: 'grid_view',
    href: '/study-tools/periodic-table',
    categories: ['chemistry'],
    keywords: ['element', 'atom', 'atomic number', 'symbol', 'mass', 'electron configuration', 'metal', 'noble gas', 'halogen'],
    accent: 'tertiary',
  },
  {
    id: 'unit-converter',
    title: 'Unit Converter',
    description: 'Convert scientific and everyday units.',
    icon: 'swap_horiz',
    href: '/study-tools/unit-converter',
    categories: ['general', 'physics', 'engineering'],
    keywords: ['convert', 'length', 'mass', 'temperature', 'area', 'volume', 'time', 'speed', 'force', 'energy', 'power', 'pressure', 'density', 'frequency', 'electrical', 'celsius', 'fahrenheit', 'kelvin'],
    accent: 'secondary',
  },
  {
    id: 'formulas',
    title: 'Formula Library',
    description: 'Find essential formulas for your subjects.',
    icon: 'functions',
    href: '/study-tools/formulas',
    categories: ['mathematics', 'physics', 'chemistry', 'engineering'],
    keywords: ['formula', 'equation', 'quadratic', 'newton', 'ohm', 'moles', 'physics', 'maths', 'electrical', 'revision'],
    accent: 'amber',
  },
  {
    id: 'graph',
    title: 'Graph Plotter',
    description: 'Visualize mathematical functions.',
    icon: 'show_chart',
    href: '/study-tools/graph',
    categories: ['mathematics'],
    keywords: ['graph', 'plot', 'function', 'curve', 'roots', 'intercept', 'intersection', 'parabola', 'sine', 'axes'],
    accent: 'mint',
  },
  {
    id: 'chemistry',
    title: 'Chemistry Toolkit',
    description: 'Calculate molar masses, moles, and balance equations.',
    icon: 'biotech',
    href: '/study-tools/chemistry',
    categories: ['chemistry'],
    keywords: ['molar mass', 'moles', 'mole', 'balance', 'equation', 'stoichiometry', 'avogadro', 'concentration', 'formula mass'],
    accent: 'rose',
  },
  {
    id: 'code',
    title: 'BoshPlus Codes',
    description: 'Write and run code, and build web pages.',
    icon: 'terminal',
    href: '/study-tools/code',
    categories: ['coding'],
    keywords: ['code', 'coding', 'program', 'python', 'javascript', 'html', 'css', 'web', 'editor', 'console', 'algorithm', 'computer science', 'ide', 'compiler'],
    accent: 'primary',
  },
  {
    id: 'room',
    title: 'Study Rooms',
    description: 'Quiz battles with students anywhere, or focus together on a shared timer.',
    icon: 'groups',
    href: '/study-tools/rooms',
    categories: ['general'],
    keywords: ['study', 'room', 'rooms', 'quiz', 'battle', 'match', 'compete', 'focus', 'timer', 'pomodoro', 'together', 'friends', 'group', 'concentrate', 'break', 'revise'],
    accent: 'mint',
  },
  {
    id: 'practical',
    title: 'Practical Lab',
    description: 'Practise the GCE practical exam: titrations, reading apparatus, results tables, ion tests and circuits.',
    icon: 'science',
    href: '/study-tools/practical',
    categories: ['chemistry', 'physics'],
    keywords: ['practical', 'experiment', 'lab', 'laboratory', '3d', 'instrument', 'model', 'microscope', 'pendulum', 'titration', 'burette', 'pipette', 'end point', 'indicator', 'results table', 'qualitative', 'ion', 'cation', 'precipitate', 'circuit', 'ammeter', 'voltmeter', 'resistance', 'uncertainty', 'error', 'apparatus', 'notebook'],
    accent: 'mint',
  },
];

export const getTool = (id: string): ToolInfo | undefined => TOOLS.find((t) => t.id === id);

export interface ToolFilter {
  query?: string;
  category?: ToolCategory | 'all';
}

/** Tools matching a search and a category. The search looks at the name, description, category and keywords. */
export function filterTools(filter: ToolFilter = {}, list: readonly ToolInfo[] = TOOLS): ToolInfo[] {
  const terms = (filter.query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter((t) => {
    if (filter.category && filter.category !== 'all' && !t.categories.includes(filter.category)) return false;
    if (terms.length === 0) return true;
    const text = [t.title, t.description, ...t.categories, ...t.keywords].join(' ').toLowerCase();
    return terms.every((term) => text.includes(term));
  });
}
