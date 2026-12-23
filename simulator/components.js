// The parts of the station, grouped from the 67 CAD solids (indices as in parts.txt).
// at: label anchor in mm. look: [azimuth, elevation] for the close-up. ghost: groups that would hide it.
// move: exploded-view steps as [start, end, dx, dy, dz], with start and end as shares of the full separation.
import { PAIRS, sig, fix, FIELDS, withUnit } from './params.js'
import { at } from './model.js'

const E = 26, J = -20 // sideways room for the electronics and the jar
const probe = [[0, .3, J, 0, 0], [.4, .62, 0, 0, 128], [.62, .82, -80, 0, -96]]
const head = [[0, .3, J, 0, 0], [.66, .94, 0, 0, 64]]
const uA = v => sig(v) + ' µA'

export const GROUPS = {
  zinc: { ids: [5, 7], at: [-60.4, -10.5, 90], side: -1, look: [.95, .12], ghost: ['tds', 'ph'], move: head,
    name: p => PAIRS[p.pair].an + ' electrode', tag: 'Anode',
    text: p => `The ${PAIRS[p.pair].an.toLowerCase()} corrodes and gives up electrons. Only the small bare window touches the water; the rest of the coupon is coated.`,
    data: (r, h) => [['Current from window', uA(at(r, r.I, h))], ['Potential at start', sig(r.start.Ea) + ' V'], ['Exposed surface', withUnit(FIELDS.area, r.p.area)]] },
  copper: { ids: [6, 8], at: [-26.5, -6, 98], side: 1, look: [-.75, .12], ghost: ['tds', 'ph', 'temp'], move: head,
    name: p => PAIRS[p.pair].ca + ' electrode', tag: 'Cathode',
    text: p => `Electrons arrive here through the wire. Dissolved oxygen takes them up at the ${PAIRS[p.pair].ca.toLowerCase()} surface, which keeps the current going.`,
    data: (r, h) => [['Current into window', uA(at(r, r.I, h))], ['Oxygen supply limit', uA(r.start.lim)], ['Potential at start', sig(r.start.Ec) + ' V']] },
  water: { ids: [], at: [-74, -30, 42], side: -1, look: [.5, .12], ghost: [], move: [[0, .3, J, 0, 0]],
    name: () => 'Water sample', text: () => 'The water completes the circuit. Dissolved ions carry charge between the two electrodes, and dissolved oxygen drives the reaction.',
    data: r => [['Conductivity at 25 °C', fix(r.k25) + ' µS/cm'], ['Resistance between electrodes', r.start.Rs >= 1000 ? sig(r.start.Rs / 1000) + ' kΩ' : fix(r.start.Rs) + ' Ω'], ['Oxygen', sig(r.start.tr.mg) + ' mg/L']] },
  pump: { ids: [2], at: [-45, -18, 34], side: -1, look: [.35, .2], ghost: [], move: [[0, .3, J, 0, 0]],
    name: () => 'Water pump', text: () => 'An optional submersible pump that circulates the sample. Moving water thins the still layer on the metal, so oxygen arrives faster.',
    data: r => [['Water flow', r.p.flow ? withUnit(FIELDS.flow, r.p.flow) : 'Off'], ['Effective still layer', sig(r.start.tr.layer * 10) + ' mm']] },
  temp: { ids: [11, 14], at: [-72, 14, 160], side: -1, look: [.9, .25], ghost: [], move: probe,
    name: () => 'Temperature probe', text: () => 'Temperature changes how much oxygen the water holds and how fast it moves, so the logger is designed to record it beside the current.',
    data: r => [['Water temperature', withUnit(FIELDS.temp, r.p.temp)]] },
  ph: { ids: [9, 12], at: [-45, 26, 196], side: 1, look: [.2, .22], ghost: [], move: probe,
    name: () => 'pH probe', text: () => 'A PASCO probe that measures acidity. It saves its own data and is not wired to the logger, so pH is entered by hand.',
    data: r => [['Sample pH', fix(r.p.pH, 1)]] },
  tds: { ids: [10, 13], at: [-45, -31, 160], side: -1, look: [.35, .2], ghost: [], move: probe,
    name: () => 'Dissolved solids probe', text: () => 'Estimates total dissolved solids from how well the water conducts. More dissolved salt means less resistance between the electrodes.',
    data: r => [['Dissolved solids', r.tds > 1000 ? 'Above 1,000 ppm range' : fix(r.tds) + ' ppm']] },
  lid: { ids: [3, 4, 15], at: [-45, -45, 123], side: 1, look: [.4, .35], ghost: [], move: head,
    name: () => 'Cell lid', text: () => 'Holds the electrodes at a fixed distance and guides the three probes into the water.',
    data: r => [['Electrode separation', withUnit(FIELDS.gap, r.p.gap)]] },
  arms: { ids: [3], pick: 'lid', move: head }, // the part of solid 3 below the disc, split off so it can turn clear
  jar: { ids: [1], at: [-86, -14, 80], side: -1, look: [.5, .15], ghost: [], move: [[0, .3, J, 0, 0]],
    name: () => 'Test chamber', text: () => 'A glass jar that holds the water sample and the submerged part of the cell.', data: () => [] },
  tray: { ids: [0], at: [40, -68, 22], side: 1, look: [.4, .45], ghost: [], move: [[.8, 1, 0, 0, -26]],
    name: () => 'Spill tray', text: () => 'Locates the jar and the enclosure, and catches spills before they reach the electronics.', data: () => [] },
  enclosure: { ids: [16], at: [80, -38, 66], side: 1, look: [.6, .4], ghost: [], move: [[0, .3, E, 0, 0]],
    name: () => 'Electronics enclosure', text: () => 'A closed box that keeps the amplifier, converter and controller dry.', data: () => [] },
  top: { ids: [55, 61, 62, 63], pick: 'enclosure', move: [[0, .3, E, 0, 0], [0, .24, 0, 0, 150]] },
  screwA: { ids: [64], pick: 'enclosure', move: [[0, .3, E, 0, 0], [0, .24, 0, 0, 150], [0, .12, 0, -14, 0]] },
  screwB: { ids: [65], pick: 'enclosure', move: [[0, .3, E, 0, 0], [0, .24, 0, 0, 150], [0, .12, 0, 14, 0]] },
  screwC: { ids: [66], pick: 'enclosure', move: [[0, .3, E, 0, 0], [0, .24, 0, 0, 150], [0, .12, 14, 0, 0]] },
  tdsboard: { ids: [56, 57, 58, 59, 60], at: [71, -28, 81], side: 1, look: [.5, .6], ghost: ['top', 'screwA', 'screwB', 'screwC', 'enclosure'], move: [[0, .3, E, 0, 0], [.02, .28, 0, 0, 116]],
    name: () => 'Dissolved solids board', text: () => 'Drives the dissolved solids probe and turns its response into a voltage. It is mounted under the enclosure lid. The conversion to ppm still has to be confirmed.',
    data: r => [['Dissolved solids', r.tds > 1000 ? 'Above 1,000 ppm range' : fix(r.tds) + ' ppm']] },
  esp32: { ids: [50], at: [80, -30, 70], side: 1, look: [.55, .75], ghost: ['top', 'screwA', 'screwB', 'screwC', 'enclosure', 'tdsboard'], move: [[0, .3, E, 0, 0], [.14, .42, 0, 0, 98]],
    name: () => 'ESP32-S3 controller', text: () => 'The microcontroller. It would read the current, temperature and dissolved solids once a minute and write one timestamped row to the log. pH is entered separately.',
    data: r => [['Rows in this test', fix(r.p.hours * 60)], ['Interval', '1 min']] },
  driver: { ids: [30, 31, 32, 33], at: [52, 26, 72], side: 1, look: [2.5, .5], ghost: ['top', 'screwA', 'screwB', 'screwC', 'enclosure', 'tdsboard'], move: [[0, .3, E, 0, 0], [.16, .44, 0, 0, 74]],
    name: () => 'Pump driver', text: () => 'Part of the optional pump circuit. A transistor lets the controller switch the pump. The diode beside it absorbs the voltage spike when the pump stops.',
    data: r => [['Pump', r.p.flow ? 'On' : 'Off']] },
  upper: { ids: [18, 23, 24, 25, 26, 27, 28, 29, 34], pick: 'boards', move: [[0, .3, E, 0, 0], [.16, .44, 0, 0, 74]] },
  boards: { ids: [17, 19, 20, 21, 22, 35, 36, 38, 39, 40, 41, 42, 44, 46, 47, 51, 52, 53, 54], at: [37, -34, 38], side: -1, look: [.45, .5], ghost: ['top', 'screwA', 'screwB', 'screwC', 'enclosure', 'tdsboard'], move: [[0, .3, E, 0, 0], [.2, .48, 0, 0, 54]],
    name: () => 'Circuit boards', text: () => 'Two stacked boards. The lower one reads the electrode current; the upper one carries the controller and the pump driver.', data: () => [] },
  amp: { ids: [37, 48], at: [69, 12, 47], side: 1, look: [.7, .8], ghost: ['top', 'screwA', 'screwB', 'screwC', 'enclosure', 'tdsboard', 'esp32', 'driver', 'upper'], move: [[0, .3, E, 0, 0], [.2, .48, 0, 0, 54]],
    name: () => 'LMC6482 amplifier', text: () => 'Holds both electrodes at the same voltage and turns the tiny current between them into a voltage. The sensor resistor sets its range.',
    data: (r, h) => [['Output now', fix(Math.min(at(r, r.I, h), r.lim) * r.p.rf / 1000, 0) + ' mV'], ['Range with ' + r.p.rf / 1000 + ' kΩ', '±' + fix(r.lim) + ' µA']] },
  adc: { ids: [43], at: [73, -20, 42], side: 1, look: [.45, .8], ghost: ['top', 'screwA', 'screwB', 'screwC', 'enclosure', 'tdsboard', 'esp32', 'driver', 'upper'], move: [[0, .3, E, 0, 0], [.2, .48, 0, 0, 54]],
    name: () => 'ADS1115 converter', text: () => 'Turns the amplifier voltage into a number the controller can store.',
    data: r => [['Smallest step', fix(62.5 / r.p.rf * 1000, r.p.rf > 1e4 ? 2 : 1) + ' nA']] },
  plug: { ids: [45, 49], pick: 'boards', move: [[0, .3, E, 0, 0], [.2, .48, 0, 0, 54]] },
}
export const PARTS = Object.keys(GROUPS).filter(k => GROUPS[k].name) // the ones a visitor can select
export const LABELS = { station: ['zinc', 'copper', 'water', 'pump', 'temp', 'ph', 'tds', 'enclosure'], cell: ['zinc', 'copper', 'water', 'pump'], electronics: ['esp32', 'driver', 'amp', 'adc', 'boards'], exploded: ['zinc', 'copper', 'pump', 'ph', 'temp', 'esp32', 'amp', 'adc', 'tdsboard', 'enclosure'] }
