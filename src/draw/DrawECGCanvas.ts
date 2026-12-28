import { SPLINE } from '../constants/Constants';
import GenericCanvas from './GenericCanvas';

/**
 * Draw grid canvas template.
 */
class DrawECGCanvas extends GenericCanvas {
  private margin = 20; //Margin to draw elements.
  private changeValues = 0.05; //Value of change up down, left o right graph.
  private scale = 1;
  private scaleFactor = 0.8;
  //Pan and drag, each view has its own:
  private pan = { start: { x: null, y: null }, offset: { x: 0, y: 0 }, globaloffset: { x: 0, y: 0 } };

  constructor(id_canvas: string, dataMg: any, id_view: string) {
    super(id_canvas, dataMg, id_view);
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
  }

  /**
   * Load view no compatible:
   */
  public drawNoCompatible() {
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

    //Drag/Pan:
    this.canvas.addEventListener('mousedown', e => this.startPan(e));
    this.canvas.addEventListener('mouseleave', () => this.endPan());
    this.canvas.addEventListener('mouseup', () => this.endPan());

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
   * Change zoom, scale canvas, and adjust line stroke.
   * @param min minimize or maximize
   */
  private changeZoom(min: boolean) {
    //Zoom:
    if (min) {
      this.scale *= this.scaleFactor;
      if (this.configuration.CURVE_WIDTH < 1.5 && this.scale < 3.8) {
        this.configuration.CURVE_WIDTH += 0.2;
      }
    } else {
      this.scale /= this.scaleFactor;
      if (this.configuration.CURVE_WIDTH > 0.5) {
        this.configuration.CURVE_WIDTH -= 0.2;
      }
    }
    //Max undefinded and min zoom = zoom base:
    if (this.scale <= 1) {
      this.scale = 1;
    }
    this.draw();
  }

  /**
   * Change amplitude
   * @param up up or down.
   */
  private changeAmplitude(up: boolean) {
    let ampli;
    if (up) {
      ampli = this.configuration.AMPLITUDE + this.changeValues;
    } else {
      ampli = this.configuration.AMPLITUDE - this.changeValues;
    }
    ampli = Math.round(ampli * 100) / 100;
    //Max 1.0 = 100mm/mV | min 0.05 = 5mm/mV
    if (ampli <= 1.0 && ampli >= this.changeValues) {
      //Change amplitude:
      this.amplitude = ampli;
      this.draw();

      //Update text:
      let text = this.byId('textAmplitude');
      text.innerText = ' ' + Math.round(ampli * 100) + 'mm/mV ';
      this.updateHeader();
    }
  }

  /**
   * Change tempo.
   * @param left left or right
   */
  private changeTempo(left: boolean) {
    let time;
    if (left) {
      time = this.configuration.TIME - this.changeValues;
    } else {
      time = this.configuration.TIME + this.changeValues;
    }
    time = Math.round(time * 100) / 100;
    //Max 1.0 = 100mm/ss | min 0.5 = 5mm/ss
    if (time <= 1.0 && time >= this.changeValues) {
      //Change amplitude:
      this.time = time;
      this.draw();

      //Update text:
      let text = this.byId('textTime');
      text.innerText = ' ' + Math.round(time * 100) + 'mm/s ';
      this.updateHeader();
    }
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

    // Reset amplitude to default (10mm/mV)
    this.amplitude = 0.1;

    // Reset time/speed to default (25mm/s)
    this.time = 0.25;

    // Reset curve width to default
    this.configuration.CURVE_WIDTH = 1.5;

    // Update UI text displays
    let textAmplitude = this.byId('textAmplitude');
    textAmplitude.innerText = ' ' + Math.round(0.1 * 100) + 'mm/mV ';

    let textTime = this.byId('textTime');
    textTime.innerText = ' ' + Math.round(0.25 * 100) + 'mm/s ';
    this.updateHeader();

    // Redraw the canvas
    this.draw();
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
    let lw = this.ctx.lineWidth;
    let ss = this.ctx.strokeStyle;

    // Clear:
    this.ctx.clearRect(0, 0, w, h);

    this.ctx.strokeStyle = this.configuration.GRID_COLOR;

    //Horizontal:
    for (var y = h; y >= 0; y -= cs) {
      this.ctx.beginPath();
      this.ctx.lineWidth = (h - y) % bs ? this.configuration.CELL_WIDTH : this.configuration.BLOCK_WIDTH;
      this.drawLine(0, y, w, y);
      this.ctx.closePath();
      this.ctx.stroke();
    }

    //Vertical:
    for (var x = 0; x <= w; x += cs) {
      this.ctx.beginPath();
      this.ctx.lineWidth = x % bs ? this.configuration.CELL_WIDTH : this.configuration.BLOCK_WIDTH;
      this.drawLine(x, 0, x, h);
      this.ctx.closePath();
      this.ctx.stroke();
    }

    this.ctx.lineWidth = lw;
    this.ctx.strokeStyle = ss;
    //Draw indicators:
    this.drawECGIndicators();
  }

  //Draw I, II, III, aVR, aVL, aVF, V1, V2, V3, V4, V5, V6
  private drawECGIndicators() {
    let gridWidth = this.canvas.width / this.configuration.COLUMNS;
    let gridHeight = this.canvas.height / this.configuration.ROWS;
    let marginWidth = 10;
    this.ctx.font = 'small-caps 800 25px Times New Roman';
    //Inicialize array:
    this.positionsDraw = new Array();
    //COLUMNS:
    for (let e = 0; e < this.configuration.COLUMNS; e++) {
      let middleHeight = gridHeight / 2;
      //ROWS:
      for (let i = 0; i < this.configuration.ROWS; i++) {
        this.ctx.fillText(this.configuration.columnsText[e][i], marginWidth, middleHeight - this.margin);
        //Save positions for drawECG:
        let position = {
          name: this.configuration.columnsText[e][i],
          width: marginWidth,
          height: middleHeight
        };
        this.positionsDraw.push(position);
        middleHeight += gridHeight;
      }
      marginWidth += gridWidth;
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
    //Scale, the same for all leads and any sampling frequency. Each square of the grid is 1 mm = cellSize px:
    let pxPerMv = this.configuration.AMPLITUDE * 100 * this.cellSize; //AMPLITUDE 0.10 = 10mm/mV
    let pxPerSample = (this.configuration.TIME * 100 * this.cellSize) / this.dataMg.samplingFrequency; //TIME 0.25 = 25mm/s
    let notDrawn = [];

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
      //Reference to draw:
      let startY = objPosition.height;
      let startX = objPosition.width + this.margin; //Margin left and right to draw:

      //Colum calculator margins left and right:
      let space = this.canvas.width / 2 - (startX + this.margin);
      if (startX != 10 + this.margin) {
        space = this.canvas.width / 2 - (this.margin + 10);
      }

      //Position of each sample that fits in the column:
      let points = [];
      for (let i = 0; i < lead.signal.length && i * pxPerSample < space; i++) {
        points.push(startX + i * pxPerSample, startY - lead.signal[i] * pxPerMv);
      }

      //Line options:
      this.ctx.lineWidth = this.configuration.CURVE_WIDTH;
      this.ctx.lineCap = 'round';
      this.ctx.lineJoin = 'round';

      //Use spline true o false:
      if (SPLINE.enable) {
        this.DrawSpline(points);
      } else {
        this.DrawLines(points);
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

  //Join the samples with straight lines, in a single path.
  private DrawLines(points) {
    this.ctx.beginPath();
    this.ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) {
      this.ctx.lineTo(points[i], points[i + 1]);
    }
    this.ctx.stroke();
  }

  //Draws smooth, continuous curve used in mathematics and computer graphics to interpolate or smooth data.
  //Cardinal spline, it goes exactly through every sample. SPLINE.numOfSegments is the maximum number of lines between two samples:
  //only the ones that can be seen are calculated, one for each half pixel.
  private DrawSpline(points) {
    //If there are less than 4 points (8 coordinates), draw the original points.
    if (points.length < 8) {
      this.DrawLines(points);
      return;
    }
    let last = points.length - 2;
    let maxSegments = Math.max(1, Math.floor(SPLINE.numOfSegments));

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
      let t1x = (x2 - points[prev]) * SPLINE.tension;
      let t2x = (points[next] - x1) * SPLINE.tension;
      let t1y = (y2 - points[prev + 1]) * SPLINE.tension;
      let t2y = (points[next + 1] - y1) * SPLINE.tension;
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
