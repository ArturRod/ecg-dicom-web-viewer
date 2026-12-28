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

  //Configuration:
  public configuration = {
    //GRID:
    CELL_WIDTH: 1,  // The stroke width of cell lines, expressed in millimeters (≈0.26 px on a 96 DPI display)
    CELL_SIZE: 6,   // The cell size in pixels (≈1 mm visually)
    BLOCK_WIDTH: 2, // The stroke width of block lines, expressed in millimeters (≈0.53 px on a 96 DPI display)
    BLOCK_SIZE: 0,  //CELL_SIZE * 5, //The block size, each block includes 5*5 cells
    //ROWS and COLUMNS canvas separation I, II, III, aVR, aVL, aVF, V1, V2, V3, V4, V5, V6
    ROWS: 6,
    COLUMNS: 2,
    MIN_ROW_HEIGHT: 190, //Minimum height of each row in pixels, so that at 10mm/mV the leads are not cut or overlapped. If they do not fit there is vertical scroll.
    columnsText: [
      ["I", "II", "III", "aVR", "aVL", "aVF"], //Colum 1
      ["V1", "V2", "V3", "V4", "V5", "V6"],    //Colum 2
    ],
    //LINE ECG:
    CURVE_WIDTH: 1.5,   //The stroke width of curve
    SAMPLING_RATE: 125, //The number of samples per second (1/0.008)
    FREQUENCY: 250,     //The frequency to update the curve 25mm = 1000ms = 1s
    TIME: 0.25,         //Default <- 25mm/s -> Each square is 1 mm
    AMPLITUDE: 0.10,    //Default 10mm/mV  Each square is 1 mm
    //DESING:
    GRID_COLOR: "#F08080",
    LINE_COLOR: "#000033",
    BACKGROUND_COLOR: "#F9F8F2",
    HEIGHT_USER_INFO: 100, //Start grid draw.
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

    //Canvas resize:
    let restHeight = this.byId('divTableBody').clientHeight + this.byId('toolsECG').clientHeight;
    this.canvas.width = window.innerWidth;
    this.canvas.height = Math.max(window.innerHeight - restHeight, this.configuration.MIN_ROW_HEIGHT * this.configuration.ROWS); //Rest height information and buttons.
    //Only the canvas scrolls, the information and the buttons are always visible:
    let scroll = <HTMLElement> this.root.querySelector('.ecgCanvasScroll');
    scroll.style.maxHeight = `max(${this.configuration.MIN_ROW_HEIGHT}px, calc(100vh - ${restHeight}px))`;
    this.canvas.style.width = "100%";
    this.canvas.style.height = "85%"; //Aprox infoECG 15%

    //Color canvas:
    this.canvas.style.backgroundColor = this.configuration.BACKGROUND_COLOR;

    //Block size:
    this.configuration.BLOCK_SIZE = this.configuration.CELL_SIZE * 5;

    //Frequency data dcm:
    this.configuration.FREQUENCY = dataMg.samplingFrequency;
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
