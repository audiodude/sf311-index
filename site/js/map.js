// MapLibre choropleth with two-way linked hover/select. No consumer basemap:
// a blank background + the region polygons only, so it reads as an official
// document and is fully restyleable from CSS tokens.

import { rampColors, cssVar, quantileBreaks } from './data.js';

const SRC = 'regions';
const FILL = 'regions-fill';
const LINE = 'regions-line';

export class RegionMap {
  constructor(container, { onHover, onSelect }) {
    this.onHover = onHover || (() => {});
    this.onSelect = onSelect || (() => {});
    this.hoverKey = null;
    this.selectedKey = null;
    this.breaks = [];

    this.map = new maplibregl.Map({
      container,
      style: {
        version: 8,
        sources: {},
        layers: [{ id: 'bg', type: 'background', paint: { 'background-color': cssVar('--map-bg', '#e8e3d6') } }],
      },
      bounds: [[-122.53, 37.70], [-122.35, 37.84]],
      fitBoundsOptions: { padding: 24 },
      attributionControl: { compact: true, customAttribution: 'Data: DataSF 311 · US Census' },
      dragRotate: false,
      pitchWithRotate: false,
      maxZoom: 16,
      minZoom: 9.5,
    });
    this.map.touchZoomRotate.disableRotation();
    this.map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    this.ready = new Promise((res) => this.map.on('load', res));
  }

  async setGeography(geo) {
    await this.ready;
    const m = this.map;
    const values = geo.list.map((r) => r.perCapita);
    this.breaks = quantileBreaks(values, 6);

    if (m.getSource(SRC)) {
      m.getSource(SRC).setData(geo.geojson);
    } else {
      m.addSource(SRC, { type: 'geojson', data: geo.geojson, promoteId: 'key' });
      m.addLayer({ id: FILL, type: 'fill', source: SRC, paint: { 'fill-color': '#ccc', 'fill-opacity': 0.78 } });
      m.addLayer({ id: LINE, type: 'line', source: SRC, paint: {} });
      this._wireEvents();
    }
    this._clearAllStates();
    this.selectedKey = null;
    this.hoverKey = null;
    this._applyPaint();
    this._fitTo();
    return this.breaks;
  }

  _applyPaint() {
    const m = this.map;
    const colors = rampColors();
    const nullColor = cssVar('--ramp-null', '#ddd7c7');
    const step = ['step', ['coalesce', ['to-number', ['get', 'perCapita']], 0], colors[0]];
    this.breaks.forEach((b, i) => step.push(b, colors[i + 1]));
    // disqualified (non-residential) regions render neutral, not on the ramp
    const fill = ['case', ['==', ['get', 'ranked'], false], nullColor, step];
    m.setPaintProperty(FILL, 'fill-color', fill);
    this._applyFillOpacity();

    m.setPaintProperty(LINE, 'line-color', [
      'case',
      ['boolean', ['feature-state', 'selected'], false], cssVar('--region-line-sel', '#8a1c1c'),
      ['boolean', ['feature-state', 'hover'], false], cssVar('--region-line-hover', '#1c1a17'),
      cssVar('--region-line', '#6d685c'),
    ]);
    m.setPaintProperty(LINE, 'line-width', [
      'case',
      ['boolean', ['feature-state', 'selected'], false], 3,
      ['boolean', ['feature-state', 'hover'], false], 2,
      0.8,
    ]);
  }

  _applyFillOpacity() {
    const hasSel = this.selectedKey != null;
    this.map.setPaintProperty(FILL, 'fill-opacity', [
      'case',
      ['boolean', ['feature-state', 'selected'], false], 0.96,
      ['boolean', ['feature-state', 'hover'], false], 0.9,
      hasSel ? 0.22 : 0.8,
    ]);
  }

  _wireEvents() {
    const m = this.map;
    m.on('mousemove', FILL, (e) => {
      if (!e.features.length) return;
      const key = e.features[0].properties.key;
      m.getCanvas().style.cursor = 'pointer';
      if (key !== this.hoverKey) this._setHoverState(key);
      this.onHover(key, e.point);
    });
    m.on('mouseleave', FILL, () => {
      m.getCanvas().style.cursor = '';
      this._setHoverState(null);
      this.onHover(null);
    });
    m.on('click', FILL, (e) => {
      if (e.features.length) this.onSelect(e.features[0].properties.key);
    });
    m.on('click', (e) => {
      // click on empty background clears selection
      const hits = m.queryRenderedFeatures(e.point, { layers: [FILL] });
      if (!hits.length) this.onSelect(null);
    });
  }

  _setHoverState(key) {
    const m = this.map;
    if (this.hoverKey && this.hoverKey !== key) m.setFeatureState({ source: SRC, id: this.hoverKey }, { hover: false });
    this.hoverKey = key;
    if (key) m.setFeatureState({ source: SRC, id: key }, { hover: true });
  }

  // external: highlight from leaderboard hover
  highlight(key) { this._setHoverState(key); }

  // external: selection
  setSelected(key) {
    const m = this.map;
    if (this.selectedKey) m.setFeatureState({ source: SRC, id: this.selectedKey }, { selected: false });
    this.selectedKey = key;
    if (key) m.setFeatureState({ source: SRC, id: key }, { selected: true });
    this._applyFillOpacity();
  }

  _clearAllStates() {
    try { this.map.removeFeatureState({ source: SRC }); } catch (_) {}
  }

  // Fixed SF mainland viewport — never auto-fit to feature extent, because
  // District 4 legally includes the Farallon Islands ~25mi offshore.
  _fitTo() {
    this.map.fitBounds([[-122.515, 37.705], [-122.355, 37.835]], { padding: 20, duration: 400 });
  }

  // re-read CSS tokens (e.g. after a design change) and repaint
  restyle() { this._applyPaint(); }
}
