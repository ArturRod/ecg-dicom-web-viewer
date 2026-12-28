import { CHEST_LEADS, LIMB_LEADS, SPLINE } from '../constants/Constants';

/**
 * Generic class canvas.
 */
class GenericCanvas {
  public id_canvas: string;
  public root: HTMLElement; //View that contains this canvas and its buttons.
  public dataMg: any;
  //Canvas ECG:
  public canvas: HTMLCanvasElement;
  public ctx: CanvasRenderingContext2D;
  public positionsDraw: Array<any>;

  //Configuration, each view has its own:
  public configuration = {
    //GRID:
    CELL_WIDTH: 1,  // The stroke width of cell lines, expressed in millimeters (≈0.26 px on a 96 DPI display)
    CELL_SIZE: 6,   // The cell size in pixels (≈1 mm visually)
    BLOCK_WIDTH: 2, // The stroke width of block lines, expressed in millimeters (≈0.53 px on a 96 DPI display)
    GRID_WIDTH: 1,  // Multiplies CELL_WIDTH and BLOCK_WIDTH
    //ROWS and COLUMNS canvas separation I, II, III, aVR, aVL, aVF, V1, V2, V3, V4, V5, V6
    ROWS: 6,
    COLUMNS: 2,
    CHEST_FIRST: false,  //V1 to V6 before I to aVF
    MIN_ROW_HEIGHT: 190, //Minimum height of each row in pixels with CELL_SIZE 6, so that at 10mm/mV the leads are not cut or overlapped. If they do not fit there is vertical scroll.
    ROW_SEPARATOR: false, //Lines between rows, the ones between columns are always drawn
    CALIBRATION_PULSE: true, //Pulse of 1 mV at the beginning of each lead
    //LINE ECG:
    CURVE_WIDTH: 1.5,   //The stroke width of curve
    SPLINE: SPLINE.enable, //Default values of the constant SPLINE
    SPLINE_TENSION: SPLINE.tension,
    SPLINE_SEGMENTS: SPLINE.numOfSegments,
    SAMPLING_RATE: 125, //The number of samples per second (1/0.008)
    FREQUENCY: 250,     //The frequency to update the curve 25mm = 1000ms = 1s
    TIME: 0.25,         //Default <- 25mm/s -> Each square is 1 mm
    AMPLITUDE: 0.10,    //Default 10mm/mV  Each square is 1 mm
    //DESING:
    GRID_COLOR: "#F08080",
    LINE_COLOR: "#000000",
    SEPARATOR_COLOR: "#808080",
    MEASURE_COLOR: "#00695C",
    BACKGROUND_COLOR: "#F9F8F2",
    HEIGHT_USER_INFO: 100, //Start grid draw.
    HIDDEN_INFO: [], //Keys of KEY_UNIT_INFO hidden in the header
  };

  /**
   * Constructor.
   * @param id_canvas ID Canvas view.
   * @param dataMg data Dicom.
   * @param id_view ID of the view that contains the canvas.
   */
  constructor(id_canvas: string, dataMg: any, id_view: string) {
    this.root = document.getElementById(id_view);
    this.dataMg = dataMg;

    //Canvas ECG:
    this.canvas = <HTMLCanvasElement> this.root.querySelector('canvas');
    this.ctx = this.canvas.getContext("2d");

    //Adjusts line thickness based on screen resolution:
    const dpr = window.devicePixelRatio || 1;
    const pxPerMm = 3.78 * dpr; //On a normal monitor (96 DPI), 1 mm ≈ 3.78 px

    // Each cell measures 1 mm; the actual 1 mm stroke would be:
    this.configuration.CELL_WIDTH /= pxPerMm;   // ≈ 0.26 px a DPR = 1
    this.configuration.BLOCK_WIDTH /= pxPerMm;  // ≈ 0.53 px a DPR = 1

    this.resize();

    //Color canvas:
    this.canvas.style.backgroundColor = this.configuration.BACKGROUND_COLOR;

    //Frequency data dcm:
    this.configuration.FREQUENCY = dataMg.samplingFrequency;
  }
  
  /**
   * Size of the canvas for the current rows, the information and the buttons.
   */
  public resize() {
    let restHeight = ['divTableBody', 'toolsECG', 'timeBar'].reduce((total, id) => total + this.byId(id).offsetHeight, 0); //With their borders.
    //Bigger squares need higher rows:
    let minRowHeight = Math.round((this.configuration.MIN_ROW_HEIGHT * this.configuration.CELL_SIZE) / 6);
    this.canvas.width = window.innerWidth;
    this.canvas.height = Math.max(window.innerHeight - restHeight, minRowHeight * this.configuration.ROWS); //Rest height information and buttons.
    //Only the canvas scrolls, the information and the buttons are always visible:
    let scroll = <HTMLElement> this.root.querySelector('.ecgCanvasScroll');
    scroll.style.maxHeight = `max(${minRowHeight}px, calc(100vh - ${restHeight}px))`;
    this.canvas.style.width = "100%";
    this.canvas.style.height = "85%"; //Aprox infoECG 15%
  }

  /**
   * Names of the leads of each column.
   * @return one array for each column
   */
  public get columnsText(): string[][] {
    let leads = this.configuration.CHEST_FIRST ? [...CHEST_LEADS, ...LIMB_LEADS] : [...LIMB_LEADS, ...CHEST_LEADS];
    let columns = [];
    for (let e = 0; e < this.configuration.COLUMNS; e++) {
      columns.push(leads.slice(e * this.configuration.ROWS, (e + 1) * this.configuration.ROWS));
    }
    return columns;
  }

  /**
   * Pixels of 1 mV, the same for all leads. Each square of the grid is 1 mm = CELL_SIZE px. AMPLITUDE 0.10 = 10mm/mV
   * @return the pixels of 1 mV
   */
  public get pxPerMv() {
    return this.configuration.AMPLITUDE * 100 * this.cellSize;
  }

  /**
   * Pixels of 1 second, for any sampling frequency. TIME 0.25 = 25mm/s
   * @return the pixels of 1 second
   */
  public get pxPerSecond() {
    return this.configuration.TIME * 100 * this.cellSize;
  }

  /**
   * Search an element only inside this view, since several views in the same page repeat the ids.
   * @param id element id.
   */
  public byId(id: string): HTMLElement {
    return this.root.querySelector('#' + id);
  }

  /**
   * Draw a line from point (x1, y1) to point (x2, y2)
   * @param x1 moveTo(x1).
   * @param y1 moveTo(y1).
   * @param x2 lineTo(x2).
   * @param y2 lineTo(y2).
   */
  public drawLine(x1: number, y1: number, x2: number, y2:number) {
    this.ctx.moveTo(x1, y1);
    this.ctx.lineTo(x2, y2);
  }

  //GET Methods:
  /**
   * Returns the cell size
   * @return the cell size
   */
  public get cellSize() {
    return this.configuration.CELL_SIZE;
  }

  /**
   * Returns the block size
   * @return the block size
   */
  public get blockSize() {
    return 5 * this.configuration.CELL_SIZE;
  }

  /**
   * Returns the number of cells per period
   * @return the number of cells per period
   */
  public get cellsPerPeriod() {
    return Math.floor(this.width / this.cellSize);
  }

  /**
   * Returns the number of samples per cell
   * @return the number of samples per cell
   */
  public get samplesPerCell() {
    return 0.04 * this.samplingRate;
  }

  /**
   * Returns the number of samples per second
   * @return the number of samples per second
   */
  public get samplingRate() {
    return this.configuration.SAMPLING_RATE;
  }

  /**
   * Returns the number of samples per period
   * @return the number of samples per period
   */
  public get samplesPerPeriod() {
    return Math.floor(
      0.04 * this.samplingRate * (this.width / this.cellSize)
    );
  }

  /**
   * Returns the width of this electrocardiogram
   * @return the width of this electrocardiogram
   */
  public get width() {
    return this.ctx.canvas.width;
  }

  /**
   * Returns the height of this electrocardiogram
   * @return the height of this electrocardiogram
   */
  public get height() {
    return this.ctx.canvas.height;
  }

  /**
   * Returns the period (seconds) of this electrocardiogram
   * @return the period of this electrocardiogram
   */
  public get period() {
    return (0.04 * this.width) / this.cellSize;
  }

  /**
   * Change time.
   */
  public set time(time: number){
    this.configuration.TIME = time;
  }

  /**
   * Change amplitude.
   */
  public set amplitude(ampli: number){
    this.configuration.AMPLITUDE = ampli;
  }
}
export default GenericCanvas;
