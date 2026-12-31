/** French names of the unit categories, quantities and units (by id). Symbols stay the same. */
export const CATEGORIES_FR: Record<string, string> = {
  length: 'Longueur', mass: 'Masse', temperature: 'Température', area: 'Aire', volume: 'Volume', time: 'Temps', speed: 'Vitesse', acceleration: 'Accélération',
  force: 'Force', energy: 'Énergie et travail', power: 'Puissance', pressure: 'Pression', density: 'Masse volumique', frequency: 'Fréquence', electrical: 'Électricité',
  current: 'Courant', voltage: 'Tension', resistance: 'Résistance', charge: 'Charge', capacitance: 'Capacité',
};

/** By `quantity.unit`. */
export const UNITS_FR: Record<string, string> = {
  'length.km': 'kilomètre', 'length.m': 'mètre', 'length.dm': 'décimètre', 'length.cm': 'centimètre', 'length.mm': 'millimètre', 'length.um': 'micromètre', 'length.nm': 'nanomètre', 'length.mi': 'mile', 'length.yd': 'yard', 'length.ft': 'pied', 'length.in': 'pouce', 'length.nmi': 'mille marin',
  'mass.t': 'tonne', 'mass.kg': 'kilogramme', 'mass.g': 'gramme', 'mass.mg': 'milligramme', 'mass.ug': 'microgramme', 'mass.lb': 'livre', 'mass.oz': 'once', 'mass.st': 'stone',
  'temperature.c': 'degré Celsius', 'temperature.f': 'degré Fahrenheit', 'temperature.k': 'kelvin', 'temperature.r': 'degré Rankine',
  'area.km2': 'kilomètre carré', 'area.ha': 'hectare', 'area.m2': 'mètre carré', 'area.cm2': 'centimètre carré', 'area.mm2': 'millimètre carré', 'area.mi2': 'mile carré', 'area.ac': 'acre', 'area.yd2': 'yard carré', 'area.ft2': 'pied carré', 'area.in2': 'pouce carré',
  'volume.m3': 'mètre cube', 'volume.l': 'litre', 'volume.ml': 'millilitre', 'volume.cm3': 'centimètre cube', 'volume.dm3': 'décimètre cube', 'volume.galus': 'gallon américain', 'volume.qtus': 'quart américain', 'volume.ptus': 'pinte américaine', 'volume.cupus': 'tasse américaine', 'volume.floz': 'once liquide américaine', 'volume.galuk': 'gallon impérial', 'volume.ft3': 'pied cube', 'volume.in3': 'pouce cube',
  'time.s': 'seconde', 'time.ms': 'milliseconde', 'time.us': 'microseconde', 'time.min': 'minute', 'time.h': 'heure', 'time.d': 'jour', 'time.wk': 'semaine', 'time.yr': 'année (365,25 jours)',
  'speed.ms': 'mètre par seconde', 'speed.kmh': 'kilomètre par heure', 'speed.mph': 'mile par heure', 'speed.kn': 'nœud', 'speed.fts': 'pied par seconde', 'speed.cms': 'centimètre par seconde',
  'acceleration.ms2': 'mètre par seconde carrée', 'acceleration.g': 'pesanteur normale', 'acceleration.fts2': 'pied par seconde carrée', 'acceleration.gal': 'gal (centimètre par seconde carrée)',
  'force.n': 'newton', 'force.kn': 'kilonewton', 'force.mn': 'millinewton', 'force.kgf': 'kilogramme-force', 'force.lbf': 'livre-force', 'force.dyn': 'dyne',
  'energy.j': 'joule', 'energy.kj': 'kilojoule', 'energy.mj': 'mégajoule', 'energy.cal': 'calorie', 'energy.kcal': 'kilocalorie', 'energy.wh': 'wattheure', 'energy.kwh': 'kilowattheure', 'energy.ev': 'électronvolt', 'energy.btu': 'unité thermique britannique', 'energy.ftlbf': 'pied-livre',
  'power.w': 'watt', 'power.kw': 'kilowatt', 'power.mw': 'mégawatt', 'power.mwatt': 'milliwatt', 'power.hp': 'cheval-vapeur britannique', 'power.hpm': 'cheval-vapeur', 'power.btuh': 'BTU par heure',
  'pressure.pa': 'pascal', 'pressure.kpa': 'kilopascal', 'pressure.mpa': 'mégapascal', 'pressure.bar': 'bar', 'pressure.atm': 'atmosphère normale', 'pressure.mmhg': 'millimètre de mercure', 'pressure.torr': 'torr', 'pressure.psi': 'livre par pouce carré',
  'density.kgm3': 'kilogramme par mètre cube', 'density.gcm3': 'gramme par centimètre cube', 'density.gml': 'gramme par millilitre', 'density.kgl': 'kilogramme par litre', 'density.gl': 'gramme par litre', 'density.lbft3': 'livre par pied cube', 'density.lbin3': 'livre par pouce cube',
  'frequency.hz': 'hertz', 'frequency.khz': 'kilohertz', 'frequency.mhz': 'mégahertz', 'frequency.ghz': 'gigahertz', 'frequency.rpm': 'tour par minute', 'frequency.rads': 'radian par seconde',
  'current.a': 'ampère', 'current.ka': 'kiloampère', 'current.ma': 'milliampère', 'current.ua': 'microampère',
  'voltage.v': 'volt', 'voltage.kv': 'kilovolt', 'voltage.mv': 'millivolt', 'voltage.uv': 'microvolt',
  'resistance.ohm': 'ohm', 'resistance.kohm': 'kiloohm', 'resistance.mohm': 'mégohm', 'resistance.mlohm': 'milliohm',
  'charge.c': 'coulomb', 'charge.mc': 'millicoulomb', 'charge.uc': 'microcoulomb', 'charge.ah': 'ampère-heure', 'charge.mah': 'milliampère-heure',
  'capacitance.f': 'farad', 'capacitance.mf': 'millifarad', 'capacitance.uf': 'microfarad', 'capacitance.nf': 'nanofarad', 'capacitance.pf': 'picofarad',
};
