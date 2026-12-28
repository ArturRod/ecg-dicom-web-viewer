import DrawECGCanvas from '../DrawECGCanvas';

/**
 * Time bar, moves all the leads of a view to another second of the file.
 */
class TimeBar {
  private view: DrawECGCanvas;
  public start = 0; //First second drawn.

  /**
   * Constructor.
   * @param view view that is moved.
   */
  constructor(view: DrawECGCanvas) {
    this.view = view;
    let timeRange = <HTMLInputElement>view.byId('timeRange');
    timeRange.addEventListener('input', () => this.changeStart(Number(timeRange.value)));
  }

  /**
   * Seconds of the file.
   * @return the seconds
   */
  private get seconds() {
    return Math.max(0, ...this.view.dataMg.leads.map(lead => lead.signal.length)) / this.view.dataMg.samplingFrequency;
  }

  /**
   * Seconds that fit in each column.
   * @return the seconds
   */
  private get visibleSeconds() {
    return this.view.columnGeometry(0).space / this.view.pxPerSecond;
  }

  /**
   * Last position of the time bar, the end of the file is at the end of the column.
   * @return the second
   */
  private get maxStart() {
    return Math.max(0, Math.ceil((this.seconds - this.visibleSeconds) * 10) / 10);
  }

  /**
   * Move all the leads to another second of the file.
   * @param start first second drawn.
   */
  public changeStart(start: number) {
    this.start = Math.min(Math.max(0, start), this.maxStart);
    this.view.measureTool.clear(); //The box was drawn over another part.
    this.view.draw();
  }

  /**
   * Do not go past the end when the seconds that fit in the column change.
   */
  public limit() {
    this.start = Math.min(this.start, this.maxStart);
  }

  /**
   * Return to the first second.
   */
  public reset() {
    this.start = 0;
  }

  /**
   * Position and text of the time bar.
   */
  public update() {
    let timeRange = <HTMLInputElement>this.view.byId('timeRange');
    timeRange.max = String(this.maxStart); //Before the value, which cannot be higher.
    timeRange.value = String(this.start);
    timeRange.disabled = this.maxStart === 0;
    let end = Math.min(this.start + this.visibleSeconds, this.seconds);
    this.view.byId('timeText').innerText = `${this.start.toFixed(1)} - ${end.toFixed(1)} s / ${this.seconds.toFixed(1)} s`;
  }
}
export default TimeBar;
