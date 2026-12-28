import { KEY_UNIT_INFO } from '../constants/Constants';
import DrawECGCanvas from '../draw/DrawECGCanvas';

//Values from 5 to 100, the same as the buttons of AMPLITUDE and TIME:
const STEPS = Array.from({ length: 20 }, (_, i) => (i + 1) * 5);

/**
 * Fields of the panel. Each one changes a value of GenericCanvas.configuration:
 * options -> list of [text, value], without options -> checkbox, color -> color.
 */
const GROUPS: Array<{ title: string; fields: Array<any> }> = [
  {
    title: 'SCALE',
    fields: [
      { id: 'cfgAmplitude', text: 'Amplitude', key: 'AMPLITUDE', options: STEPS.map(mm => [`${mm} mm/mV`, mm / 100]) },
      { id: 'cfgTime', text: 'Time', key: 'TIME', options: STEPS.map(mm => [`${mm} mm/s`, mm / 100]) },
      { id: 'cfgPulse', text: 'Calibration pulse (1 mV)', key: 'CALIBRATION_PULSE' }
    ]
  },
  {
    title: 'TRACE',
    fields: [
      {
        id: 'cfgLineWidth',
        text: 'Line width',
        key: 'CURVE_WIDTH',
        options: [
          ['Thin', 1],
          ['Normal', 1.5],
          ['Thick', 2.5]
        ]
      },
      { id: 'cfgLineColor', text: 'Line color', key: 'LINE_COLOR', color: true },
      { id: 'cfgSpline', text: 'Spline (estimated curve)', key: 'SPLINE' },
      { id: 'cfgTension', text: 'Spline tension', key: 'SPLINE_TENSION', options: [0, 0.25, 0.5, 0.75, 1].map(n => [String(n), n]) },
      { id: 'cfgSegments', text: 'Spline segments', key: 'SPLINE_SEGMENTS', options: [2, 4, 8, 16, 32].map(n => [String(n), n]) }
    ]
  },
  {
    title: 'MEASURE',
    fields: [{ id: 'cfgMeasureColor', text: 'Measure color', key: 'MEASURE_COLOR', color: true }]
  },
  {
    title: 'GRID',
    fields: [
      {
        id: 'cfgGridWidth',
        text: 'Grid width',
        key: 'GRID_WIDTH',
        options: [
          ['Thin', 0.5],
          ['Normal', 1],
          ['Thick', 2]
        ]
      },
      { id: 'cfgGridColor', text: 'Grid color', key: 'GRID_COLOR', color: true },
      { id: 'cfgBackground', text: 'Background', key: 'BACKGROUND_COLOR', color: true },
      { id: 'cfgCellSize', text: 'Square size (1 mm)', key: 'CELL_SIZE', options: [4, 6, 8, 10].map(px => [`${px} px`, px]) }
    ]
  },
  {
    title: 'LAYOUT',
    fields: [
      {
        id: 'cfgLayout',
        text: 'Rows x columns',
        key: 'ROWS',
        options: [
          ['6 x 2', 6],
          ['3 x 4', 3],
          ['12 x 1', 12]
        ],
        change: rows => ({ ROWS: rows, COLUMNS: 12 / rows })
      },
      { id: 'cfgChestFirst', text: 'V1-V6 first', key: 'CHEST_FIRST' },
      { id: 'cfgRowHeight', text: 'Minimum row height', key: 'MIN_ROW_HEIGHT', options: [130, 190, 250, 310].map(px => [`${px} px`, px]) },
      { id: 'cfgRowSeparator', text: 'Lines between rows', key: 'ROW_SEPARATOR' }
    ]
  }
];

/**
 * Configuration panel of a view. The changes are only for this view and are lost when another ECG is opened.
 */
class ConfigPanel {
  private canvas: DrawECGCanvas;
  private info: Array<string>; //Keys of the header that this file has.

  /**
   * Constructor.
   * @param canvas view that is configured.
   */
  constructor(canvas: DrawECGCanvas) {
    this.canvas = canvas;
    this.info = KEY_UNIT_INFO.map(({ key }) => key).filter(key => canvas.byId(this.infoId('cell', key)));
    let panel = canvas.byId('configPanel');
    panel.innerHTML = this.html(); //Only constants, without data of the file.

    canvas.byId('configButton').addEventListener('click', () => this.show(panel.style.display === 'none'));
    canvas.byId('configClose').addEventListener('click', () => this.show(false));
    canvas.byId('configDefault').addEventListener('click', () => canvas.defaultConfiguration());
    GROUPS.forEach(({ fields }) =>
      fields.forEach(field => {
        let input = <HTMLInputElement>canvas.byId(field.id);
        input.addEventListener(field.color ? 'input' : 'change', () => {
          let value = field.color ? input.value : field.options ? Number(input.value) : input.checked;
          canvas.changeConfiguration(field.change ? field.change(value) : { [field.key]: value });
        });
      })
    );
    this.info.forEach(key => {
      let input = <HTMLInputElement>canvas.byId(this.infoId('cfgInfo', key));
      input.addEventListener('change', () => {
        let hidden = canvas.configuration.HIDDEN_INFO.filter(other => other !== key);
        canvas.changeConfiguration({ HIDDEN_INFO: input.checked ? hidden : [...hidden, key] });
      });
    });
    //The buttons of the view also change the configuration:
    canvas.onChange = () => this.update();
    this.update();
  }

  /**
   * Id of an element of the header.
   * @param prefix start of the id.
   * @param key key of KEY_UNIT_INFO.
   * @return the id, without spaces
   */
  private infoId(prefix: string, key: string) {
    return prefix + key.replace(/ /g, '');
  }

  /**
   * Show or hide the panel.
   * @param visible show or hide
   */
  private show(visible: boolean) {
    this.canvas.byId('configPanel').style.display = visible ? 'block' : 'none';
    this.canvas.byId('configButton').className = visible ? 'active' : '';
  }

  /**
   * Show the current values.
   */
  private update() {
    let configuration = this.canvas.configuration;
    GROUPS.forEach(({ fields }) =>
      fields.forEach(({ id, key, options, color }) => {
        let input = <HTMLInputElement>this.canvas.byId(id);
        if (options || color) {
          input.value = color ? configuration[key].toLowerCase() : String(configuration[key]);
        } else {
          input.checked = configuration[key];
        }
      })
    );
    this.info.forEach(key => {
      (<HTMLInputElement>this.canvas.byId(this.infoId('cfgInfo', key))).checked = !configuration.HIDDEN_INFO.includes(key);
    });
  }

  /**
   * Create struct of the panel.
   * @return string html
   */
  private html() {
    let configuration = this.canvas.configuration;
    let row = (text, input) => `<label class="configRow"><span>${text}</span>${input}</label>`;
    let html = '<div class="configTitle">CONFIGURATION<button id="configClose" aria-label="Close">&#10005;</button></div>';
    GROUPS.forEach(({ title, fields }) => {
      html += `<div class="configGroup">${title}</div>`;
      fields.forEach(({ id, text, key, options, color }) => {
        if (options) {
          //A value of the constant SPLINE that is not in the list is also shown:
          let all = options.some(([, value]) => value === configuration[key])
            ? options
            : [...options, [String(configuration[key]), configuration[key]]];
          html += row(text, `<select id="${id}">${all.map(([name, value]) => `<option value="${value}">${name}</option>`).join('')}</select>`);
        } else {
          html += row(text, `<input type="${color ? 'color' : 'checkbox'}" id="${id}" />`);
        }
      });
    });
    if (this.info.length > 0) {
      html += '<div class="configGroup">HEADER</div>';
      this.info.forEach(key => (html += row(key, `<input type="checkbox" id="${this.infoId('cfgInfo', key)}" />`)));
    }
    return html + '<button id="configDefault">DEFAULT VALUES</button>';
  }
}
export default ConfigPanel;
