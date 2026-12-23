<p align="center"><img src="public/mark.svg" width="56" alt="Solinas logo"></p>

<h1 align="center">Solinas</h1>

<p align="center"><b>Tracking corrosion between samples.</b><br>A continuous plumbing corrosion logger for communities, designed for The Water Challenge in the 2026–2027 Conrad Challenge.</p>

<p align="center">
  <a href="#the-problem">Problem</a> ·
  <a href="#our-approach">Approach</a> ·
  <a href="#the-simulation-lab">Simulation Lab</a> ·
  <a href="#what-the-model-shows">Results</a> ·
  <a href="#scope-and-limitations">Limitations</a> ·
  <a href="#run-the-project">Run it</a>
</p>

![Solinas homepage with the 3D model of the corrosion logger](previews/home.jpg)

> [!NOTE]
> Solinas is a design. The logger has not been built or measured yet, and every result below is simulated.

## The problem

A water sample captures one moment. Water can sit in pipes overnight or for days at a time, and conditions change again when the taps start running. A single reading can miss that.

Solinas is designed to fill the gap between samples by logging a corrosion signal continuously, so a community can see when conditions change and when to investigate.

## Our approach

Two metal strips, zinc and copper, sit in a water sample and are joined by a wire. Zinc gives up electrons more easily than copper, so it corrodes and a small current flows through the wire. The logger is designed to record that current once a minute, so it can be read alongside the water conditions that affect it.

| Stage | Component | Role |
|---|---|---|
| Sense | Zinc and copper electrodes | Produce a current as the zinc corrodes |
| Context | Temperature and dissolved solids probes | Describe the water during the test |
| Context | PASCO pH probe | Measures pH separately; it is not wired to the logger, so the value is entered by hand |
| Circulate (optional) | Submersible pump and driver | Compare still water with moving water |
| Amplify | LMC6482 amplifier | Turns the tiny current into a voltage |
| Digitize | ADS1115 converter | Turns the voltage into a number |
| Record | ESP32-S3 controller | Designed to write one timestamped row per minute |

![Exploded view of the station with its probes, jar, circuit boards and enclosure](previews/lab-exploded.jpg)

<p align="center"><i>The station separated into its parts. The 3D model comes from our CAD assembly of 67 solids.</i></p>

## The Simulation Lab

The website includes an interactive lab where anyone can change the water, run a virtual test and see how the corrosion current responds.

![Cutaway of the station beside the test settings, measurements and current chart](previews/lab-cutaway.jpg)

- **Explore the device.** Rotate it, cut it open, separate its parts, or select a component to read what it does.
- **Change the conditions.** Adjust temperature, pH, salinity, minerals, dissolved oxygen, flow, the metal pair and the electrode geometry.
- **Follow the test over time.** Charts of current, estimated metal loss, corrosion rate and sensor readings share a timeline with the 3D view.
- **Compare experiments.** Save a run as a baseline and see what changed and why.
- **Work with data.** Export a simulated log as CSV, or import a measured one and fit the model to it.

| Compare two runs | Inspect the electronics |
|:---:|:---:|
| ![Test cell with two current curves compared](previews/lab-cell-compared.jpg) | ![Close view of the circuit boards](previews/lab-electronics.jpg) |

### Start here: the guided experiment

Select **Guided experiment** at the top of the lab. Six short steps introduce the device, set a tap water baseline, add salt, move the water, and explain why continuous logging matters.

![First step of the guided experiment](previews/lab-guide.jpg)

### On a phone

<p align="center">
  <img src="previews/phone-model.jpg" width="30%" alt="3D model on a phone">
  <img src="previews/phone-vars.jpg" width="30%" alt="Test settings on a phone">
  <img src="previews/phone-results.jpg" width="30%" alt="Chart and measurements on a phone">
</p>

## What the model shows

These are **simulated** results for the lab's six presets: a zinc and copper pair, 1 cm² exposed, 24 hours.

| Preset | Salinity | Flow | Average current | Estimated zinc loss | Penetration rate |
|---|---:|---:|---:|---:|---:|
| Still water (reference) | 500 mg/L | 0 cm/s | 32.1 µA | 1.31 mg | 0.67 mm/year |
| Low salinity | 100 mg/L | 0 cm/s | 30.2 µA | 1.24 mg | 0.63 mm/year |
| High salinity | 1,000 mg/L | 0 cm/s | 32.8 µA | 1.34 mg | 0.69 mm/year |
| Circulating water | 500 mg/L | 3 cm/s | 147 µA | 6.04 mg | 3.09 mm/year |
| Tap water | 40 mg/L | 0 cm/s | 27.6 µA | 1.13 mg | 0.58 mm/year |
| Creek water | 60 mg/L | 5 cm/s | 150 µA | 6.27 mg | 3.21 mm/year |

Tap and creek water also differ from the reference in temperature, pH and minerals, and creek water in oxygen.

**Sensor range:** with the planned 10 kΩ resistor the logger reads up to about 160 µA. The circulating and creek runs peak at about 188 and 178 µA, so a real logger would miss the top of those curves. A smaller exposed surface or slower flow would keep them in range.

**The main prediction:** in still water, a tenfold increase in salt (100 to 1,000 mg/L) raises the current by about 9%. Moving the same reference water at 3 cm/s raises it about 4.6 times, because oxygen reaches the copper faster. The same water could therefore corrode metal at very different rates as conditions change, which is the case for logging over time. Controlled tests still need to confirm this.

### The science behind it

- **Current** is where the push between the two metals balances the resistance of the water, limited by how fast oxygen arrives.
- **Metal loss** follows Faraday's law.
- **Penetration rate** uses the ASTM G102 conversion from current.
- **Conductivity** follows the Kohlrausch–Onsager relation for sodium chloride.
- **Oxygen supply** uses laminar flow over a flat plate.

The full equations and assumptions are in the lab under **Model & assumptions**.

## Scope and limitations

> [!IMPORTANT]
> Solinas studies corrosion in test strips. It does not measure lead concentration and cannot determine whether water is safe to drink.

- **The results are simulated.** The model uses textbook values, not measurements from our cell. A real test could read two or three times higher or lower.
- **The direction is more reliable than the number.** The weakest estimates are how quickly a corrosion film slows the current and how much zinc corrodes on its own. The water speed the pump would give is also a guess.
- **The rate bands are ours.** Low, medium and high are labels chosen by the team, not a safety standard.
- **Some visuals are illustrative.** Particles, cables, water and separation distances are not to scale.

**Next step:** build the logger, compare the logged signal with measured metal loss in controlled tests, then replace the estimated values with measured ones.

## Run the project

You need [Node.js](https://nodejs.org) 22.12 or newer.

```sh
npm ci
npm run dev
```

Open the address printed in the terminal. The lab is at `/simulator/`.

| Command | Purpose |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Build the static site into `dist/` |
| `npm run preview` | Serve the built site locally |
| `npm test` | Check the calculations against the original model in `source/` |
| `node check.mjs` | Test the built site in Chrome and refresh the screenshots in `previews/` |

Run `npm run preview` before `node check.mjs`. If port 4173 is taken, add `-- --port 4180` to the preview command and pass `http://127.0.0.1:4180/` to the check.

### Project structure

```text
index.html, main.js, style.css   Homepage, scroll-through 3D diagram and team section
wordmark.js                      Solinas lettering on the 3D model
simulator/                       Simulation Lab
  model.js                       Corrosion model
  scene.js, components.js        3D view and component descriptions
  charts.js, readout.js          Charts and measurements
  guide.js, theory.js            Guided experiment, equations and assumptions
public/                          3D model data, fonts and icons
previews/                        Screenshots
source/                          Original CAD and simulator files (not published)
```

<details>
<summary><b>Maintenance notes</b></summary>

- Deploy only `dist/`, at the root of a web server. Keep `source/` private.
- `simulator/model.js` is the original calculation code with only its export line changed.
- To convert an updated CAD file, run `node convert.cjs`. It regenerates `parts.json` and `public/station.dat` together. Then run `node flatten-tray.mjs`, which removes the old lettering from the tray so `wordmark.js` can print Solinas there. Mesh indices correspond to `parts.txt`.
- After a model change, run `node check.mjs --poster` to refresh the loading image, then rebuild.

</details>

### Built with

[Three.js](https://threejs.org) for 3D, [KaTeX](https://katex.org) for equations and [Vite](https://vite.dev) for the build. The fonts are Manrope and Geist Mono. The build includes the third-party licenses.
