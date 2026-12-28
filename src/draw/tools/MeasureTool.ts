import DrawECGCanvas from '../DrawECGCanvas';

/**
 * Tool to measure seconds, mV and BPM with a box drawn over a view.
 */
class MeasureTool {
  private view: DrawECGCanvas;
  public measuring = false; //Measure mode, the mouse draws a box instead of moving the view.
  public measure = null; //Box { x1, y1, x2, y2, left, right, calibrated } in canvas pixels.

  /**
   * Constructor.
   * @param view view that is measured.
   */
  constructor(view: DrawECGCanvas) {
    this.view = view;
    view.byId('measureButton').addEventListener('click', () => this.changeMeasuring(!this.measuring));
  }

  /**
   * Enable or disable the measure mode, when it is disabled the box is removed.
   * @param measuring enable or disable
   */
  public changeMeasuring(measuring: boolean) {
    this.view.endDrag();
    this.measuring = measuring;
    this.measure = null;
    this.view.byId('measureButton').className = measuring ? 'active' : '';
    this.view.canvas.style.cursor = measuring ? 'crosshair' : '';
    this.view.draw();
  }

  /**
   * Mouse position in canvas pixels, without the size of the canvas in the page, the zoom and the pan.
   * @param e event.
   * @return position x & y
   */
  private mousePosition(e) {
    return {
      x: (e.offsetX * this.view.canvas.width) / this.view.canvas.clientWidth / this.view.scale - this.view.pan.offset.x,
      y: (e.offsetY * this.view.canvas.height) / this.view.canvas.clientHeight / this.view.scale - this.view.pan.offset.y
    };
  }

  /**
   * Start the box. It cannot leave its column, since the time of two columns is not continuous.
   * @param e event.
   */
  public start(e) {
    if (e.button) {
      return; //Only the left button.
    }
    let { x, y } = this.mousePosition(e);
    let column = Math.floor(x / (this.view.canvas.width / this.view.configuration.COLUMNS));
    let row = Math.floor(y / (this.view.canvas.height / this.view.configuration.ROWS));
    let name = this.view.columnsText[column]?.[row];
    if (name == undefined) {
      return; //Outside the leads.
    }
    let { start, space } = this.view.columnGeometry(column);
    x = Math.min(Math.max(x, start), start + space);
    this.measure = { x1: x, y1: y, x2: x, y2: y, left: start, right: start + space, calibrated: !this.view.notCalibrated.includes(name) };
    this.view.canvas.addEventListener('mousemove', this.trackMeasure);
    this.view.draw();
  }

  /**
   * Finish the box, its values stay in the view.
   */
  public end() {
    this.view.canvas.removeEventListener('mousemove', this.trackMeasure);
  }

  /**
   * Remove the box.
   */
  public clear() {
    this.measure = null;
  }

  /**
   * Change the box with the mouse. Arrow function, so that end() can remove it.
   * @param e event.
   */
  private trackMeasure = e => {
    if (this.measure == null) {
      return;
    }
    let { x, y } = this.mousePosition(e);
    this.measure.x2 = Math.min(Math.max(x, this.measure.left), this.measure.right);
    this.measure.y2 = y;
    this.view.draw();
  };

  /**
   * Texts of the box: seconds, mV and beats per minute if the box goes from one beat to the next one.
   * @return the texts
   */
  private measureTexts() {
    let { x1, y1, x2, y2, calibrated } = this.measure;
    let seconds = Math.abs(x2 - x1) / this.view.pxPerSecond;
    let texts = [seconds.toFixed(2) + ' s', calibrated ? (Math.abs(y2 - y1) / this.view.pxPerMv).toFixed(2) + ' mV' : 'mV NOT CALIBRATED'];
    //More than 300 BPM is not a distance between beats:
    if (seconds >= 0.2) {
      texts.push(Math.round(60 / seconds) + ' BPM');
    }
    return texts;
  }

  /**
   * Draw the measure as a caliper: shaded area, two vertical lines joined by an arrow and one label with the values.
   * The lines and the label are always the same size on the screen.
   */
  public draw() {
    if (this.measure == null || (this.measure.x1 === this.measure.x2 && this.measure.y1 === this.measure.y2)) {
      return; //A click without moving the mouse removes the box.
    }
    let left = Math.min(this.measure.x1, this.measure.x2);
    let right = Math.max(this.measure.x1, this.measure.x2);
    let top = Math.min(this.measure.y1, this.measure.y2);
    let bottom = Math.max(this.measure.y1, this.measure.y2);
    let px = 1 / this.view.scale; //1 pixel of the screen with any zoom.
    let color = this.view.configuration.MEASURE_COLOR;
    this.view.ctx.save();
    this.view.ctx.strokeStyle = color;
    this.view.ctx.fillStyle = color;

    //Area:
    this.view.ctx.globalAlpha = 0.12;
    this.view.ctx.fillRect(left, top, right - left, bottom - top);
    this.view.ctx.globalAlpha = 1;

    //Height limits, dashed:
    this.view.ctx.lineWidth = px;
    this.view.ctx.setLineDash([5 * px, 4 * px]);
    this.view.ctx.beginPath();
    this.view.drawLine(left, top, right, top);
    this.view.drawLine(left, bottom, right, bottom);
    this.view.ctx.stroke();
    this.view.ctx.setLineDash([]);

    //Time limits and the arrow between them:
    let middle = (top + bottom) / 2;
    let arrow = Math.min(6 * px, (right - left) / 3);
    this.view.ctx.lineWidth = 2 * px;
    this.view.ctx.beginPath();
    this.view.drawLine(left, top - 6 * px, left, bottom + 6 * px);
    this.view.drawLine(right, top - 6 * px, right, bottom + 6 * px);
    this.view.ctx.stroke();
    this.view.ctx.lineWidth = px;
    this.view.ctx.beginPath();
    this.view.drawLine(left, middle, right, middle);
    for (let [x, side] of [
      [left, arrow],
      [right, -arrow]
    ]) {
      this.view.drawLine(x, middle, x + side, middle - arrow);
      this.view.drawLine(x, middle, x + side, middle + arrow);
    }
    this.view.ctx.stroke();

    //Label centered over the area, or under it if it does not fit, without leaving the canvas:
    this.view.ctx.font = `bold ${14 * px}px Arial`;
    let text = this.measureTexts().join('  |  ');
    let width = this.view.ctx.measureText(text).width + 16 * px;
    let height = 24 * px;
    let x = Math.min(Math.max((left + right - width) / 2, -this.view.pan.offset.x), this.view.canvas.width * px - this.view.pan.offset.x - width);
    let y = top - height - 10 * px;
    if (y < -this.view.pan.offset.y) {
      y = bottom + 10 * px;
    }
    this.view.ctx.fillRect(x, y, width, height);
    //Black or white text, the one that is easier to read over the color:
    let [r, g, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
    this.view.ctx.fillStyle = 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#000000' : '#FFFFFF';
    this.view.ctx.fillText(text, x + 8 * px, y + 17 * px);
    this.view.ctx.restore();
  }
}
export default MeasureTool;
