/// <reference types="jest" />
// TypeScript 6 defaults `types` to [], so the Jest globals need an explicit reference.
import { parseFoldPosture } from '../modules/fold-posture';
import { computeShellLayout, SIDE_PANEL_WIDTH, type ShellLayout } from '../src/layout/shellLayout';
import {
  computeLayoutMode,
  widthClassFor,
  type LayoutModeInput,
  type Rect,
} from '../src/layout/useLayoutMode';

describe('widthClassFor', () => {
  it('uses 600 and 840 dp breakpoints', () => {
    expect(widthClassFor(599)).toBe('compact');
    expect(widthClassFor(600)).toBe('medium');
    expect(widthClassFor(839)).toBe('medium');
    expect(widthClassFor(840)).toBe('expanded');
  });
});

describe('computeLayoutMode', () => {
  it('phone portrait is compact with no hinge', () => {
    expect(computeLayoutMode({ width: 393, height: 852, posture: 'unknown' })).toEqual({
      width: 'compact',
      tabletop: false,
    });
  });

  it('phone landscape is medium', () => {
    expect(computeLayoutMode({ width: 780, height: 360, posture: 'unknown' })).toEqual({
      width: 'medium',
      tabletop: false,
    });
  });

  it('unfolded Duo-like window (fully open, no active division) is medium, single pane', () => {
    expect(computeLayoutMode({ width: 700, height: 900, posture: 'flat' })).toEqual({
      width: 'medium',
      tabletop: false,
    });
  });

  it('Duo-like window half open like a book reports the vertical hinge but not tabletop', () => {
    const mode = computeLayoutMode({
      width: 700,
      height: 900,
      posture: 'half_open',
      hinge: { x: 340, y: 0, width: 20, height: 900, orientation: 'vertical' },
    });
    expect(mode).toEqual({
      width: 'medium',
      tabletop: false,
      hingeRect: { x: 340, y: 0, width: 20, height: 900 },
    });
  });

  it('Android book-style unfolded window with a vertical hinge is expanded with a hinge rect', () => {
    const mode = computeLayoutMode({
      width: 884,
      height: 1104,
      posture: 'half_open',
      hinge: { x: 440, y: 0, width: 4, height: 1104, orientation: 'vertical' },
    });
    expect(mode).toEqual({
      width: 'expanded',
      tabletop: false,
      hingeRect: { x: 440, y: 0, width: 4, height: 1104 },
    });
  });

  it('half open with a horizontal hinge is tabletop', () => {
    const mode = computeLayoutMode({
      width: 1104,
      height: 884,
      posture: 'half_open',
      hinge: { x: 0, y: 440, width: 1104, height: 4, orientation: 'horizontal' },
    });
    expect(mode).toEqual({
      width: 'expanded',
      tabletop: true,
      hingeRect: { x: 0, y: 440, width: 1104, height: 4 },
    });
  });

  it('a flat separating horizontal hinge is not tabletop', () => {
    const mode = computeLayoutMode({
      width: 1104,
      height: 884,
      posture: 'flat',
      hinge: { x: 0, y: 440, width: 1104, height: 4, orientation: 'horizontal' },
    });
    expect(mode.tabletop).toBe(false);
    expect(mode.hingeRect).toEqual({ x: 0, y: 440, width: 1104, height: 4 });
  });

  it('ignores the hinge when closed or when it lies outside the window', () => {
    const hinge = { x: 440, y: 0, width: 4, height: 1104, orientation: 'vertical' } as const;
    expect(
      computeLayoutMode({ width: 884, height: 1104, posture: 'closed', hinge }).hingeRect,
    ).toBeUndefined();
    expect(
      computeLayoutMode({ width: 400, height: 1104, posture: 'half_open', hinge }).hingeRect,
    ).toBeUndefined();
  });

  it('clips a hinge that runs past the window edge', () => {
    const mode = computeLayoutMode({
      width: 884,
      height: 1000,
      posture: 'half_open',
      hinge: { x: 440, y: -20, width: 4, height: 1104, orientation: 'vertical' },
    });
    expect(mode.hingeRect).toEqual({ x: 440, y: 0, width: 4, height: 1000 });
  });
});

describe('parseFoldPosture', () => {
  it('accepts a valid native payload', () => {
    expect(
      parseFoldPosture({
        posture: 'half_open',
        hinge: { x: 1, y: 2, width: 3, height: 4, orientation: 'horizontal' },
      }),
    ).toEqual({
      posture: 'half_open',
      hinge: { x: 1, y: 2, width: 3, height: 4, orientation: 'horizontal' },
    });
  });

  it('turns malformed payloads into unknown with no hinge', () => {
    expect(parseFoldPosture(null)).toEqual({ posture: 'unknown' });
    expect(parseFoldPosture({ posture: 'sideways', hinge: { x: 'a' } })).toEqual({
      posture: 'unknown',
    });
    expect(
      parseFoldPosture({ posture: 'flat', hinge: { x: 1, y: 2, width: -3, height: 4 } }),
    ).toEqual({ posture: 'flat' });
  });
});

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

function panelRect(layout: ShellLayout, windowHeight: number): Rect | undefined {
  const panel = layout.panel;
  if (!panel) return undefined;
  if (panel.type === 'frame') return panel.rect;
  // A bottom overlay can grow up to maxHeight; check its largest possible extent.
  const y = windowHeight - panel.bottom - panel.maxHeight;
  return { x: panel.left, y, width: panel.width, height: panel.maxHeight };
}

describe('computeShellLayout', () => {
  const scenarios: { name: string; input: LayoutModeInput }[] = [
    { name: 'phone portrait', input: { width: 393, height: 852, posture: 'unknown' } },
    { name: 'phone landscape', input: { width: 780, height: 360, posture: 'unknown' } },
    { name: 'Duo-like unfolded', input: { width: 700, height: 900, posture: 'flat' } },
    {
      name: 'Duo-like book fold',
      input: {
        width: 700,
        height: 900,
        posture: 'half_open',
        hinge: { x: 340, y: 0, width: 20, height: 900, orientation: 'vertical' },
      },
    },
    {
      name: 'Android book-style with vertical hinge',
      input: {
        width: 884,
        height: 1104,
        posture: 'half_open',
        hinge: { x: 440, y: 0, width: 4, height: 1104, orientation: 'vertical' },
      },
    },
    {
      name: 'off-centre vertical hinge',
      input: {
        width: 1000,
        height: 800,
        posture: 'flat',
        hinge: { x: 600, y: 0, width: 10, height: 800, orientation: 'vertical' },
      },
    },
    {
      name: 'tabletop',
      input: {
        width: 1104,
        height: 884,
        posture: 'half_open',
        hinge: { x: 0, y: 440, width: 1104, height: 4, orientation: 'horizontal' },
      },
    },
    {
      name: 'hinge at the window edge',
      input: {
        width: 884,
        height: 1104,
        posture: 'half_open',
        hinge: { x: 0, y: 0, width: 8, height: 1104, orientation: 'vertical' },
      },
    },
  ];

  it.each(scenarios)('never places map or panel inside the hinge: $name', ({ input }) => {
    const mode = computeLayoutMode(input);
    for (const panelVisible of [true, false]) {
      const layout = computeShellLayout(mode, input, panelVisible);
      expect(layout.map.width).toBeGreaterThan(0);
      expect(layout.map.height).toBeGreaterThan(0);
      if (!mode.hingeRect) continue;
      expect(overlaps(layout.map, mode.hingeRect)).toBe(false);
      const panel = panelRect(layout, input.height);
      if (panel) expect(overlaps(panel, mode.hingeRect)).toBe(false);
    }
  });

  it('compact: map fills the window and the panel is a bottom overlay', () => {
    const input = { width: 393, height: 852, posture: 'unknown' } as const;
    const layout = computeShellLayout(computeLayoutMode(input), input, true);
    expect(layout).toEqual({
      arrangement: 'overlay',
      map: { x: 0, y: 0, width: 393, height: 852 },
      panel: { type: 'bottom', left: 0, width: 393, bottom: 0, maxHeight: 852 },
    });
  });

  it('expanded without a hinge: map plus a 360 dp side panel', () => {
    const input = { width: 1000, height: 800, posture: 'unknown' } as const;
    const layout = computeShellLayout(computeLayoutMode(input), input, true);
    expect(layout).toEqual({
      arrangement: 'side',
      map: { x: SIDE_PANEL_WIDTH, y: 0, width: 1000 - SIDE_PANEL_WIDTH, height: 800 },
      panel: { type: 'frame', rect: { x: 0, y: 0, width: SIDE_PANEL_WIDTH, height: 800 } },
    });
  });

  it('vertical hinge: map in the larger pane, panel on the other side of the hinge', () => {
    const input: LayoutModeInput = {
      width: 1000,
      height: 800,
      posture: 'flat',
      hinge: { x: 600, y: 0, width: 10, height: 800, orientation: 'vertical' },
    };
    const layout = computeShellLayout(computeLayoutMode(input), input, true);
    expect(layout).toEqual({
      arrangement: 'split',
      map: { x: 0, y: 0, width: 600, height: 800 },
      panel: { type: 'frame', rect: { x: 610, y: 0, width: 390, height: 800 } },
    });
  });

  it('tabletop: map above the hinge, panel below', () => {
    const input: LayoutModeInput = {
      width: 1104,
      height: 884,
      posture: 'half_open',
      hinge: { x: 0, y: 440, width: 1104, height: 4, orientation: 'horizontal' },
    };
    const layout = computeShellLayout(computeLayoutMode(input), input, true);
    expect(layout).toEqual({
      arrangement: 'stacked',
      map: { x: 0, y: 0, width: 1104, height: 440 },
      panel: { type: 'frame', rect: { x: 0, y: 444, width: 1104, height: 440 } },
    });
  });

  it('hides the panel when panelVisible is false', () => {
    const input = { width: 1000, height: 800, posture: 'unknown' } as const;
    const layout = computeShellLayout(computeLayoutMode(input), input, false);
    expect(layout.panel).toBeUndefined();
    expect(layout.map).toEqual({ x: 0, y: 0, width: 1000, height: 800 });
  });
});
