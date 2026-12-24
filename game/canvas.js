// Small pictures painted in code (up to 256 x 256) are kept in ordinary memory. The browser would put them on the graphics card,
// and fetching each one back to make a texture of it took seconds of the loading time. Imported before everything else.
const getContext = HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext = function (type, options) {
  if (type === '2d' && !options && this.width * this.height <= 256 * 256) return getContext.call(this, type, { willReadFrequently: true });
  return getContext.call(this, type, options);
};
