import { KEY_UNIT_INFO } from '../constants/Constants';
import GenericCanvas from './GenericCanvas';
import MeasureTool from './tools/MeasureTool';
import TimeBar from './tools/TimeBar';

/**
 * Draw grid canvas template.
 */
class DrawECGCanvas extends GenericCanvas {
  private margin = 20; //Margin to draw elements.
  private changeValues = 0.05; //Value of change up down, left o right graph.
  public scale = 1;
  private scaleFactor = 0.8;
  //Tools, each view has its own:
  public timeBar: TimeBar;
  public measureTool: MeasureTool;
  //Changes that do not move the signal, the measure is still correct:
  private onlyLook = ['MEASURE_COLOR', 'LINE_COLOR', 'GRID_COLOR', 'BACKGROUND_COLOR', 'GRID_WIDTH', 'CURVE_WIDTH', 'ROW_SEPARATOR'];
  public notCalibrated: Array<string> = []; //Leads without sensitivity in the file, their mV are unknown.
  private compatible = true; //If the file is not compatible the ECG is never drawn.
  private defaults: any; //Configuration when the view is opened.
  public onChange = () => {}; //The configuration panel is updated when the buttons change something.
  //Pan and drag, each view has its own:
  public pan = { start: { x: null, y: null }, offset: { x: 0, y: 0 }, globaloffset: { x: 0, y: 0 } };

  constructor(id_canvas: string, dataMg: any, id_view: string) {
    super(id_canvas, dataMg, id_view);
    this.defaults = { ...this.configuration };
    this.timeBar = new TimeBar(this);
    this.measureTool = new MeasureTool(this);
    //Event buttons:
    this.buttonsEvents();
  }

  //--------------------------------------------------------
  //------------------ DRAW AND EVENTS ---------------------
  //--------------------------------------------------------
  //#region DRAW AND EVENTS:

  /**
   * Draw grid and views.
   * We don't put requestAnimationFrame since it only renders when we zoom, redraw or move, that's why I don't put the method to be loading all the time without need.
   */
  public draw() {
    if (!this.compatible) {
      this.drawNoCompatible();
      return;
    }
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    //Zoom:
    this.ctx.scale(this.scale, this.scale);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    //Pan:
    this.ctx.translate(this.pan.offset.x, this.pan.offset.y);
    //Draw:
    this.drawGrid();
    if (!this.drawECG()) {
      alert('AN ERROR HAS OCCURRED, THE DICOM INFORMATION IS NOT CORRECT.');
    }
    this.measureTool.draw();
    this.timeBar.update();
  }

  /**
   * Load view no compatible, the buttons are disabled so that the message does not disappear.
   */
  public drawNoCompatible() {
    this.compatible = false;
    this.root.querySelectorAll('button, input').forEach((element: any) => (element.disabled = true));
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.font = '3rem Arial';
    this.ctx.fillText('ECG NO COMPATIBLE', this.canvas.width / 2, this.canvas.height / 2);
  }

  /**
   * Events buttons.
   */
  private buttonsEvents() {
    //AMPLITUDE mm/mV:
    let buttonAmUp = this.byId('amplitudeUp');
    buttonAmUp.addEventListener('click', () => this.changeAmplitude(true));
    let buttonAmDown = this.byId('amplitudeDown');
    buttonAmDown.addEventListener('click', () => this.changeAmplitude(false));

    //TEMPO mm/s
    let buttonTempoUp = this.byId('timeLeft');
    buttonTempoUp.addEventListener('click', () => this.changeTempo(true));
    let buttonTempoDown = this.byId('timeRight');
    buttonTempoDown.addEventListener('click', () => this.changeTempo(false));

    //Zoom:
    let buttonZoomMax = this.byId('plus');
    buttonZoomMax.addEventListener('click', () => this.changeZoom(false));
    let buttonZoomMin = this.byId('minus');
    buttonZoomMin.addEventListener('click', () => this.changeZoom(true));

    //Reset:
    let buttonReset = this.byId('resetButton');
    buttonReset.addEventListener('click', () => this.resetView());

    //Center:
    let buttonCenter = this.byId('centerButton');
    buttonCenter.addEventListener('click', () => this.centerView());

    //Drag/Pan or measure:
    this.canvas.addEventListener('mousedown', e => (this.measureTool.measuring ? this.measureTool.start(e) : this.startPan(e)));
    this.canvas.addEventListener('mouseleave', () => this.endDrag());
    this.canvas.addEventListener('mouseup', () => this.endDrag());

    //Context Menu:
    this.canvas.addEventListener('contextmenu', e => this.showContextMenu(e));

    //Context Menu Items:
    let contextCenter = this.byId('contextCenter');
    contextCenter.addEventListener('click', () => {
      this.centerView();
      this.hideContextMenu();
    });

    let contextReset = this.byId('contextReset');
    contextReset.addEventListener('click', () => {
      this.resetView();
      this.hideContextMenu();
    });

    //Hide context menu on click elsewhere:
    document.addEventListener('click', () => this.hideContextMenu());
  }

  /**
   * Start pan.
   * @param e event.
   */
  private startPan(e) {
    this.canvas.addEventListener('mousemove', this.trackMouse); //The same function is not added twice.
    this.pan.start.x = e.clientX;
    this.pan.start.y = e.clientY;
  }

  /**
   * End pan or measure.
   */
  public endDrag() {
    if (this.measureTool.measuring) {
      this.measureTool.end();
    } else {
      this.endPan();
    }
  }

  /**
   * End pan.
   */
  private endPan() {
    this.canvas.removeEventListener('mousemove', this.trackMouse);
    this.pan.start.x = null;
    this.pan.start.y = null;
    this.pan.globaloffset.x = this.pan.offset.x;
    this.pan.globaloffset.y = this.pan.offset.y;
  }

  /**
   * Track mose x & y and redraw. Arrow function, so that endPan() can remove it.
   * @param e event.
   */
  private trackMouse = e => {
    var offsetX = e.clientX - this.pan.start.x;
    var offsetY = e.clientY - this.pan.start.y;
    this.pan.offset.x = this.pan.globaloffset.x + offsetX;
    this.pan.offset.y = this.pan.globaloffset.y + offsetY;
    this.draw();
  };

  /**
   * Change zoom, scale canvas.
   * @param min minimize or maximize
   */
  private changeZoom(min: boolean) {
    //Zoom:
    if (min) {
      this.scale *= this.scaleFactor;
    } else {
      this.scale /= this.scaleFactor;
    }
    //Max undefinded and min zoom = zoom base:
    if (this.scale <= 1) {
      this.scale = 1;
    }
    this.draw();
  }

  /**
   * Stroke width of the curve, thinner when zooming in to see the details.
   * @return the stroke width
   */
  private get curveWidth() {
    let steps = Math.round(Math.log(this.scale) / -Math.log(this.scaleFactor));
    return Math.max(0.5, this.configuration.CURVE_WIDTH - 0.2 * steps);
  }

  /**
   * Change amplitude
   * @param up up or down.
   */
  private changeAmplitude(up: boolean) {
    this.changeConfiguration({ AMPLITUDE: this.configuration.AMPLITUDE + (up ? this.changeValues : -this.changeValues) });
  }

  /**
   * Change tempo.
   * @param left left or right
   */
  private changeTempo(left: boolean) {
    this.changeConfiguration({ TIME: this.configuration.TIME + (left ? -this.changeValues : this.changeValues) });
  }

  /**
   * Change any value of the configuration and redraw. All the buttons and the configuration panel use it.
   * @param changes values of this.configuration.
   */
  public changeConfiguration(changes: any) {
    changes = { ...changes };
    //Max 1.0 = 100mm/mV and 100mm/s | min 0.05 = 5mm/mV and 5mm/s
    for (let key of ['AMPLITUDE', 'TIME']) {
      if (key in changes) {
        changes[key] = Math.round(changes[key] * 100) / 100;
        if (!(changes[key] <= 1.0 && changes[key] >= this.changeValues)) {
          return;
        }
      }
    }
    Object.assign(this.configuration, changes);
    if (Object.keys(changes).some(key => !this.onlyLook.includes(key))) {
      this.measureTool.clear(); //The box was drawn with other values.
    }
    if ('HIDDEN_INFO' in changes) {
      KEY_UNIT_INFO.forEach(({ key }) => {
        let cell = this.byId('cell' + key.replace(/ /g, ''));
        if (cell) {
          cell.style.display = changes.HIDDEN_INFO.includes(key) ? 'none' : '';
        }
      });
    }
    if (['ROWS', 'COLUMNS', 'CELL_SIZE', 'MIN_ROW_HEIGHT', 'HIDDEN_INFO'].some(key => key in changes)) {
      this.resize();
    }
    this.canvas.style.backgroundColor = this.configuration.BACKGROUND_COLOR;
    this.timeBar.limit();
    this.updateTexts();
    this.draw();
    this.onChange();
  }

  /**
   * Return all the configuration to the values it had when the view was opened.
   */
  public defaultConfiguration() {
    this.changeConfiguration(this.defaults);
  }

  /**
   * Update the texts of TIME and AMPLITUDE.
   */
  private updateTexts() {
    this.byId('textAmplitude').innerText = ' ' + Math.round(this.configuration.AMPLITUDE * 100) + 'mm/mV ';
    this.byId('textTime').innerText = ' ' + Math.round(this.configuration.TIME * 100) + 'mm/s ';
    this.updateHeader();
  }

  /**
   * Update SPEED and AMPLITUDE of the header, they only exist if they are in KEY_UNIT_INFO.
   */
  private updateHeader() {
    let speed = this.byId('infoSPEED');
    if (speed) {
      speed.innerText = Math.round(this.configuration.TIME * 100) + ' mm/sec';
    }
    let amplitude = this.byId('infoAMPLITUDE');
    if (amplitude) {
      amplitude.innerText = Math.round(this.configuration.AMPLITUDE * 100) + ' mm/mV';
    }
  }

  /**
   * Reset view to default values (zoom, pan, amplitude, time, etc.)
   */
  private resetView() {
    // Reset scale (zoom) to default value
    this.scale = 1;

    // Reset pan/offset to center
    this.pan.start.x = null;
    this.pan.start.y = null;
    this.pan.offset.x = 0;
    this.pan.offset.y = 0;
    this.pan.globaloffset.x = 0;
    this.pan.globaloffset.y = 0;

    // Reset to the first second
    this.timeBar.reset();

    // Reset amplitude (10mm/mV) and time (25mm/s) to default, update the texts and redraw
    this.changeConfiguration({ AMPLITUDE: 0.1, TIME: 0.25 });
  }

  /**
   * Center the view by resetting only pan/offset values
   */
  private centerView() {
    // Reset pan/offset to center the view
    this.pan.start.x = null;
    this.pan.start.y = null;
    this.pan.offset.x = 0;
    this.pan.offset.y = 0;
    this.pan.globaloffset.x = 0;
    this.pan.globaloffset.y = 0;

    // Redraw the canvas
    this.draw();
  }

  /**
   * Show context menu at cursor position
   */
  private showContextMenu(e) {
    e.preventDefault();

    const contextMenu = this.byId('contextMenu');
    const rect = this.canvas.getBoundingClientRect();

    // Position the context menu at the mouse position
    contextMenu.style.left = e.clientX - rect.left + 'px';
    contextMenu.style.top = e.clientY - rect.top + 'px';
    contextMenu.style.display = 'block';
  }

  /**
   * Hide context menu
   */
  private hideContextMenu() {
    const contextMenu = this.byId('contextMenu');
    if (contextMenu) {
      contextMenu.style.display = 'none';
    }
  }

  //#endregion

  //--------------------------------------------------------
  //----------------   DRAW GRID   -------------------------
  //--------------------------------------------------------
  //#region DRAW GRID
  /**
   * Draw the grid
   */
  private drawGrid() {
    let w = this.width - 1;
    let h = this.height - 1;
    let bs = this.blockSize;
    let cs = this.cellSize;
    let cellWidth = this.configuration.CELL_WIDTH * this.configuration.GRID_WIDTH;
    let blockWidth = this.configuration.BLOCK_WIDTH * this.configuration.GRID_WIDTH;
    let lw = this.ctx.lineWidth;
    let ss = this.ctx.strokeStyle;

    // Clear:
    this.ctx.clearRect(0, 0, w, h);

    this.ctx.strokeStyle = this.configuration.GRID_COLOR;

    //Horizontal:
    for (var y = h; y >= 0; y -= cs) {
      this.ctx.beginPath();
      this.ctx.lineWidth = (h - y) % bs ? cellWidth : blockWidth;
      this.drawLine(0, y, w, y);
      this.ctx.closePath();
      this.ctx.stroke();
    }

    //Vertical:
    for (var x = 0; x <= w; x += cs) {
      this.ctx.beginPath();
      this.ctx.lineWidth = x % bs ? cellWidth : blockWidth;
      this.drawLine(x, 0, x, h);
      this.ctx.closePath();
      this.ctx.stroke();
    }

    this.drawSeparators();
    this.ctx.lineWidth = lw;
    this.ctx.strokeStyle = ss;
    //Draw indicators:
    this.drawECGIndicators();
  }

  /**
   * Lines between the leads, under the trace. The ones between rows are optional, since the high waves cross them.
   */
  private drawSeparators() {
    this.ctx.strokeStyle = this.configuration.SEPARATOR_COLOR;
    this.ctx.lineWidth = 1.5;
    this.ctx.beginPath();
    for (let e = 1; e < this.configuration.COLUMNS; e++) {
      let x = (this.canvas.width / this.configuration.COLUMNS) * e;
      this.drawLine(x, 0, x, this.canvas.height);
    }
    for (let i = 1; i < this.configuration.ROWS && this.configuration.ROW_SEPARATOR; i++) {
      let y = (this.canvas.height / this.configuration.ROWS) * i;
      this.drawLine(0, y, this.canvas.width, y);
    }
    this.ctx.stroke();
  }

  /**
   * Horizontal positions of a column: name of the lead, calibration pulse, first sample and pixels to draw the signal.
   * @param column number of the column, from 0.
   * @return text, pulse, start & space in pixels
   */
  public columnGeometry(column: number) {
    let cs = this.cellSize;
    let gridWidth = this.canvas.width / this.configuration.COLUMNS;
    let text = gridWidth * column + 10;
    //The pulse starts on a line of the grid, to count its squares. It measures 7 squares and there is 1 more until the signal:
    let pulse = Math.ceil(text / cs) * cs;
    let start = this.configuration.CALIBRATION_PULSE ? pulse + 8 * cs : text + this.margin;
    return { text, pulse, start, space: Math.max(0, gridWidth * (column + 1) - this.margin - start) };
  }

  //Draw I, II, III, aVR, aVL, aVF, V1, V2, V3, V4, V5, V6
  private drawECGIndicators() {
    let gridHeight = this.canvas.height / this.configuration.ROWS;
    let columnsText = this.columnsText;
    this.ctx.font = 'small-caps 800 25px Times New Roman';
    //The name goes over the calibration pulse, without leaving the row:
    let up = this.margin;
    if (this.configuration.CALIBRATION_PULSE) {
      up = Math.max(up, Math.min(this.pxPerMv + 6, gridHeight / 2 - 22));
    }
    //Inicialize array:
    this.positionsDraw = new Array();
    //COLUMNS:
    for (let e = 0; e < this.configuration.COLUMNS; e++) {
      let { text, pulse, start, space } = this.columnGeometry(e);
      //ROWS:
      for (let i = 0; i < this.configuration.ROWS; i++) {
        //0 mV on a line of the grid, which starts at the bottom:
        let bottom = this.height - 1;
        let height = bottom - Math.round((bottom - gridHeight * (i + 0.5)) / this.cellSize) * this.cellSize;
        this.ctx.fillText(columnsText[e][i], text, height - up);
        //Save positions for drawECG:
        this.positionsDraw.push({ name: columnsText[e][i], height, pulse, start, space });
      }
    }
  }
  //#endregion

  //--------------------------------------------------------
  //----------------    DRAW ECG   -------------------------
  //--------------------------------------------------------
  //#region DRAW ECG

  /**
   * Draw lines.
   */
  private drawECG() {
    //Scale, the same for all leads and any sampling frequency:
    let pxPerMv = this.pxPerMv;
    let pxPerSample = this.pxPerSecond / this.dataMg.samplingFrequency;
    let first = Math.round(this.timeBar.start * this.dataMg.samplingFrequency); //First sample, from the time bar.
    let notDrawn = [];
    this.notCalibrated = [];

    //CHANNELS:
    for (let ileads = 0; ileads < this.dataMg.leads.length; ileads++) {
      let lead = this.dataMg.leads[ileads];
      //Read position to start draw:
      let objPosition = this.ReadObjPosition(ileads);
      //Lead without a place in the view, the others are still drawn:
      if (objPosition == null) {
        notDrawn.push(lead.source || '?');
        continue;
      }
      //Position of each sample that fits in the column:
      let { start, space, height } = objPosition;
      let points = [];
      for (let i = first; i < lead.signal.length && (i - first) * pxPerSample < space; i++) {
        points.push(start + (i - first) * pxPerSample, height - lead.signal[i] * pxPerMv);
      }

      //Line options:
      this.ctx.strokeStyle = this.configuration.LINE_COLOR;
      this.ctx.lineWidth = this.curveWidth;
      this.ctx.lineCap = 'round';
      this.ctx.lineJoin = 'round';

      //Use spline true o false:
      if (this.configuration.SPLINE) {
        this.DrawSpline(points);
      } else {
        this.DrawLines(points);
      }

      //The pulse is only true if the file says how many mV each bit is:
      if (lead.calibrated === false) {
        this.notCalibrated.push(objPosition.name);
      } else if (this.configuration.CALIBRATION_PULSE) {
        this.drawPulse(objPosition);
      }
    }
    //Warn in the view, a lead must not be missing without notice:
    if (notDrawn.length > 0) {
      this.ctx.font = 'bold 14px Arial';
      this.ctx.fillText('LEADS NOT DRAWN: ' + notDrawn.join(', '), 10, this.canvas.height - 10);
    }
    let drawn = this.dataMg.leads.length > notDrawn.length;
    //Clear data:
    this.positionsDraw = null;
    return drawn;
  }

  //Calibration pulse, 1 mV high and 5 squares wide, with the same scale as the signal.
  private drawPulse({ pulse, height }) {
    let cs = this.cellSize;
    let top = height - this.pxPerMv;
    this.ctx.beginPath();
    this.ctx.moveTo(pulse, height);
    this.ctx.lineTo(pulse + cs, height);
    this.ctx.lineTo(pulse + cs, top);
    this.ctx.lineTo(pulse + 6 * cs, top);
    this.ctx.lineTo(pulse + 6 * cs, height);
    this.ctx.lineTo(pulse + 7 * cs, height);
    this.ctx.stroke();
  }

  //Join the samples with straight lines, in a single path.
  private DrawLines(points) {
    if (points.length === 0) {
      return; //Lead shorter than the others.
    }
    this.ctx.beginPath();
    this.ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) {
      this.ctx.lineTo(points[i], points[i + 1]);
    }
    this.ctx.stroke();
  }

  //Draws smooth, continuous curve used in mathematics and computer graphics to interpolate or smooth data.
  //Cardinal spline, it goes exactly through every sample. SPLINE_SEGMENTS is the maximum number of lines between two samples:
  //only the ones that can be seen are calculated, one for each half pixel.
  private DrawSpline(points) {
    //If there are less than 4 points (8 coordinates), draw the original points.
    if (points.length < 8) {
      this.DrawLines(points);
      return;
    }
    let last = points.length - 2;
    let tension = this.configuration.SPLINE_TENSION;
    let maxSegments = Math.max(1, Math.floor(this.configuration.SPLINE_SEGMENTS));

    this.ctx.beginPath();
    this.ctx.moveTo(points[0], points[1]);
    for (let i = 0; i < last; i += 2) {
      //Previous and next samples, the first and last ones are repeated at the edges:
      let prev = Math.max(i - 2, 0);
      let next = Math.min(i + 4, last);
      let x1 = points[i];
      let y1 = points[i + 1];
      let x2 = points[i + 2];
      let y2 = points[i + 3];
      //Tensors in the x and y direction:
      let t1x = (x2 - points[prev]) * tension;
      let t2x = (points[next] - x1) * tension;
      let t1y = (y2 - points[prev + 1]) * tension;
      let t2y = (points[next + 1] - y1) * tension;
      //Divides the segment between two points:
      let length = Math.max(Math.abs(x2 - x1) + Math.abs(y2 - y1), Math.abs(t1x) + Math.abs(t1y), Math.abs(t2x) + Math.abs(t2y));
      let segments = Math.min(maxSegments, Math.max(1, Math.ceil(length * this.scale * 2)));
      for (let t = 1; t < segments; t++) {
        //Powers of st:
        let st = t / segments;
        let pow2 = st * st;
        let pow3 = pow2 * st;
        //Coefficients for cubic interpolation:
        let c1 = 2 * pow3 - 3 * pow2 + 1;
        let c2 = -(2 * pow3) + 3 * pow2;
        let c3 = pow3 - 2 * pow2 + st;
        let c4 = pow3 - pow2;
        this.ctx.lineTo(c1 * x1 + c2 * x2 + c3 * t1x + c4 * t2x, c1 * y1 + c2 * y2 + c3 * t1y + c4 * t2y);
      }
      //The sample itself, exact:
      this.ctx.lineTo(x2, y2);
    }
    this.ctx.stroke();
  }

  //Read object position to start draw:
  private ReadObjPosition(position) {
    let lead = this.dataMg.leads[position];
    //The leads are sorted but the channels keep the order of the file, lead.channel relates them:
    let channel = this.dataMg.channelDefinitionSequence[lead.channel ?? position];
    let code = channel?.ChannelLabel; //Comes in correct format split === 1
    //No exist ChannelLabel code:
    if (code == undefined) {
      let codeMeaning = channel?.ChannelSourceSequence?.[0]?.CodeMeaning;
      if (codeMeaning != undefined) {
        if (codeMeaning.split(' ').length === 1) {
          //Comes in correct format
          code = codeMeaning;
        } else if (codeMeaning.split(' ').length === 2 || codeMeaning.split(' ').length === 3) {
          //3 text + Bethoven:
          code = codeMeaning.split(' ')[1];
        }
      }
    } else {
      if (code.split(' ').length === 2 || code.split(' ').length === 3) {
        //3 text + Bethoven:
        code = code.split(' ')[1];
      } else if (code.split('_').length === 2 || code.split('_').length === 3) {
        //3 text + Bethoven or _ separator:
        code = code.split('_')[1];
      }
    }

    //Search position to draw, first with the label and then with the channel source:
    for (let name of [code, lead.source]) {
      let clean = (name || '').replace(/[ \0]/g, '').toUpperCase(); //Remove spaces: \u0000, \x00... All mayus compare.
      let objPosition = this.positionsDraw.find(obj => obj.name.toUpperCase() === clean);
      if (objPosition) {
        return objPosition;
      }
    }
    return null; //There is no correct information.
  }

  //#endregion
}

export default DrawECGCanvas;
