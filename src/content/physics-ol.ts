import { questions } from './author';
import type { Course, Lesson, Unit } from './types';

/**
 * GCE Ordinary Level Physics (580): core topics in mechanics, heat, waves and electricity. Written from the usual O Level scheme of
 * work, not from a supplied syllabus file: a subject teacher should review every lesson and question against the Board's syllabus
 * before it reaches students.
 */

const P11 = 'physics-ol-1-1';
const P12 = 'physics-ol-1-2';
const P21 = 'physics-ol-2-1';
const P22 = 'physics-ol-2-2';
const P31 = 'physics-ol-3-1';
const P32 = 'physics-ol-3-2';

/* ------------------------------------------------------------------ Unit 1: Mechanics */

const motion: Lesson = {
  id: P11,
  title: 'Motion and Speed',
  minutes: 8,
  xp: 40,
  blocks: [
    { type: 'text', text: 'Motion is the change of position of an object. **Distance** is how far it travels (a scalar, size only). **Displacement** is its change of position in a stated direction (a vector, size and direction).' },
    { type: 'formula', title: 'Speed, velocity and acceleration', lines: ['Speed = distance ÷ time (m/s)', 'Velocity = displacement ÷ time, with direction', 'Acceleration = change in velocity ÷ time = (v − u) ÷ t (m/s²)', 'Convert: 1 m/s = 3.6 km/h'] },
    { type: 'formula', title: 'Equations of uniform acceleration', lines: ['v = u + at', 's = ut + ½at²', 'v² = u² + 2as', 'u = starting speed, v = final speed, a = acceleration, t = time, s = distance'] },
    { type: 'example', title: 'Using v = u + at', question: 'A car starts from rest and accelerates at 2 m/s² for 8 s. Find its final speed and the distance covered.', steps: ['u = 0, a = 2, t = 8', 'v = u + at = 0 + 2 × 8 = 16 m/s', 's = ut + ½at² = 0 + ½ × 2 × 64 = 64 m'], answer: '16 m/s and 64 m' },
    { type: 'formula', title: 'Motion graphs', lines: ['Distance–time graph: the gradient is the speed; a flat line means at rest', 'Speed–time graph: the gradient is the acceleration; a flat line means constant speed', 'The area under a speed–time graph is the distance travelled', 'Free fall: all objects fall with g ≈ 10 m/s² (ignoring air resistance)'] },
    { type: 'takeaway', text: 'Check the **units** before you calculate: if the speed is in km/h and the time in seconds, convert first.' },
    { type: 'check', prompt: 'A cyclist travels 300 m in 50 s. What is the average speed?', options: ['5 m/s', '6 m/s', '15 m/s', '250 m/s'], correct: 1, right: 'Correct! 300 ÷ 50 = 6 m/s.', wrong: 'Speed = distance ÷ time = 300 ÷ 50 = 6 m/s.' },
  ],
  questions: questions(P11, [
    ['A bus travels 180 km in 3 hours. Its average speed is:', ['30 km/h', '60 km/h', '90 km/h', '540 km/h'], 1, '180 ÷ 3 = 60 km/h.', 'Distance over time.'],
    ['The gradient of a distance–time graph gives:', ['Acceleration', 'Speed', 'Force', 'Mass'], 1, 'Gradient = distance ÷ time = speed.', 'Rise over run.'],
    ['An object accelerates from 4 m/s to 20 m/s in 4 s. The acceleration is:', ['4 m/s²', '5 m/s²', '16 m/s²', '6 m/s²'], 0, '(20 − 4) ÷ 4 = 4 m/s².', 'Change in speed over time.'],
    ['The area under a speed–time graph represents:', ['Acceleration', 'Time', 'Distance', 'Mass'], 2, 'Speed × time = distance.', 'Area is distance.'],
    ['Which is a vector?', ['Speed', 'Distance', 'Displacement', 'Time'], 2, 'Displacement has size and direction.', 'It has direction.'],
    ['A stone is dropped from rest. After 3 s its speed (g = 10 m/s²) is:', ['10 m/s', '13 m/s', '30 m/s', '45 m/s'], 2, 'v = 0 + 10 × 3 = 30 m/s.', 'v = gt.'],
  ]),
};

const forces: Lesson = {
  id: P12,
  title: 'Forces, Work, Energy and Power',
  minutes: 9,
  xp: 50,
  blocks: [
    { type: 'text', text: 'A **force** is a push or a pull, measured in newtons (N). Forces can change the speed, direction or shape of an object. **Mass** is the amount of matter in an object (kg); **weight** is the force of gravity on it (N).' },
    { type: 'formula', title: 'Newton’s laws', lines: ['First: an object stays at rest or moves at constant velocity unless a resultant force acts on it', 'Second: F = ma (force = mass × acceleration)', 'Third: when A pushes on B, B pushes back on A with an equal and opposite force', 'Weight W = mg, with g = 10 N/kg near the Earth’s surface'] },
    { type: 'example', title: 'F = ma', question: 'A resultant force of 60 N acts on a 12 kg trolley. Find its acceleration.', steps: ['F = ma, so a = F ÷ m', 'a = 60 ÷ 12 = 5 m/s²'], answer: '5 m/s²' },
    { type: 'formula', title: 'Work, energy and power', lines: ['Work done = force × distance moved in the direction of the force (joules, J)', 'Kinetic energy = ½mv²', 'Gravitational potential energy = mgh', 'Power = work done ÷ time (watts, W)', 'Efficiency = useful energy out ÷ total energy in × 100%'] },
    { type: 'formula', title: 'Energy and its conservation', lines: ['Energy cannot be created or destroyed, only changed from one form to another', 'Forms: kinetic, potential, heat, light, sound, chemical, electrical, nuclear', 'Sources: renewable (solar, wind, hydroelectric) and non-renewable (coal, oil, gas)', 'Pressure = force ÷ area (pascals, Pa)'] },
    { type: 'example', title: 'Kinetic energy', question: 'A 2 kg ball moves at 5 m/s. What is its kinetic energy?', steps: ['KE = ½mv²', '= ½ × 2 × 25', '= 25'], answer: '25 J' },
    { type: 'takeaway', text: 'The unit of work and energy is the **joule**; of power the **watt** (1 W = 1 J/s). Work is done only when the object moves in the direction of the force.' },
    { type: 'check', prompt: 'Which equation gives the weight of an object?', options: ['W = m ÷ g', 'W = mg', 'W = m + g', 'W = g ÷ m'], correct: 1, right: 'Correct! Weight = mass × g.', wrong: 'Weight is a force: W = mg.' },
  ],
  questions: questions(P12, [
    ['The force needed to give a 4 kg mass an acceleration of 3 m/s² is:', ['1.3 N', '7 N', '12 N', '0.75 N'], 2, 'F = ma = 4 × 3 = 12 N.', 'F = ma.'],
    ['A 50 kg person has a weight (g = 10 N/kg) of:', ['5 N', '50 N', '500 N', '5 000 N'], 2, 'W = mg = 50 × 10 = 500 N.', 'Weight is in newtons.'],
    ['Work done by a force of 20 N moving an object 5 m is:', ['4 J', '25 J', '100 J', '1 000 J'], 2, 'W = F × d = 100 J.', 'Force times distance.'],
    ['A machine does 600 J of work in 20 s. Its power is:', ['30 W', '120 W', '620 W', '12 000 W'], 0, '600 ÷ 20 = 30 W.', 'Work over time.'],
    ['A 3 kg object is lifted 4 m (g = 10 N/kg). Its gain in potential energy is:', ['12 J', '30 J', '120 J', '7 J'], 2, 'mgh = 3 × 10 × 4 = 120 J.', 'mgh.'],
    ['An engine takes in 500 J and gives 100 J of useful energy. Its efficiency is:', ['5%', '20%', '80%', '400%'], 1, '100 ÷ 500 × 100 = 20%.', 'Useful over total.'],
  ]),
};

/* ------------------------------------------------------------------ Unit 2: Heat and waves */

const heat: Lesson = {
  id: P21,
  title: 'Heat and Temperature',
  minutes: 8,
  xp: 40,
  blocks: [
    { type: 'text', text: '**Heat** is energy that flows from a hot object to a cooler one. **Temperature** tells how hot an object is and is measured in °C or in kelvin (K = °C + 273).' },
    { type: 'formula', title: 'The three ways heat moves', lines: ['Conduction: through solids, particle to particle; metals are good conductors', 'Convection: in liquids and gases, as warm fluid rises and cool fluid sinks', 'Radiation: as infrared waves; needs no medium and can cross a vacuum', 'Dull black surfaces absorb and radiate best; shiny surfaces reflect heat'] },
    { type: 'formula', title: 'Heat calculations', lines: ['Heat gained = mass × specific heat capacity × temperature rise: Q = mcΔθ', 'Specific heat capacity of water is 4 200 J/kg°C', 'Heat for a change of state: Q = mL (L = latent heat)', 'Melting and boiling happen at a constant temperature'] },
    { type: 'example', title: 'Heating water', question: 'How much heat is needed to warm 2 kg of water from 20 °C to 50 °C? (c = 4 200 J/kg°C)', steps: ['Δθ = 50 − 20 = 30 °C', 'Q = mcΔθ = 2 × 4 200 × 30', '= 252 000'], answer: '252 000 J' },
    { type: 'formula', title: 'Expansion and gases', lines: ['Solids, liquids and gases expand when heated; gases expand the most', 'Boyle’s law: at constant temperature, pV = constant', 'Pressure law: at constant volume, p ÷ T = constant (T in kelvin)', 'Charles’s law: at constant pressure, V ÷ T = constant'] },
    { type: 'takeaway', text: 'In gas-law questions always change °C to **kelvin** first by adding 273.' },
    { type: 'check', prompt: 'A vacuum flask keeps drinks hot partly because the vacuum stops:', options: ['Radiation only', 'Conduction and convection', 'Evaporation of light', 'Nothing'], correct: 1, right: 'Correct! A vacuum has no particles, so conduction and convection cannot happen.', wrong: 'With no particles in the vacuum, conduction and convection cannot occur. The shiny walls reduce radiation.' },
  ],
  questions: questions(P21, [
    ['Heat travels through a vacuum by:', ['Conduction', 'Convection', 'Radiation', 'Evaporation'], 2, 'Only radiation needs no medium.', 'The Sun.'],
    ['0 °C is equal to:', ['100 K', '273 K', '373 K', '0 K'], 1, 'K = °C + 273.', 'Add 273.'],
    ['A dull black surface is a good:', ['Reflector', 'Absorber and radiator', 'Insulator of sound', 'Conductor of electricity'], 1, 'Dull black surfaces absorb and emit radiation well.', 'Black.'],
    ['How much heat raises 0.5 kg of water by 10 °C? (c = 4 200 J/kg°C)', ['2 100 J', '4 200 J', '21 000 J', '42 000 J'], 2, '0.5 × 4 200 × 10 = 21 000 J.', 'mcΔθ.'],
    ['In convection, warm fluid:', ['Sinks', 'Rises', 'Stops moving', 'Turns into a solid'], 1, 'Warm fluid is less dense so it rises.', 'Less dense.'],
    ['A gas has a volume of 6 m³ at 100 kPa. At the same temperature, its volume at 200 kPa is:', ['3 m³', '6 m³', '12 m³', '1 m³'], 0, 'pV is constant: 100 × 6 = 200 × V, so V = 3.', 'Boyle’s law.'],
  ]),
};

const waves: Lesson = {
  id: P22,
  title: 'Waves, Light and Sound',
  minutes: 9,
  xp: 50,
  blocks: [
    { type: 'text', text: 'A **wave** carries energy from one place to another without carrying matter. **Transverse** waves (light, water) vibrate at right angles to the direction of travel. **Longitudinal** waves (sound) vibrate along it.' },
    { type: 'formula', title: 'Wave quantities', lines: ['Wavelength λ: the distance between two crests (m)', 'Frequency f: the number of waves per second (hertz, Hz)', 'Amplitude: the maximum displacement from the rest position', 'Wave speed v = f × λ', 'Period T = 1 ÷ f'] },
    { type: 'example', title: 'Wave speed', question: 'A wave has a frequency of 50 Hz and a wavelength of 0.4 m. Find its speed.', steps: ['v = f × λ', '= 50 × 0.4', '= 20'], answer: '20 m/s' },
    { type: 'formula', title: 'Light', lines: ['Light travels in straight lines at 3 × 10⁸ m/s in a vacuum', 'Reflection: angle of incidence = angle of reflection (both measured from the normal)', 'Refraction: light bends when its speed changes in a new medium, for example air to glass', 'Refractive index n = sin i ÷ sin r', 'Total internal reflection happens inside glass when the angle exceeds the critical angle; used in optical fibres', 'Lenses: a converging (convex) lens brings parallel rays to a focus'] },
    { type: 'formula', title: 'Sound', lines: ['Made by vibrations and needs a medium (it cannot travel in a vacuum)', 'Speed in air about 340 m/s; faster in liquids and solids', 'Pitch depends on frequency; loudness depends on amplitude', 'Echo: sound reflected from a hard surface; distance = speed × time ÷ 2', 'Human hearing: about 20 Hz to 20 000 Hz'] },
    { type: 'formula', title: 'The electromagnetic spectrum', lines: ['In order of increasing frequency: radio, microwave, infrared, visible light, ultraviolet, X-rays, gamma rays', 'All travel at the speed of light in a vacuum', 'Uses: radio (communication), infrared (remote controls), X-rays (medical images)'] },
    { type: 'takeaway', text: 'In light diagrams, always measure angles from the **normal**, the line at right angles to the surface, not from the surface itself.' },
    { type: 'check', prompt: 'Which of these cannot travel through a vacuum?', options: ['Light', 'Radio waves', 'Sound', 'X-rays'], correct: 2, right: 'Correct! Sound needs particles to vibrate.', wrong: 'Sound is a mechanical wave and needs a medium. Light, radio and X-rays are electromagnetic.' },
  ],
  questions: questions(P22, [
    ['A wave has frequency 10 Hz and speed 30 m/s. Its wavelength is:', ['0.33 m', '3 m', '20 m', '300 m'], 1, 'λ = v ÷ f = 30 ÷ 10 = 3 m.', 'Rearrange v = fλ.'],
    ['The pitch of a sound depends on its:', ['Amplitude', 'Frequency', 'Speed', 'Medium only'], 1, 'Higher frequency gives higher pitch.', 'Frequency.'],
    ['The angle of incidence is 35°. The angle of reflection is:', ['0°', '35°', '55°', '70°'], 1, 'The two angles are equal.', 'Law of reflection.'],
    ['Which radiation has the highest frequency?', ['Radio waves', 'Visible light', 'Infrared', 'Gamma rays'], 3, 'Gamma rays have the highest frequency.', 'End of the spectrum.'],
    ['A sound echo returns after 2 s. If the speed of sound is 340 m/s, the reflecting wall is:', ['170 m', '340 m', '680 m', '1 360 m'], 1, '340 × 2 ÷ 2 = 340 m.', 'Halve the round trip.'],
    ['Light bends as it enters glass from air because:', ['It stops', 'Its speed changes', 'Its colour changes', 'Its frequency doubles'], 1, 'The change of speed causes refraction.', 'Slower in glass.'],
  ]),
};

/* ------------------------------------------------------------------ Unit 3: Electricity */

const electricity: Lesson = {
  id: P31,
  title: 'Current Electricity',
  minutes: 9,
  xp: 50,
  blocks: [
    { type: 'text', text: 'An **electric current** is a flow of charge, in metal wires the flow of electrons. It is measured in **amperes** (A) with an **ammeter** connected in series. **Voltage** (potential difference) is the energy given to each coulomb of charge, measured in **volts** (V) with a **voltmeter** connected in parallel.' },
    { type: 'formula', title: 'Key equations', lines: ['Charge Q = I × t (coulombs)', 'Ohm’s law: V = IR (resistance in ohms, Ω)', 'Electrical power P = IV = I²R = V²/R', 'Energy = power × time (E = Pt); 1 kWh = 1 kilowatt for 1 hour', 'Cost = kWh used × price per kWh'] },
    { type: 'example', title: 'Ohm’s law', question: 'A 12 V battery drives a current through a 4 Ω resistor. Find the current and the power.', steps: ['I = V ÷ R = 12 ÷ 4 = 3 A', 'P = IV = 3 × 12 = 36 W'], answer: '3 A and 36 W' },
    { type: 'formula', title: 'Series and parallel circuits', lines: ['Series: the same current flows through every part; voltages add; R total = R₁ + R₂', 'Parallel: the voltage is the same across each branch; currents add; the total resistance is smaller than any branch', 'Parallel: 1/R = 1/R₁ + 1/R₂', 'Houses are wired in parallel so each appliance gets full voltage and works separately'] },
    { type: 'example', title: 'Resistors in series', question: 'A 3 Ω and a 5 Ω resistor are in series across a 16 V supply. Find the current.', steps: ['R total = 3 + 5 = 8 Ω', 'I = V ÷ R = 16 ÷ 8 = 2 A'], answer: '2 A' },
    { type: 'formula', title: 'Safety', lines: ['Fuse: a thin wire that melts if the current is too large, breaking the circuit', 'Earth wire: carries current away if a fault makes the metal case live', 'Live, neutral and earth wires; switches and fuses go in the live wire', 'Never touch electrical equipment with wet hands'] },
    { type: 'takeaway', text: 'Connect an ammeter in **series** and a voltmeter in **parallel**. Resistance goes up when a wire is longer or thinner.' },
    { type: 'check', prompt: 'A current of 2 A flows for 30 s. How much charge passes?', options: ['15 C', '32 C', '60 C', '120 C'], correct: 2, right: 'Correct! Q = It = 2 × 30 = 60 C.', wrong: 'Charge = current × time = 2 × 30 = 60 C.' },
  ],
  questions: questions(P31, [
    ['A 6 Ω resistor has a current of 2 A. The voltage across it is:', ['3 V', '8 V', '12 V', '24 V'], 2, 'V = IR = 2 × 6 = 12 V.', 'Ohm’s law.'],
    ['A voltmeter is connected:', ['In series', 'In parallel', 'Behind the battery only', 'Not in the circuit'], 1, 'A voltmeter measures the difference across a component, so it is in parallel.', 'Across the part.'],
    ['Two 10 Ω resistors are in series. The total resistance is:', ['5 Ω', '10 Ω', '20 Ω', '100 Ω'], 2, '10 + 10 = 20 Ω.', 'Add them.'],
    ['A 2 kW heater is on for 3 hours. The energy used is:', ['0.67 kWh', '5 kWh', '6 kWh', '2 kWh'], 2, '2 × 3 = 6 kWh.', 'Power × time.'],
    ['Why are the lamps in a house wired in parallel?', ['To use less energy', 'Each lamp works independently at full voltage', 'To lower the current', 'To avoid fuses'], 1, 'In parallel, one lamp can fail without stopping the others.', 'Independent.'],
    ['A fuse protects a circuit by:', ['Increasing resistance', 'Melting when the current is too high', 'Storing charge', 'Reducing voltage'], 1, 'The thin wire melts and breaks the circuit.', 'It breaks.'],
  ]),
};

const magnetism: Lesson = {
  id: P32,
  title: 'Magnetism and Electromagnetism',
  minutes: 8,
  xp: 40,
  blocks: [
    { type: 'text', text: 'A **magnet** attracts iron, steel, nickel and cobalt. Every magnet has two **poles**, north and south. **Like poles repel; unlike poles attract.**' },
    { type: 'formula', title: 'Magnetic fields', lines: ['The region around a magnet where it exerts a force', 'Field lines leave the north pole and enter the south pole', 'Lines are closer together where the field is stronger', 'Magnetic materials can be magnetised; soft iron loses its magnetism easily, steel keeps it'] },
    { type: 'formula', title: 'Electromagnets', lines: ['A current in a wire produces a magnetic field around it', 'A coil (solenoid) gives a field like a bar magnet', 'A stronger electromagnet: more turns, more current, or a soft iron core', 'Uses: electric bell, relay, crane for scrap metal'] },
    { type: 'formula', title: 'The motor effect', lines: ['A wire carrying a current in a magnetic field feels a force', 'Direction by Fleming’s left-hand rule: thumb = Force, first finger = Field, second finger = Current', 'The force is larger with a bigger current or a stronger field', 'An electric motor uses this force to spin a coil'] },
    { type: 'formula', title: 'Electromagnetic induction', lines: ['Moving a magnet into a coil induces a voltage in the coil', 'A bigger voltage: faster movement, more turns, stronger magnet', 'A generator (dynamo) uses induction to make electricity', 'Transformer: Vₚ ÷ Vₛ = Nₚ ÷ Nₛ; works only with alternating current'] },
    { type: 'example', title: 'A transformer', question: 'A transformer has 200 turns on the primary and 50 turns on the secondary. The primary voltage is 240 V. Find the secondary voltage.', steps: ['Vₛ ÷ Vₚ = Nₛ ÷ Nₚ', 'Vₛ = 240 × 50 ÷ 200', '= 60'], answer: '60 V (a step-down transformer)' },
    { type: 'takeaway', text: 'Electricity is sent over long distances at **high voltage** to reduce the current and so the energy lost as heat in the cables; step-down transformers make it safe for homes.' },
    { type: 'check', prompt: 'What happens when two north poles are brought together?', options: ['They attract', 'They repel', 'Nothing happens', 'They melt'], correct: 1, right: 'Correct! Like poles repel.', wrong: 'Like poles repel and unlike poles attract.' },
  ],
  questions: questions(P32, [
    ['Which material is the best for an electromagnet’s core?', ['Soft iron', 'Copper', 'Plastic', 'Glass'], 0, 'Soft iron is magnetised and demagnetised easily.', 'Easy to switch.'],
    ['Which device changes the voltage of an alternating current?', ['Motor', 'Transformer', 'Fuse', 'Battery'], 1, 'A transformer uses coils to step the voltage up or down.', 'Two coils.'],
    ['Moving a magnet into a coil of wire induces:', ['A heat wave', 'A voltage', 'Sound', 'A new magnet'], 1, 'This is electromagnetic induction.', 'Faraday.'],
    ['An electromagnet can be made stronger by:', ['Fewer turns', 'More turns of wire', 'A plastic core', 'Less current'], 1, 'More turns give a stronger field.', 'More coils.'],
    ['A transformer’s primary has 100 turns and the secondary 500. The primary voltage is 20 V. The secondary voltage is:', ['4 V', '100 V', '500 V', '2 000 V'], 1, '20 × 500 ÷ 100 = 100 V.', 'Turns ratio.'],
    ['Field lines of a bar magnet go from:', ['South to north outside the magnet', 'North to south outside the magnet', 'Left to right', 'Both poles away'], 1, 'Lines leave north and enter south.', 'N to S.'],
  ]),
};

/* ------------------------------------------------------------------ Course */

const units: Unit[] = [
  { id: 'physics-ol-1', title: 'Mechanics', short: 'Mechanics', blurb: 'Speed, acceleration, forces, work, energy and power', lessons: [motion, forces] },
  { id: 'physics-ol-2', title: 'Heat and Waves', short: 'Heat & waves', blurb: 'Heat transfer, gas laws, light, sound and the spectrum', lessons: [heat, waves] },
  { id: 'physics-ol-3', title: 'Electricity and Magnetism', short: 'Electricity', blurb: 'Circuits, Ohm’s law, magnets, motors and transformers', lessons: [electricity, magnetism] },
];

/** GCE Ordinary Level Physics: 6 lessons across mechanics, heat, waves, electricity and magnetism. */
export const physicsOL: Course = {
  id: 'physics-ol',
  academicPath: 'GCE_OL',
  subjectId: 'ol-physics',
  subject: 'Physics',
  level: 'GCE Ordinary Level',
  levelTag: 'GCE O-Level',
  icon: 'wifi_tethering',
  theme: { accent: '#EA580C', edge: '#C2410C', light: '#FDBA74', ink: '#C2410C' },
  units,
};
