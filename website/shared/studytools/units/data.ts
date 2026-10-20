// Copied from src/studytools/units/data.ts by scripts/website/sync-studytools.mjs. Do not edit here: change the app's file and run the script.
/**
 * Units, as data. Every factor is the exact value (or the internationally agreed one) of that unit in the SI base unit of its
 * quantity, so `value × from.factor ÷ to.factor` is the conversion. Temperature is the one quantity with offsets, so its units
 * carry conversion functions to and from kelvin instead.
 */

export interface Unit {
  id: string;
  /** Full name: "kilometre". */
  name: string;
  /** What is written next to a number: "km". */
  symbol: string;
  /** How many SI base units one of this unit is. */
  factor: number;
  /** For units with an offset (temperature): to and from the SI base unit. Overrides `factor`. */
  toBase?: (v: number) => number;
  fromBase?: (v: number) => number;
  /** A note shown with the unit when it needs one ("US", "calorie (thermochemical)"). */
  note?: string;
}

export interface Quantity {
  id: string;
  name: string;
  /** The SI base unit's symbol, for the formula line. */
  baseSymbol: string;
  units: Unit[];
}

export interface UnitCategory {
  id: string;
  name: string;
  icon: string;
  /** Most categories are one quantity; "Electrical" holds several that cannot be converted into each other. */
  quantities: Quantity[];
}

const u = (id: string, name: string, symbol: string, factor: number, note?: string): Unit => ({ id, name, symbol, factor, ...(note ? { note } : {}) });

const MILE = 1609.344;

export const UNIT_CATEGORIES: UnitCategory[] = [
  {
    id: 'length',
    name: 'Length',
    icon: 'straighten',
    quantities: [
      {
        id: 'length',
        name: 'Length',
        baseSymbol: 'm',
        units: [
          u('km', 'kilometre', 'km', 1000),
          u('m', 'metre', 'm', 1),
          u('dm', 'decimetre', 'dm', 0.1),
          u('cm', 'centimetre', 'cm', 0.01),
          u('mm', 'millimetre', 'mm', 0.001),
          u('um', 'micrometre', 'µm', 1e-6),
          u('nm', 'nanometre', 'nm', 1e-9),
          u('mi', 'mile', 'mi', MILE),
          u('yd', 'yard', 'yd', 0.9144),
          u('ft', 'foot', 'ft', 0.3048),
          u('in', 'inch', 'in', 0.0254),
          u('nmi', 'nautical mile', 'nmi', 1852),
        ],
      },
    ],
  },
  {
    id: 'mass',
    name: 'Mass',
    icon: 'weight',
    quantities: [
      {
        id: 'mass',
        name: 'Mass',
        baseSymbol: 'kg',
        units: [
          u('t', 'tonne', 't', 1000),
          u('kg', 'kilogram', 'kg', 1),
          u('g', 'gram', 'g', 0.001),
          u('mg', 'milligram', 'mg', 1e-6),
          u('ug', 'microgram', 'µg', 1e-9),
          u('lb', 'pound', 'lb', 0.45359237),
          u('oz', 'ounce', 'oz', 0.028349523125),
          u('st', 'stone', 'st', 6.35029318),
        ],
      },
    ],
  },
  {
    id: 'temperature',
    name: 'Temperature',
    icon: 'device_thermostat',
    quantities: [
      {
        id: 'temperature',
        name: 'Temperature',
        baseSymbol: 'K',
        units: [
          { id: 'c', name: 'degree Celsius', symbol: '°C', factor: 1, toBase: (v) => v + 273.15, fromBase: (v) => v - 273.15 },
          { id: 'f', name: 'degree Fahrenheit', symbol: '°F', factor: 1, toBase: (v) => ((v - 32) * 5) / 9 + 273.15, fromBase: (v) => ((v - 273.15) * 9) / 5 + 32 },
          { id: 'k', name: 'kelvin', symbol: 'K', factor: 1, toBase: (v) => v, fromBase: (v) => v },
          { id: 'r', name: 'degree Rankine', symbol: '°R', factor: 1, toBase: (v) => (v * 5) / 9, fromBase: (v) => (v * 9) / 5 },
        ],
      },
    ],
  },
  {
    id: 'area',
    name: 'Area',
    icon: 'square_foot',
    quantities: [
      {
        id: 'area',
        name: 'Area',
        baseSymbol: 'm²',
        units: [
          u('km2', 'square kilometre', 'km²', 1e6),
          u('ha', 'hectare', 'ha', 1e4),
          u('m2', 'square metre', 'm²', 1),
          u('cm2', 'square centimetre', 'cm²', 1e-4),
          u('mm2', 'square millimetre', 'mm²', 1e-6),
          u('mi2', 'square mile', 'mi²', MILE * MILE),
          u('ac', 'acre', 'ac', 4046.8564224),
          u('yd2', 'square yard', 'yd²', 0.83612736),
          u('ft2', 'square foot', 'ft²', 0.09290304),
          u('in2', 'square inch', 'in²', 0.00064516),
        ],
      },
    ],
  },
  {
    id: 'volume',
    name: 'Volume',
    icon: 'science',
    quantities: [
      {
        id: 'volume',
        name: 'Volume',
        baseSymbol: 'm³',
        units: [
          u('m3', 'cubic metre', 'm³', 1),
          u('l', 'litre', 'L', 0.001),
          u('ml', 'millilitre', 'mL', 1e-6),
          u('cm3', 'cubic centimetre', 'cm³', 1e-6),
          u('dm3', 'cubic decimetre', 'dm³', 0.001),
          u('galus', 'gallon', 'gal', 0.003785411784, 'US'),
          u('qtus', 'quart', 'qt', 0.000946352946, 'US'),
          u('ptus', 'pint', 'pt', 0.000473176473, 'US'),
          u('cupus', 'cup', 'cup', 0.0002365882365, 'US'),
          u('floz', 'fluid ounce', 'fl oz', 2.95735295625e-5, 'US'),
          u('galuk', 'gallon', 'gal', 0.00454609, 'imperial'),
          u('ft3', 'cubic foot', 'ft³', 0.028316846592),
          u('in3', 'cubic inch', 'in³', 1.6387064e-5),
        ],
      },
    ],
  },
  {
    id: 'time',
    name: 'Time',
    icon: 'schedule',
    quantities: [
      {
        id: 'time',
        name: 'Time',
        baseSymbol: 's',
        units: [
          u('s', 'second', 's', 1),
          u('ms', 'millisecond', 'ms', 0.001),
          u('us', 'microsecond', 'µs', 1e-6),
          u('min', 'minute', 'min', 60),
          u('h', 'hour', 'h', 3600),
          u('d', 'day', 'd', 86400),
          u('wk', 'week', 'wk', 604800),
          u('yr', 'year', 'yr', 31557600, '365.25 days'),
        ],
      },
    ],
  },
  {
    id: 'speed',
    name: 'Speed',
    icon: 'speed',
    quantities: [
      {
        id: 'speed',
        name: 'Speed',
        baseSymbol: 'm/s',
        units: [
          u('ms', 'metre per second', 'm/s', 1),
          u('kmh', 'kilometre per hour', 'km/h', 1000 / 3600),
          u('mph', 'mile per hour', 'mph', 0.44704),
          u('kn', 'knot', 'kn', 1852 / 3600),
          u('fts', 'foot per second', 'ft/s', 0.3048),
          u('cms', 'centimetre per second', 'cm/s', 0.01),
        ],
      },
    ],
  },
  {
    id: 'acceleration',
    name: 'Acceleration',
    icon: 'trending_up',
    quantities: [
      {
        id: 'acceleration',
        name: 'Acceleration',
        baseSymbol: 'm/s²',
        units: [
          u('ms2', 'metre per second squared', 'm/s²', 1),
          u('g', 'standard gravity', 'g', 9.80665),
          u('fts2', 'foot per second squared', 'ft/s²', 0.3048),
          u('gal', 'gal (centimetre per second squared)', 'Gal', 0.01),
        ],
      },
    ],
  },
  {
    id: 'force',
    name: 'Force',
    icon: 'fitness_center',
    quantities: [
      {
        id: 'force',
        name: 'Force',
        baseSymbol: 'N',
        units: [
          u('n', 'newton', 'N', 1),
          u('kn', 'kilonewton', 'kN', 1000),
          u('mn', 'millinewton', 'mN', 0.001),
          u('kgf', 'kilogram-force', 'kgf', 9.80665),
          u('lbf', 'pound-force', 'lbf', 4.4482216152605),
          u('dyn', 'dyne', 'dyn', 1e-5),
        ],
      },
    ],
  },
  {
    id: 'energy',
    name: 'Energy & work',
    icon: 'bolt',
    quantities: [
      {
        id: 'energy',
        name: 'Energy & work',
        baseSymbol: 'J',
        units: [
          u('j', 'joule', 'J', 1),
          u('kj', 'kilojoule', 'kJ', 1000),
          u('mj', 'megajoule', 'MJ', 1e6),
          u('cal', 'calorie', 'cal', 4.184, 'thermochemical'),
          u('kcal', 'kilocalorie', 'kcal', 4184, 'thermochemical'),
          u('wh', 'watt-hour', 'Wh', 3600),
          u('kwh', 'kilowatt-hour', 'kWh', 3.6e6),
          u('ev', 'electronvolt', 'eV', 1.602176634e-19),
          u('btu', 'British thermal unit', 'BTU', 1055.05585262, 'IT'),
          u('ftlbf', 'foot-pound', 'ft·lbf', 1.3558179483314004),
        ],
      },
    ],
  },
  {
    id: 'power',
    name: 'Power',
    icon: 'power',
    quantities: [
      {
        id: 'power',
        name: 'Power',
        baseSymbol: 'W',
        units: [
          u('w', 'watt', 'W', 1),
          u('kw', 'kilowatt', 'kW', 1000),
          u('mw', 'megawatt', 'MW', 1e6),
          u('mwatt', 'milliwatt', 'mW', 0.001),
          u('hp', 'horsepower', 'hp', 745.6998715822702, 'mechanical'),
          u('hpm', 'horsepower', 'PS', 735.49875, 'metric'),
          u('btuh', 'BTU per hour', 'BTU/h', 0.29307107017222),
        ],
      },
    ],
  },
  {
    id: 'pressure',
    name: 'Pressure',
    icon: 'compress',
    quantities: [
      {
        id: 'pressure',
        name: 'Pressure',
        baseSymbol: 'Pa',
        units: [
          u('pa', 'pascal', 'Pa', 1),
          u('kpa', 'kilopascal', 'kPa', 1000),
          u('mpa', 'megapascal', 'MPa', 1e6),
          u('bar', 'bar', 'bar', 1e5),
          u('atm', 'standard atmosphere', 'atm', 101325),
          u('mmhg', 'millimetre of mercury', 'mmHg', 133.322387415),
          u('torr', 'torr', 'Torr', 101325 / 760),
          u('psi', 'pound per square inch', 'psi', 6894.757293168361),
        ],
      },
    ],
  },
  {
    id: 'density',
    name: 'Density',
    icon: 'grain',
    quantities: [
      {
        id: 'density',
        name: 'Density',
        baseSymbol: 'kg/m³',
        units: [
          u('kgm3', 'kilogram per cubic metre', 'kg/m³', 1),
          u('gcm3', 'gram per cubic centimetre', 'g/cm³', 1000),
          u('gml', 'gram per millilitre', 'g/mL', 1000),
          u('kgl', 'kilogram per litre', 'kg/L', 1000),
          u('gl', 'gram per litre', 'g/L', 1),
          u('lbft3', 'pound per cubic foot', 'lb/ft³', 16.018463373960138),
          u('lbin3', 'pound per cubic inch', 'lb/in³', 27679.904710203125),
        ],
      },
    ],
  },
  {
    id: 'frequency',
    name: 'Frequency',
    icon: 'graphic_eq',
    quantities: [
      {
        id: 'frequency',
        name: 'Frequency',
        baseSymbol: 'Hz',
        units: [
          u('hz', 'hertz', 'Hz', 1),
          u('khz', 'kilohertz', 'kHz', 1e3),
          u('mhz', 'megahertz', 'MHz', 1e6),
          u('ghz', 'gigahertz', 'GHz', 1e9),
          u('rpm', 'revolution per minute', 'rpm', 1 / 60),
          u('rads', 'radian per second', 'rad/s', 1 / (2 * Math.PI)),
        ],
      },
    ],
  },
  {
    id: 'electrical',
    name: 'Electrical',
    icon: 'electrical_services',
    quantities: [
      {
        id: 'current',
        name: 'Current',
        baseSymbol: 'A',
        units: [u('a', 'ampere', 'A', 1), u('ka', 'kiloampere', 'kA', 1e3), u('ma', 'milliampere', 'mA', 1e-3), u('ua', 'microampere', 'µA', 1e-6)],
      },
      {
        id: 'voltage',
        name: 'Voltage',
        baseSymbol: 'V',
        units: [u('v', 'volt', 'V', 1), u('kv', 'kilovolt', 'kV', 1e3), u('mv', 'millivolt', 'mV', 1e-3), u('uv', 'microvolt', 'µV', 1e-6)],
      },
      {
        id: 'resistance',
        name: 'Resistance',
        baseSymbol: 'Ω',
        units: [u('ohm', 'ohm', 'Ω', 1), u('kohm', 'kilohm', 'kΩ', 1e3), u('mohm', 'megohm', 'MΩ', 1e6), u('mlohm', 'milliohm', 'mΩ', 1e-3)],
      },
      {
        id: 'charge',
        name: 'Charge',
        baseSymbol: 'C',
        units: [u('c', 'coulomb', 'C', 1), u('mc', 'millicoulomb', 'mC', 1e-3), u('uc', 'microcoulomb', 'µC', 1e-6), u('ah', 'ampere-hour', 'Ah', 3600), u('mah', 'milliampere-hour', 'mAh', 3.6)],
      },
      {
        id: 'capacitance',
        name: 'Capacitance',
        baseSymbol: 'F',
        units: [u('f', 'farad', 'F', 1), u('mf', 'millifarad', 'mF', 1e-3), u('uf', 'microfarad', 'µF', 1e-6), u('nf', 'nanofarad', 'nF', 1e-9), u('pf', 'picofarad', 'pF', 1e-12)],
      },
    ],
  },
];
