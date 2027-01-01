import { Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { PixelDigits } from '@/components/review-art';
import type { ShareCopy } from '@/lib/share-review';

export const SHARE_SIZES = {
  story: { width: 1080, height: 1920 }, post: { width: 1600, height: 900 },
};
export type ShareFormat = keyof typeof SHARE_SIZES;

function Bloom({ size, dark }: { size: number; dark: boolean }) {
  const colors = dark ? ['#ff6576', '#ff855d', '#ffb267', '#ffdb80'] :
    ['#cd2447', '#ec543c', '#fa8337', '#f6b239'];
  return (
    <Svg width={size} height={size} viewBox="-110 -110 220 220">
      {Array.from({ length: 108 }, (_, i) => {
        const a = i * Math.PI / 54;
        const h = 26 + 12 * Math.cos(4 * a) + 6 * Math.sin(7 * a);
        const r = 62 + 3 * Math.sin(4 * a);
        const x = r * Math.sin(a), y = -r * Math.cos(a);
        return <Rect key={i} x={x - 1.6} y={y - h} width={3.2} height={h} rx={1.6}
          rotation={i * 360 / 108 + 12} originX={x} originY={y}
          fill={colors[Math.round(1.5 + 1.5 * Math.sin(a + .45))]} />;
      })}
    </Svg>
  );
}

// Both layouts use the same two-column data block on a fixed design grid.
export function ShareCard({ copy: c, format, scheme, scale }: {
  copy: ShareCopy; format: ShareFormat; scheme: 'light' | 'dark'; scale: number;
}) {
  const story = format === 'story';
  const dark = scheme === 'dark';
  const bg = dark ? '#131215' : '#fff8ed';
  const ink = dark ? '#fffaf2' : '#24191b';
  const sub = dark ? '#bfb7b3' : '#736660';
  const rule = dark ? '#393336' : '#e7dbcf';
  const accent = dark ? '#ff796c' : '#c43044';
  const gold = dark ? '#ffce82' : '#b85813';
  const s = SHARE_SIZES[format].width * scale / (story ? 360 : 600);
  const box = (x: number, y: number, width: number, height: number) => ({
    position: 'absolute' as const, left: x * s, top: y * s, width: width * s, height: height * s,
  });
  function text(value: string | number, x: number, y: number, w: number, size: number,
    color = ink, align: 'left' | 'center' | 'right' = 'left', bold = true) {
    return <Text numberOfLines={1} allowFontScaling={false} style={{
      ...box(x, y, w, size * 1.45), fontSize: size * s, lineHeight: size * 1.36 * s,
      includeFontPadding: false, fontWeight: bold ? '700' : '400', color, textAlign: align,
      letterSpacing: (size > 15 ? -.6 : 0) * s,
    }}>{value}</Text>;
  }
  const line = (x: number, y: number, w: number) =>
    <View style={{ ...box(x, y, w, .7), backgroundColor: rule }} />;
  const left = story ? 24 : 254;
  const top = story ? 264 : 21;
  const cx = story ? 180 : 123;
  const cy = story ? 160 : 161;
  const diameter = story ? 194 : 226;
  const cell = Math.min(7, 84 / (c.number.length * 6 - 1));
  const metrics = [
    ['Entries', c.entries], ['Days logged', c.days],
    [c.milestone ? c.milestone + '-day streaks' : 'Day streaks', c.repeats],
    ['Longest streak', c.streak], ['Avg. abstinence', c.average], ['Median abstinence', c.median],
  ] as const;
  function column(second: boolean) {
    const x = left + (second ? 166 : 0);
    const y = top + 110;
    const values = second ? c.hours : c.weekdays;
    const labels = second ? values.map((_, i) => (i % 12 || 12) + (i < 12 ? 'am' : 'pm'))
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const max = Math.max(...values);
    const pitch = 146 / values.length;
    const rows = second ? c.people : c.places;
    const color = second ? gold : accent;
    const rankY = y + (story ? 94 : 80);
    const combined = rows.rows.slice(0, 2).reduce((sum, row) => sum + row.count, 0);
    const detail = second ? rows.tagged + ' entries tagged' :
      (rows.total > 1 ? 'Top two' : 'Top place') + ' · ' + combined + ' of ' + c.entries;
    return <>
      {line(x, y, 146)}
      {text(second ? 'Peak hour' : 'Peak day', x, y + 7, 70, 11)}
      {text(labels[values.indexOf(max)] + ' · ' + max, x + 70, y + 7, 76, 11, color, 'right')}
      {values.map((v, i) => {
        const h = Math.max(1, v / Math.max(1, max) * (story ? 40 : 31));
        const baseline = y + (story ? 68 : 58);
        return <View key={i}>
          <View style={{ ...box(x + pitch * (i + .1), baseline - h, pitch * .8, h),
            borderRadius: 2 * s, backgroundColor: v ? color : rule, opacity: v === max ? 1 : .52 }} />
          {(!second || i % 6 === 0) && text(second ? labels[i] : labels[i][0],
            x + pitch * i, baseline + 3, second ? 34 : pitch, 9, sub, second ? 'left' : 'center')}
        </View>;
      })}
      {line(x, rankY, 146)}
      {text(second ? 'Top people' : 'Top places', x, rankY + 7, 110, 12)}
      {text(rows.total, x + 110, rankY + 7, 36, 12, color, 'right')}
      {rows.rows.map((row, i) => {
        const ry = rankY + 26 + i * 16;
        return <View key={i}>
          {text('0' + (i + 1), x, ry, 18, 10, color)}
          {text(row.label, x + 20, ry - 1, 94, 11, ink, 'left', false)}
          {text(row.count, x + 114, ry, 32, 10, ink, 'right')}
        </View>;
      })}
      {!!rows.total && text(detail, x, rankY + 92, 146, 9, sub, 'left', false)}
      {!rows.total && text('None logged', x, rankY + 30, 146, 11, sub)}
    </>;
  }
  const header = story ? 43 : 22;
  return (
    <View style={{ width: SHARE_SIZES[format].width * scale, height: SHARE_SIZES[format].height * scale,
      backgroundColor: bg }}>
      {text('GOONED   /   ' + c.year, 24, header, 145, 12)}
      {text(c.period.toUpperCase(), cx * 2 - 124, header, 100, 12, sub, 'right')}
      <View style={box(cx - diameter / 2, cy - diameter / 2, diameter, diameter)}>
        <Bloom size={diameter * s} dark={dark} />
      </View>
      <View style={{ ...box(cx - 54, cy - 37, 108, 50), alignItems: 'center', justifyContent: 'center' }}>
        <PixelDigits digits={c.number} cell={cell * s} color={ink} />
      </View>
      {text(c.unit.toUpperCase(), cx - 45, cy + 17, 90, 10, ink, 'center')}
      {text('BEST STREAK', cx - 46, cy + 30, 92, 8, sub, 'center')}
      {metrics.map(([label, value], i) => {
        const x = left + i % 3 * 106, y = top + Math.floor(i / 3) * 53;
        return <View key={label}>
          {line(x, y, 100)}
          {text(label, x, y + 6, 101, 10, sub)}
          {text(value, x, y + 19, 103, String(value).length > 9 ? 14 : 18)}
        </View>;
      })}
      {column(false)}
      {column(true)}
      {text('Those days still count.', 0, story ? 583 : 281, cx * 2, 14, ink, 'center')}
    </View>
  );
}
