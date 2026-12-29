import { places, isClosed, type Sim, type Place, type Staff } from './model'
import { memo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Maximize2, Minus, Plus } from 'lucide-react'
import './map.css'

// Geometry is measured in floor tiles. Only projection and SVG artwork know about pixels.
type Point = [number, number]
type BoxColor = [string, string, string]
const W = 1490,
  H = 944
const project = (x: number, y: number, z = 0): Point => [32 * (x - y), 17.5 * (x + y) - 35 * z]
const screen = ([x, y]: Point): Point => [W / 2 + 32 * (x - y), 108 + 17.5 * (x + y)]
const at = (x: number, y: number, z = 0) => 'translate(' + project(x, y, z) + ')'
const face = (x: number, y: number, z: number, side = 1) => at(x, y, z) + ' skewY(' + side * 28.674 + ')'
const pos = ([x, y]: Point) => 'translate(' + x + ' ' + y + ')'
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const palette = {
  wall: ['#FCFFFF', '#DCEBF3', '#C5D9E7'],
  porcelain: ['#FFFFFF', '#E3EDF4', '#B6CCD9'],
  base: ['#E8F2F5', '#A7BDCA', '#7595AE'],
  slate: ['#8CA9BA', '#516E89', '#3D5673'],
  blue: ['#BDE3FF', '#83BEF5', '#64A0E3'],
  mint: ['#A9E7DF', '#73C9BE', '#57B5AE'],
  teal: ['#8EE2DD', '#2DAFA7', '#188B8F'],
  wood: ['#FFDFAC', '#E4BB83', '#D1A16E'],
  blush: ['#FFE6D9', '#EAA684', '#D6806F'],
  red: ['#FF977E', '#E86452', '#BD4546'],
  glass: ['#E2F6FF', '#B6E6F7', '#8BC9DE'],
  gold: ['#FCC561', '#E89E36', '#B57242'],
} satisfies Record<string, BoxColor>

function tile(x: number, y: number, w: number, d: number, z = 0) {
  return [project(x, y, z), project(x + w, y, z), project(x + w, y + d, z), project(x, y + d, z)].join(' ')
}
function box(x: number, y: number, w: number, d: number, z: number, h: number, tone: keyof typeof palette) {
  const [top, r, l] = palette[tone]
  const v = (alt: number) => [project(x + w, y, alt), project(x + w, y + d, alt), project(x, y + d, alt)]
  const a = v(z),
    b = v(z + h)
  return (
    <g>
      <polygon fill={r} points={[a[0], a[1], b[1], b[0]].join(' ')} />
      <polygon fill={l} points={[a[1], a[2], b[2], b[1]].join(' ')} />
      <polygon fill={top} points={tile(x, y, w, d, z + h)} />
    </g>
  )
}
function Shaded({ width = 4.45, depth = 4.45 }: { width?: number; depth?: number }) {
  return (
    <g>
      <polygon points={tile(0.03, 0.03, width, depth)} fill="#294D7520" />
      <polygon points={tile(0.1, 0.08, width - 0.08, depth - 0.07)} fill="#2E63811F" />
    </g>
  )
}
function Wall({
  x,
  y,
  w,
  d,
  h = 2.38,
  red = false,
}: {
  x: number
  y: number
  w: number
  d: number
  h?: number
  red?: boolean
}) {
  return (
    <g>
      {box(x, y, w, d, 0, h, 'wall')}
      {box(x - 0.01, y - 0.01, w + 0.02, d + 0.02, 0.01, 0.14, 'base')}
      {box(x - 0.01, y - 0.01, w + 0.02, d + 0.02, 0.78, 0.11, red ? 'red' : 'teal')}
      {box(x - 0.025, y - 0.025, w + 0.05, d + 0.05, h, 0.075, 'porcelain')}
    </g>
  )
}
function WindowPane({ x, y, dir = 1, width = 105 }: { x: number; y: number; dir?: number; width?: number }) {
  return (
    <g transform={face(x, y, 2.13, dir)}>
      <rect width={width} height="36" rx="2" fill="#81A9BC" />
      <rect x="3" y="3" width={width - 6} height="30" rx="2" fill="#97D0ED" />
      <rect x="3" y="21" width={width - 6} height="11" fill="#B6E1F5" />
      <path d="M6 20L21 5M10 27L30 7" stroke="#D4EEFA" strokeWidth="3" strokeLinecap="round" />
      {[0.25, 0.5, 0.75].map((n) => (
        <rect key={n} x={n * width - 1.5} y="2" width="3" height="32" fill="#FAFFFF" />
      ))}
      <path d={'M0 35h' + width} stroke="white" strokeWidth="5" strokeLinecap="round" />
    </g>
  )
}
function Screen({
  x,
  y,
  z = 1.03,
  dir = 1,
  ecg = false,
}: {
  x: number
  y: number
  z?: number
  dir?: number
  ecg?: boolean
}) {
  return (
    <g>
      {box(x - 0.16, y - 0.16, 0.32, 0.32, z, 0.06, 'slate')}
      <path d="M0 0v-12" transform={at(x, y, z)} stroke="#456582" strokeWidth="4" />
      <g transform={face(x, y, z + 0.2, dir)}>
        <rect x="-19" y="-27" width="38" height="27" rx="3" fill="#344E67" />
        {ecg ? (
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M-15-17h5l3-6 4 11 4-8 3 3h4" stroke="#4AE9A7" strokeWidth="2" />
            <path d="M-15-7q4-6 8 0t8 0t8 0" stroke="#69CCF9" strokeWidth="1.5" />
            <rect x="10" y="-22" width="5" height="4" rx="1" fill="#A3EB87" />
          </g>
        ) : (
          <>
            <rect x="-16" y="-24" width="32" height="20" rx="1" fill="#DDF7FC" />
            <path d="M-14-21h29M-12-17v10" stroke="#6CB1CF" strokeWidth="4" />
            <path d="M-5-16h17M-5-13h11M-5-10h14" stroke="#6094B1" strokeWidth="2" />
          </>
        )}
      </g>
    </g>
  )
}
function Cart({ x, y }: { x: number; y: number }) {
  return (
    <g transform={at(x, y)}>
      <Shaded width={0.94} depth={0.66} />
      {box(0, 0, 0.87, 0.6, 0.06, 0.76, 'wall')}
      {box(-0.04, -0.04, 0.95, 0.68, 0.81, 0.095, 'porcelain')}
      <g transform={face(0.03, 0.61, 0.78)}>
        {range(3).map((i) => (
          <g key={i}>
            <rect x="1" y={i * 8} width="23" height="7" rx="1" fill="#9DBECE" />
            <rect x="8" y={2 + i * 8} width="9" height="2" rx=".7" fill="#F8FBFD" />
          </g>
        ))}
      </g>
    </g>
  )
}
function Plant({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={at(x, y) + ' scale(' + s + ')'}>
      <ellipse rx="16" ry="7" fill="#426B7B30" />
      <path d="M-11-21L-8-3Q0 4 8-3L11-21" fill="#F3F9FF" stroke="#C1D7E1" strokeWidth="1.4" />
      <ellipse cy="-20" rx="11" ry="5" fill="#528580" />
      {['#168272', '#319568', '#5CBC74', '#299A70', '#8BCB75', '#4FBA85'].map((c, i) => (
        <path
          key={c}
          d="M0-18Q-11-35 0-49Q12-39 0-18"
          fill={c}
          transform={'rotate(' + [-42, 31, -6, 64, -65, 12][i] + ' 0 -18)'}
        />
      ))}
    </g>
  )
}
function Seat({ x, y, flip = 1 }: { x: number; y: number; flip?: number }) {
  return (
    <g transform={at(x, y) + ' scale(' + flip + ' 1)'}>
      <ellipse cy="1" rx="17" ry="7" fill="#26416829" />
      <path d="M-10 0l10-4 10 4M0-5v-10" stroke="#486B81" fill="none" strokeWidth="4" strokeLinecap="round" />
      <ellipse cy="-16" rx="15" ry="8" fill="#3B8F9F" />
      <ellipse cy="-19" rx="15" ry="7" fill="#7ED2CC" />
      <rect x="7" y="-37" width="11" height="22" rx="5" fill="#3B8F9F" />
      <rect x="5" y="-38" width="9" height="18" rx="4" fill="#7ED2CC" />
    </g>
  )
}

type Role = 'doctor' | 'nurse' | 'tech' | 'patient' | 'porter' | 'lab'
type PersonProps = { role: Role; flip?: number; walking?: boolean; seated?: boolean; variant?: number }
const Person = memo(function Person({
  role,
  flip = 1,
  walking = false,
  seated = false,
  variant = 0,
}: PersonProps) {
  const doc = role === 'doctor',
    patient = role === 'patient'
  const uniform = {
    doctor: '#2068CE',
    nurse: '#028F86',
    tech: '#765AB5',
    lab: '#4180B8',
    patient: variant % 2 ? '#F59863' : '#EFB251',
    porter: '#5484A7',
  }[role]
  const coat = doc ? '#FFFFFF' : uniform
  const hair = patient ? ['#825342', '#637589', '#554F66'][variant % 3] : '#23374D'
  return (
    <g transform={'scale(' + flip + ' 1)'}>
      <ellipse rx="21" ry="8" fill="#2D485D35" />
      {doc && (
        <>
          <ellipse rx="28" ry="13" fill="#1367CF" stroke="#FFFFFF" strokeWidth="3" />
          <ellipse rx="23" ry="10" fill="#A7D0FF" />
        </>
      )}
      <g transform={seated ? 'translate(2 5)' : 'scale(1.13)'}>
        {[-1, 1].map((n) => (
          <g
            className={walking ? 'isowalk' : ''}
            style={{ animationDelay: n === -1 ? '-.25s' : '0s' }}
            key={n}
            transform={'translate(' + n * 6 + ' 0)'}
          >
            <rect x="-4" y="-18" width="8" height="16" rx="4" fill="#304D70" />
            <rect x="-4" y="-6" width="12" height="7" rx="3.5" fill={patient ? '#553E3A' : '#F8FEFF'} />
          </g>
        ))}
        <g className={walking ? 'isostep' : ''}>
          <path
            d="M-10-33Q-16-26-15-15M11-33Q16-26 15-15"
            fill="none"
            stroke={coat}
            strokeWidth="8"
            strokeLinecap="round"
          />
          {[-15, 15].map((cx) => (
            <ellipse key={cx} cx={cx} cy="-14" rx="4" ry="5" fill="#E6AB81" />
          ))}
          <path
            d="M-10-34Q0-39 10-34L13-12Q2-7-13-12Z"
            fill={coat}
            stroke={doc ? '#93ADC1' : uniform}
            strokeWidth="1.6"
          />
          {doc ? (
            <>
              <path d="M-5-32L3-10L8-33Z" fill={uniform} />
              <path d="M-8-32q-5 14 3 12q5 0 3-12" fill="none" stroke="#224960" strokeWidth="2.5" />
              <circle cx="-5" cy="-19" r="2.5" fill="#236698" />
            </>
          ) : (
            !patient && <path d="M-4-33l6 7 5-6" fill="none" stroke="#D6FDFF" strokeWidth="2.5" />
          )}
          {!patient && (
            <g>
              <rect x="6" y="-24" width="6" height="8" fill="#fff" rx="1" />
              <rect x="6" y="-24" width="6" height="3" rx="1" fill="#85C4E4" />
            </g>
          )}
          <circle cy="-46" r="18" fill={hair} />
          {role === 'nurse' && <circle cx="-14" cy="-57" r="8" fill={hair} />}
          <ellipse cx="3" cy="-44" rx="15" ry="15" fill="#F5C19A" />
          <ellipse cx="-11" cy="-41" rx="3.5" ry="4" fill="#EFBB97" />
          <path d="M-15-42Q-17-63 0-64Q15-64 18-50Q7-49 1-55Q0-50-9-48L-10-42Z" fill={hair} />
          <path d="M-12-56Q-7-62 0-61" stroke="#FFFFFF40" strokeWidth="3" strokeLinecap="round" fill="none" />
          {[0, 11].map((x) => (
            <ellipse key={x} cx={x} cy="-46" rx="1.7" ry="2.3" fill="#20334A" />
          ))}
          <path d="M-9-43l6 3m0 0l18-2-1 8Q2-27-3-35Z" fill="#DBF0F9" stroke="#FFFFFF" strokeWidth="1.5" />
        </g>
      </g>
      {doc && (
        <path d="M-10-90H10L0-77Z" strokeWidth="2.5" strokeLinejoin="round" fill="#1367DA" stroke="white" />
      )}
    </g>
  )
})
function Bed({ occupied = false, trauma = false }: { occupied?: boolean; trauma?: boolean }) {
  return (
    <g transform="scale(1.06)">
      <Shaded width={2.95} depth={1.37} />
      {[0.14, 1.15].flatMap((y) =>
        [0.2, 2.55].map((x) => (
          <g key={x + '-' + y}>
            <g transform={at(x, y)}>
              <circle r="5" cy="-3" fill="#4B667A" />
              <circle r="2" cy="-3" fill="#BAD6DB" />
            </g>
            {box(x - 0.08, y - 0.08, 0.16, 0.16, 0.15, 0.43, 'slate')}
          </g>
        )),
      )}
      {box(0, 0, 2.8, 1.25, 0.44, 0.13, 'slate')}
      {box(0.04, 0.03, 2.72, 1.19, 0.57, 0.18, 'porcelain')}
      {box(0.11, 0.11, 0.62, 1.04, 0.75, 0.12, 'wall')}
      {occupied ? (
        <>
          <g transform={at(0.53, 0.59, 1.06)}>
            <ellipse cx="-1" cy="-5" rx="17" ry="14" fill="#586273" />
            <ellipse cx="5" cy="-2" rx="13" ry="11" fill="#F2BD98" />
            <path d="M0-3l3 1m4-4l3 1" stroke="#674437" strokeWidth="2" strokeLinecap="round" />
          </g>
          {box(0.88, 0.08, 1.77, 1.09, 0.75, 0.24, 'blue')}
          {box(0.89, 0.08, 0.19, 1.09, 0.99, 0.045, 'porcelain')}
        </>
      ) : (
        box(0.93, 0.08, 1.71, 1.09, 0.75, 0.09, trauma ? 'blush' : 'mint')
      )}
      {box(0, -0.03, 0.08, 1.31, 0.54, 0.26, 'wall')}
      {box(2.72, -0.03, 0.08, 1.31, 0.54, 0.46, 'wall')}
      <g transform={face(0.33, 1.25, 0.9)}>
        <rect width="66" height="9" rx="3" stroke="#93B3CA" fill="none" strokeWidth="3" />
        <path d="M9 0v9M56 0v9" stroke="#93B3CA" strokeWidth="3" />
      </g>
    </g>
  )
}
function Infusion() {
  return (
    <g strokeLinecap="round">
      <path d="M-11 0l11-6 11 6M0-4v-83h-11m11 0h10" stroke="#466B84" strokeWidth="3.3" fill="none" />
      <rect x="-17" y="-84" width="13" height="23" rx="3" fill="#FBFEFF" />
      <rect x="-16" y="-74" width="11" height="10" rx="2" fill="#5AC6DD" />
      <path d="M-10-60v31q0 12 9 12" stroke="#649DB8" strokeWidth="2" fill="none" />
      <rect x="-6" y="-49" width="15" height="12" fill="#DCE9F2" rx="2" />
      <rect x="-4" y="-47" width="6" height="6" fill="#117A8B" rx="1" />
    </g>
  )
}
function Treatment({ occupied, trauma = false }: { occupied: boolean; trauma?: boolean }) {
  return (
    <g>
      <Cart x={0.35} y={0.22} />
      <Cart x={1.24} y={0.22} />
      <Screen x={0.75} y={0.57} z={0.9} ecg />
      {box(1.42, 0.31, 0.22, 0.22, 0.91, 0.25, 'teal')}
      {box(1.73, 0.33, 0.2, 0.2, 0.9, 0.31, 'gold')}
      {trauma ? (
        <g transform={at(3.42, 1.13)}>
          {box(0, 0, 0.82, 0.74, 0.14, 1.18, 'red')}
          {box(-0.06, -0.04, 0.94, 0.82, 1.32, 0.12, 'porcelain')}
          <g transform={face(0.4, 0.75, 0.85)}>
            <path d="M-9 0H9 M0-9V9" fill="none" stroke="white" strokeWidth="6" />
          </g>
        </g>
      ) : (
        <g transform={at(3.47, 0.58)}>
          {box(0, 0, 0.62, 0.69, 0.15, 0.9, 'teal')}
          {box(-0.02, -0.02, 0.66, 0.73, 1.05, 0.09, 'porcelain')}
          {box(0.01, 0.15, 0.42, 0.31, 1.15, 0.13, 'mint')}
        </g>
      )}
      <g transform={at(0.85, 1.59)}>
        <Bed occupied={occupied} trauma={trauma} />
      </g>
      <g transform={at(0.49, 1.98)}>
        <Infusion />
      </g>
    </g>
  )
}
function Examination({ occupied = false }: { occupied?: boolean }) {
  return (
    <g>
      <Plant x={0.28} y={1.84} s={0.74} />
      <Cart x={1.35} y={0.34} />
      <Seat x={1.51} y={1.63} flip={-1} />
      {occupied && (
        <g transform={at(1.51, 1.63)}>
          <Person role="patient" seated />
        </g>
      )}
      {box(2.58, 0.25, 0.18, 1.76, 0.01, 0.89, 'slate')}
      {box(3.49, 0.25, 0.18, 1.76, 0.01, 0.89, 'slate')}
      {box(2.45, 0.18, 1.35, 1.92, 0.9, 0.13, 'wood')}
      <Screen x={3.1} y={0.92} dir={-1} />
      <polygon points={tile(2.65, 1.4, 0.66, 0.45, 1.05)} fill="#FFF" />
      <polygon points={tile(2.76, 1.49, 0.48, 0.04, 1.06)} fill="#72A3CB" />
      <g transform={at(0.28, 2.73)}>
        <Bed />
      </g>
    </g>
  )
}
function StationCounter() {
  return (
    <g>
      {box(0.35, 3.36, 3.81, 0.8, 0, 1.06, 'teal')}
      {box(3.36, 0.3, 0.8, 3.06, 0, 1.06, 'teal')}
      {box(0.24, 3.26, 4.02, 1.01, 1.06, 0.12, 'porcelain')}
      {box(3.25, 0.2, 1.01, 3.07, 1.06, 0.12, 'porcelain')}
      {box(0.4, 4.17, 3.66, 0.03, 0.15, 0.1, 'mint')}
      {box(4.17, 0.4, 0.03, 3.67, 0.15, 0.1, 'mint')}
      <g transform={face(2.31, 4.19, 0.62)}>
        <path d="M-12 0H12 M0-12V12" fill="none" stroke="white" strokeWidth="8" />
      </g>
      <Screen x={1.2} y={3.75} z={1.18} />
      <Screen x={3.8} y={2.07} dir={-1} z={1.18} />
      <polygon points={tile(2.34, 3.42, 0.58, 0.54, 1.19)} fill="#387F9C" />
      <polygon points={tile(2.4, 3.45, 0.49, 0.48, 1.2)} fill="#FCFFFF" />
      <g transform={at(0, 0, 1.17)}>
        <Plant x={3.71} y={3.67} s={0.65} />
      </g>
    </g>
  )
}

function Scanner({ mri = false, occupied = false }: { mri?: boolean; occupied?: boolean }) {
  const trim = mri ? '#55BDBA' : '#669CD2'
  return (
    <>
      <g transform={at(0.05, 0.12)}>
        <Shaded width={3.9} depth={2.65} />
        {box(0.12, 0.45, 1.56, 2.65, 0, 0.18, 'wall')}
        <g transform={face(0.56, 1.82, 0.12, -1)}>
          <rect x="-43" y="-78" width="86" height="78" rx="16" fill="#7A9BB8" />
        </g>
        <polygon points={tile(0.56, 0.69, 1.05, 2.27, 2.35)} fill="#FFFFFF" />
        <polygon
          points={[
            project(0.56, 3.08, 0.13),
            project(0.56, 3.08, 2.03),
            project(1.61, 3.08, 2.03),
            project(1.61, 3.08, 0.13),
          ].join(' ')}
          fill="#ABC4DA"
        />
        <g transform={face(1.6, 1.82, 0.12, -1)}>
          <rect x="-43" y="-78" width="86" height="78" rx="15" fill="#E7F4FC" />
          <circle cy="-37" r="34" fill={trim} />
          <circle cy="-37" r="30.5" fill="#FFF" />
          <circle cy="-37" r={mri ? 20 : 24} fill="#3C647F" />
          <circle cx="3" cy="-35" r={mri ? 16 : 19} fill="#1B3C56" />
          <rect x="-39" y="-65" width="11" height="8" rx="1" fill="#26647B" />
          <rect x="-37" y="-63" width="7" height="2.5" fill="#66E4BA" />
        </g>
        {box(2.75, 1.47, 0.96, 0.7, 0.04, 0.69, 'wall')}
        {box(1.63, 1.37, 2.34, 0.92, 0.73, 0.18, 'porcelain')}
        {box(1.65, 1.44, 2.22, 0.76, 0.91, 0.08, mri ? 'mint' : 'blue')}
        {occupied && (
          <g>
            <g transform={at(1.98, 1.84, 1.18)}>
              <ellipse cx="-2" cy="-4" rx="14" ry="12" fill="#614C40" />
              <ellipse cx="3" cy="-2" rx="12" ry="9" fill="#F4C59C" />
            </g>
            {box(2.25, 1.51, 1.44, 0.64, 0.99, 0.18, 'porcelain')}
            {box(2.32, 1.51, 0.2, 0.64, 1.17, 0.03, 'mint')}
          </g>
        )}
      </g>
      {box(0.27, 3.09, 0.86, 1.21, 0, 0.93, 'base')}
      {box(0.21, 3.05, 0.96, 1.32, 0.93, 0.1, 'porcelain')}
      <Screen x={0.65} y={3.71} dir={-1} />
    </>
  )
}
function Xray() {
  return (
    <>
      <Cart x={3.32} y={0.43} />
      <g transform={at(0.36, 1.08)}>
        <Shaded width={3.53} depth={1.68} />
        {box(0.81, 0.3, 0.4, 0.48, 0, 2.38, 'base')}
        {box(0.81, 0.3, 0.4, 1.33, 2.14, 0.24, 'porcelain')}
        {box(1.41, 1, 0.97, 0.84, 0.01, 0.59, 'slate')}
        {box(0.35, 0.73, 3.12, 1.24, 0.58, 0.17, 'base')}
        {box(0.45, 0.83, 2.92, 1.04, 0.75, 0.09, 'porcelain')}
        {box(0.66, 1.06, 0.73, 0.66, 1.67, 0.63, 'wall')}
        {box(0.73, 1.15, 0.58, 0.54, 1.53, 0.14, 'teal')}
      </g>
    </>
  )
}
function Lab() {
  return (
    <>
      {range(4).map((i) => (
        <Cart key={i} x={0.27 + i * 0.91} y={0.35} />
      ))}
      {box(0.48, 0.41, 1.04, 0.56, 0.91, 0.64, 'teal')}
      {box(0.44, 0.44, 1.11, 0.47, 1.55, 0.15, 'porcelain')}
      <Screen x={3.27} y={0.65} z={0.92} />
    </>
  )
}
function LabBench() {
  return (
    <>
      {box(0.4, 2.61, 2.91, 0.9, 0.03, 0.96, 'base')}
      {box(0.34, 2.55, 3.03, 1, 0.99, 0.1, 'porcelain')}
      {box(0.47, 2.69, 0.59, 0.63, 1.09, 0.43, 'mint')}
      <g transform={at(1.57, 3.06, 1.09)} strokeLinejoin="round">
        <path d="M0 0h-13l8-8 2-22 9 1-5 14-7-1" fill="none" stroke="#42657B" strokeWidth="6" />
        <path d="M-4-21l7 2" stroke="#E8F5F7" strokeWidth="8" />
      </g>
      {['#D4625F', '#D6A346', '#5092B1', '#49A896'].map((c, i) => (
        <g key={i} transform={at(2.16 + i * 0.23, 2.95, 1.1)}>
          <rect x="-3" y="-18" width="6" height="18" rx="1" fill="#B6D9E4" />
          <rect x="-3" y="-20" width="6" height="5" rx="1" fill={c} />
        </g>
      ))}
    </>
  )
}
function Lift() {
  return (
    <>
      <g transform={face(0.09, 3.61, 2.22, -1)}>
        <rect width="86" height="77" fill="#496784" />
        {[3, 44].map((x) => (
          <g key={x}>
            <rect x={x} y="8" width="39" height="69" fill="#A2B9CA" />
            <rect x={x + 2} y="9" width="33" height="68" fill="#BBD1DD" />
            <rect x={x + 3} y="43" width="32" height="4" rx="1" fill="#EDF6FA" />
          </g>
        ))}
        <path d="M28 5h10M47 5h10" stroke="#AFFFE3" strokeWidth="3" />
        <rect x="-14" y="35" width="9" height="16" rx="1" fill="#567284" />
        <circle cx="-10" cy="40" r="2" fill="white" />
      </g>
      <Plant x={1.14} y={3.68} />
      <g transform={at(2.63, 1.17)}>
        <ellipse rx="23" ry="11" fill="#28476525" />
        <g fill="#2B608E">
          <rect x="-15" y="-21" width="31" height="13" rx="4" />
          <rect x="-18" y="-43" width="12" height="31" rx="5" />
        </g>
        <circle cx="-8" cy="-13" r="15" stroke="#486A7F" fill="#DEEAF2" strokeWidth="4" />
        <circle cx="-8" cy="-13" r="4" fill="#6D91AC" />
        <circle cx="17" cy="-4" r="5" fill="#345171" />
      </g>
    </>
  )
}
function Waiting({ count }: { count: number }) {
  return (
    <>
      <Plant x={0.4} y={2.9} />
      {[0.61, 2.46].map((y, row) => (
        <g key={row}>
          {[0.53, 3.01].map((x) => (
            <g key={x}>{box(x, y + 0.4, 0.26, 0.23, 0, 0.41, 'slate')}</g>
          ))}
          {box(0.4, y + 0.03, 3.03, 0.81, 0.37, 0.13, 'base')}
          {range(3).map((i) => (
            <g key={i}>
              {box(0.41 + 1.01 * i, y + 0.02, 0.96, 0.79, 0.5, 0.11, 'mint')}
              {box(0.41 + 1.01 * i, y, 0.96, 0.13, 0.59, 0.67, 'teal')}
              {row * 3 + i < count && (
                <g transform={at(0.88 + i * 1.01, y + 0.52, 0.05)}>
                  <Person role="patient" variant={i + row} seated />
                </g>
              )}
            </g>
          ))}
        </g>
      ))}
    </>
  )
}
function Entrance() {
  return (
    <>
      <Wall x={0.05} y={0.09} w={4.13} d={0.17} h={2.16} />
      <g transform={face(0.48, 0.27, 2.02)}>
        <rect width="102" height="70" fill="#4F829F" />
        {[4, 53].map((x) => (
          <g key={x}>
            <rect x={x} y="5" width="45" height="65" fill="#9FD4E8" />
            <rect x={x} y="34" width="45" height="9" fill="#F8FCFF" />
            <rect x={x} y="45" width="45" height="3" fill="#5CBFB4" />
            <path d={'M' + (x + 7) + ' 28l14-15m-5 15l12-15'} stroke="#C8EEF8" strokeWidth="3" />
          </g>
        ))}
      </g>
      {box(0.01, 0.04, 4.29, 0.68, 2.13, 0.72, 'red')}
      <g transform={face(0.59, 0.74, 2.21)}>
        <path d="M-9-9H9M0-18V0" stroke="#FFF" strokeWidth="6" />
        <text x="17" y="-2" fontSize="19" fontWeight="bold" fill="white" letterSpacing="3">
          救急入口
        </text>
      </g>
      <Plant x={0.35} y={1.17} />
      <polygon points={tile(0.76, 0.42, 2.8, 1.26)} fill="#74949D" />
      {[2.12, 2.9, 3.68].map((y) => (
        <polygon
          key={y}
          points={[
            project(1.77, y),
            project(2.18, y - 0.28),
            project(2.6, y),
            project(2.6, y + 0.32),
            project(2.18, y + 0.04),
            project(1.77, y + 0.32),
          ].join(' ')}
          fill="#369791"
        />
      ))}
    </>
  )
}
function Ambulance() {
  return (
    <g transform={at(0.03, 0.1)}>
      <Shaded width={4.53} depth={2.23} />
      {[0.74, 3.48].map((x) => (
        <g key={x} transform={at(x, 2.07, 0.39)}>
          <ellipse rx="17" ry="16" fill="#233952" />
          <circle r="9" fill="#C0D4E3" />
          <circle r="4.5" fill="#6B8BA2" />
        </g>
      ))}
      {box(0.05, 0.07, 4.4, 2.01, 0.52, 0.83, 'porcelain')}
      {box(0.06, 0.08, 3.08, 1.99, 1.33, 1.05, 'porcelain')}
      {box(3.14, 0.08, 0.77, 1.99, 1.32, 0.79, 'wall')}
      {box(0.05, 0.07, 4.4, 2.01, 0.87, 0.27, 'red')}
      <g transform={face(0.31, 2.09, 2.08)}>
        <rect x="0" width="45" height="22" rx="4" fill="#355A6F" />
        <rect x="22" width="3" height="22" fill="#E7F1FB" />
        <path d="M8 16L17 6M35 16L43 7" stroke="#78B7D6" strokeWidth="3" />
        <path d="M52 16h22M63 5v22" stroke="#DE554C" strokeWidth="7" />
        <rect x="89" width="22" height="23" rx="3" fill="#355A6F" />
      </g>
      <g transform={face(3.92, 1.96, 2.09, -1)}>
        <rect width="56" height="25" rx="2" fill="#335770" />
        <path d="M7 19L20 6M16 19L29 6" stroke="#5487A2" strokeWidth="3" />
      </g>
      <g transform={face(4.46, 2.01, 0.98, -1)}>
        <rect x="16" y="-5" width="28" height="14" fill="#304961" rx="2" />
        {[2, 48].map((x) => (
          <rect key={x} x={x} y="-6" width="11" height="11" rx="2" fill="#FAD165" />
        ))}
      </g>
      {box(2.57, 0.21, 0.49, 1.72, 2.38, 0.19, 'red')}
      {box(2.6, 0.3, 0.43, 1.54, 2.57, 0.055, 'blush')}
      {box(2.6, 0.85, 0.43, 0.4, 2.59, 0.055, 'porcelain')}
      {box(2.6, 0.3, 0.43, 0.45, 2.59, 0.055, 'red')}
      {box(2.6, 1.39, 0.43, 0.45, 2.59, 0.055, 'red')}
      {box(0.55, 0.74, 0.78, 0.72, 2.38, 0.12, 'base')}
      <g transform={at(3.71, 3.68)}>
        <ellipse rx="14" ry="7" fill="#657B8B45" />
        <path d="M-10 0L0-26L10 0Q0 5-10 0" fill="#EF8246" />
        <path d="M-5-10h10" stroke="#fff" strokeWidth="5" />
      </g>
    </g>
  )
}

const stride = 5.95,
  side = 4.5,
  edge = stride * 3 + side
const rooms: Place[] = [
  'mri',
  'ct',
  'xr',
  'lab',
  'ward',
  'er1',
  'er2',
  'er3',
  'exam1',
  'ns',
  'resus',
  'er4',
  'wait',
  'exam2',
  'entrance',
]
const origin = (i: number): Point => [(i % 4) * stride, Math.floor(i / 4) * stride]
const offset = (p: Point, x: number, y: number): Point => [p[0] + x, p[1] + y]
const area = (room: Place) => origin(rooms.indexOf(room))
const tones: Partial<Record<Place, string>> = {
  ns: '#C3EAE6',
  resus: '#FBECE5',
  wait: '#F6F0DF',
  exam1: '#F8F2E8',
  exam2: '#F8F2E8',
  mri: '#E3EDFA',
  ct: '#E3EDFA',
  xr: '#E3EDFA',
  entrance: '#D9E7EB',
}
const labels: Record<Place, string> = {
  mri: 'MRI',
  ct: 'CT',
  xr: 'X線',
  lab: '検査',
  ward: '病棟',
  er1: '処置1',
  er2: '処置2',
  er3: '処置3',
  er4: '処置4',
  ns: 'NS',
  resus: '蘇生',
  exam1: '診察1',
  exam2: '診察2',
  wait: '待合',
  entrance: '救急口',
}

const Base = memo(function Base() {
  return (
    <>
      <polygon
        points={tile(0.02, 0.02, edge, edge, -1.07)}
        fill="#194C7644"
        style={{ filter: 'blur(16px)' }}
      />
      {box(0, 0, edge, edge, -0.55, 0.48, 'base')}
      {box(0, 0, edge, edge, -0.08, 0.08, 'wall')}
      <polygon points={tile(0, 0, edge, edge)} fill="#F0F7F9" />
      <g transform="matrix(32 17.5 -32 17.5 0 0)">
        {range(27).map((i) => (
          <path
            key={i}
            d={'M0 ' + i * 0.83 + 'H' + edge + ' M' + i * 0.83 + ' 0V' + edge}
            stroke="#CCDFE3"
            strokeWidth=".028"
            fill="none"
          />
        ))}
        {range(3).map((i) => (
          <g
            key={i}
            transform={'translate(' + i * stride + ' ' + i * stride + ')'}
            fill="#92C3C1"
            opacity=".75"
          >
            {[4.64, 5.69].map((a) => (
              <g key={a}>
                <rect x={-i * stride} y={a} width={edge} height=".073" />
                <rect x={a} y={-i * stride} width=".073" height={edge} />
              </g>
            ))}
          </g>
        ))}
      </g>
      {rooms.map((room, i) => (
        <g transform={at(...origin(i))} key={room}>
          <polygon points={tile(0, 0, side, side)} fill={tones[room] || '#DCF0EF'} />
          <polygon
            points={tile(0.12, 0.12, side - 0.24, side - 0.24)}
            stroke="#9FC4C8"
            fill="none"
            strokeWidth="1.6"
          />
          <polygon points={tile(0.08, 0.05, side - 0.16, 0.43)} fill="#75969826" />
        </g>
      ))}
      <polygon points={tile(17.69, 17.69, 4.65, 4.65)} fill="#90ABB8" />
      {[0, 1, 2].map((i) => (
        <g key={i} transform={at(5.21 + i * stride, 5.21 + i * stride)}>
          <polygon points={tile(-0.37, -0.37, 0.74, 0.74)} fill="#D4ECEB" />
          <polygon points={tile(-0.12, -0.32, 0.24, 0.64)} fill="#6CAFAF" />
          <polygon points={tile(-0.32, -0.12, 0.64, 0.24)} fill="#6CAFAF" />
        </g>
      ))}
      <Wall x={-0.15} y={-0.15} w={0.18} d={edge + 0.18} />
      <Wall x={0} y={-0.15} w={edge} d={0.18} />
      {range(4).map((j) => (
        <g key={j}>
          <WindowPane x={0.61 + stride * j} y={0.03} />
          {j !== 1 && <WindowPane x={0.03} y={3.93 + stride * j} dir={-1} />}
        </g>
      ))}
      {range(3).map((j) => (
        <g key={j}>
          {[1, -1].map((sign) => (
            <g
              key={sign}
              transform={face(
                ...(sign > 0 ? ([5.15 + j * stride, 0.04] as Point) : ([0.04, 5.15 + j * stride] as Point)),
                1.89,
                sign,
              )}
            >
              <rect x="-10" y="-7" width="20" height="28" rx="2" fill="#FCFEFF" />
              <rect x="-8" y="-4" width="16" height="7" fill={j === 1 ? '#DA8165' : '#338985'} />
              <path d="M-7 8h13M-7 13H5" stroke="#89AABA" strokeWidth="2" />
            </g>
          ))}
        </g>
      ))}
    </>
  )
})

type RoomProps = { room: Place; count: number }
const Unit = memo(function Unit({ room, count }: RoomProps) {
  const [x, y] = area(room)
  let content: ReactNode
  switch (room) {
    case 'ct':
    case 'mri':
      content = <Scanner mri={room === 'mri'} occupied={!!count} />
      break
    case 'xr':
      content = <Xray />
      break
    case 'lab':
      content = <Lab />
      break
    case 'ward':
      content = <Lift />
      break
    case 'exam1':
    case 'exam2':
      content = <Examination occupied={!!count} />
      break
    case 'wait':
      content = <Waiting count={count} />
      break
    case 'ns':
      content = (
        <>
          <Seat x={1.27} y={2.96} />
          <Seat x={3.05} y={1.29} flip={-1} />
        </>
      )
      break
    case 'entrance':
      content = <Entrance />
      break
    default:
      content = <Treatment occupied={!!count} trauma={room === 'resus'} />
  }
  return (
    <g transform={at(x, y)}>
      {x > 0 && room !== 'ns' && room !== 'entrance' && (
        <Wall x={-0.02} y={0.03} w={0.14} d={2.22} h={1.49} red={room === 'resus'} />
      )}
      {y > 0 && room !== 'ns' && room !== 'entrance' && (
        <Wall x={0.03} y={-0.02} w={3.49} d={0.14} h={1.53} red={room === 'resus'} />
      )}
      {content}
    </g>
  )
})

// Foreground fixtures occlude seated staff rather than drawing staff on top of counters.
const Foreground = memo(function Foreground() {
  return (
    <>
      <g transform={at(...area('ns'))}>
        <StationCounter />
      </g>
      <g transform={at(...area('lab'))}>
        <LabBench />
      </g>
    </>
  )
})
const heroRooms: Partial<Record<Place, number>> = {
  ct: 1,
  wait: 3,
  exam1: 1,
  er1: 1,
  er3: 1,
  er4: 1,
  resus: 1,
  exam2: 1,
}
const heroCast: [number, number, Role, number][] = [
  [2.05, 3.67, 'tech', -1],
  [8.71, 5.19, 'porter', -1],
  [15.04, 3.81, 'tech', 1],
  [19.99, 1.95, 'lab', -1],
  [3.03, 9.59, 'nurse', -1],
  [7.45, 9.59, 'nurse', -1],
  [13.31, 9.62, 'nurse', 1],
  [20.71, 9.69, 'porter', -1],
  [5.2, 13.42, 'nurse', 1],
  [7.38, 12.36, 'nurse', 1],
  [10.18, 11.06, 'doctor', 1],
  [15.38, 15.64, 'nurse', -1],
  [19.42, 15.6, 'nurse', 1],
  [9.97, 19.72, 'porter', -1],
  [15.67, 20.68, 'porter', 1],
]
const Showcase = memo(function Showcase() {
  return (
    <>
      {heroCast.map(([x, y, role, flip], i) => (
        <g transform={at(x, y)} key={i}>
          <Person role={role} flip={flip} />
        </g>
      ))}
    </>
  )
})

const roleType: Record<Staff['role'], Role> = {
  医師: 'doctor',
  看護師: 'nurse',
  助手: 'porter',
  検査技師: 'lab',
  放射線技師: 'tech',
  外科医: 'porter',
  臨床工学技士: 'lab',
}
const frontCorners: Partial<Record<Place, Point[]>> = {
  ns: [
    [1.2, 1.22],
    [2.68, 0.38],
    [1.48, 2.32],
    [2.83, 2.68],
    [0.18, 2.2],
    [3.94, 0.48],
  ],
  lab: [
    [1.85, 1.73],
    [3.83, 2.5],
  ],
  entrance: [
    [1.43, 2.47],
    [3.21, 1.69],
  ],
  resus: [
    [3.35, 3.62],
    [1.62, 3.49],
    [4.09, 1.97],
    [0.14, 3.23],
  ],
  wait: [
    [3.82, 2.2],
    [0.8, 1.93],
  ],
  exam1: [
    [3.94, 2.43],
    [2.62, 2.21],
  ],
  exam2: [
    [3.94, 2.43],
    [2.62, 2.21],
  ],
  ct: [
    [1.92, 3.65],
    [3.98, 3.27],
    [3.74, 0.46],
    [0.51, 2.58],
  ],
  mri: [
    [1.92, 3.65],
    [3.98, 3.27],
    [3.74, 0.46],
    [0.51, 2.58],
  ],
}
function destination(place: Place, index = 0): Point {
  const spots =
    frontCorners[place] ||
    ([
      [1.34, 3.66],
      [3.28, 3.72],
      [4.19, 2.11],
      [0.2, 3.64],
    ] as Point[])
  return offset(area(place), ...spots[index % spots.length])
}
function distance(a: Point, b: Point) {
  return Math.hypot(a[0] - b[0], a[1] - b[1])
}
// Movement is clock-driven. Travel via the open service corridors, then the room entrance.
function waypoint(room: Place, goal: Point) {
  const [x, y] = area(room)
  return [x >= stride * 3 ? x - 0.725 : x + 5.225, goal[1]] as Point
}
function pathFor(from: Place, to: Place, index: number) {
  const start = destination(from),
    end = destination(to, index)
  const exit = waypoint(from, start),
    entry = waypoint(to, end)
  if (exit[0] === entry[0]) return [start, exit, entry, end]
  const middleY = [5.225, 11.175, 17.125].reduce((a, b) =>
    Math.abs(b - start[1]) < Math.abs(a - start[1]) ? b : a,
  )
  return [start, exit, [exit[0], middleY] as Point, [entry[0], middleY] as Point, entry, end]
}
function traverse(path: Point[], portion: number) {
  let rest = path.reduce((n, p, i) => n + (i ? distance(path[i - 1], p) : 0), 0) * portion
  for (let j = 1; j < path.length; j++) {
    const prev = path[j - 1],
      next = path[j],
      d = distance(prev, next)
    if (rest <= d && d > 0) {
      const dx = next[0] - prev[0],
        dy = next[1] - prev[1]
      return {
        here: offset(prev, (dx * rest) / d, (dy * rest) / d),
        dir: dx - dy > 0 ? 1 : -1,
        route: path.slice(j),
      }
    }
    rest -= d
  }
  return { here: path[path.length - 1], dir: 1, route: [] }
}

type Transport = { pid: string; staff: string[]; from: Place; destination: Place; start: number; end: number }
const imaging: Partial<Record<string, Place>> = { MRI: 'mri', CT: 'ct', X線: 'xr' }
// Keep the original bed reserved on the simulation, but physically show the patient en route.
function activeTransfers(sim: Sim) {
  const transfers: Transport[] = []
  for (const t of sim.tasks) {
    const target = t.kind === 'transfer' ? 'ward' : imaging[t.name]
    const finish = t.kind === 'transfer' ? t.end : t.until
    if (!target || !finish || t.start === undefined || !['移動中', '実施中'].includes(t.state)) continue
    const p = sim.patients.find((pt) => pt.id === t.pid)
    if (!p || target === p.place) continue
    const start = Math.max(t.start, finish - (target === 'ward' ? 90 : 53))
    if (finish > sim.now)
      transfers.push({
        pid: p.id,
        staff: t.staff || [],
        from: p.place,
        destination: target,
        start,
        end: finish,
      })
  }
  return transfers
}
function StaffLayer({ sim, transfers }: { sim: Sim; transfers: Transport[] }) {
  const staff = sim.staff.filter((a) => a.role !== '臨床工学技士' || a.task)
  const occupied = new Map<Place, number>()
  const actors = staff
    .flatMap((member) => {
      const escort =
        (member.role === '看護師' || member.role === '助手') &&
        transfers.find((t) => t.staff.includes(member.id))
      if (escort && sim.now >= escort.start) return []
      if (escort) member = { ...member, place: escort.from }
      const index = occupied.get(member.place) || 0
      occupied.set(member.place, index + 1)
      const walking = member.from !== member.place && member.arrive > sim.now && member.arrive > member.depart
      const position = walking
        ? traverse(
            pathFor(member.from, member.place, index),
            Math.max(0, (sim.now - member.depart) / (member.arrive - member.depart)),
          )
        : {
            here: destination(member.place, index),
            dir: index % 2 === 0 ? 1 : -1,
            route: [],
          }
      return [{ member, walking, ...position }]
    })
    .sort((a, b) => a.here[0] + a.here[1] - b.here[0] - b.here[1])
  const doctor = actors.find((a) => a.member.id === 'doc')
  return (
    <>
      {doctor?.walking && (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {['#F2F9FF', '#2C6EDA'].map((c, i) => (
            <polyline
              key={c}
              points={[doctor.here, ...doctor.route].map((p) => project(...p)).join(' ')}
              stroke={c}
              strokeWidth={i ? 6 : 10}
              strokeDasharray={i ? '3 13' : undefined}
            />
          ))}
        </g>
      )}
      {transfers
        .filter((t) => sim.now >= t.start)
        .map((t) => {
          const { here, dir } = traverse(
            pathFor(t.from, t.destination, 0),
            (sim.now - t.start) / (t.end - t.start),
          )
          return (
            <g key={t.pid} transform={at(...here) + ' scale(' + dir + ' 1)'}>
              <g transform="translate(-17 -31) scale(.65)">
                <Bed occupied />
              </g>
              <g transform="translate(-45 -8)">
                <Person role="nurse" walking={sim.speed > 0} />
              </g>
              <g transform="translate(48 12)">
                <Person role="porter" walking={sim.speed > 0} flip={-1} />
              </g>
            </g>
          )
        })}
      {actors.map(({ member, walking, here, dir }) => (
        <g key={member.id} transform={at(...here)}>
          <Person role={roleType[member.role]} flip={dir} walking={walking && sim.speed > 0} />
        </g>
      ))}
    </>
  )
}

type View = { scale: number; x: number; y: number }
const resetView: View = { scale: 1, x: 0, y: 0 }
const limit = (value: number, max: number) => Math.min(Math.max(value, -max), max)
const constrain = (scale: number, x: number, y: number): View => ({
  scale,
  x: limit(x, ((scale - 1) * W) / 2),
  y: limit(y, ((scale - 1) * H) / 2),
})
const zoomRange = (n: number) => Math.max(1, Math.min(3.5, n))

export type MapProps = {
  sim?: Sim
  hero?: boolean
  selected?: Place
  onPlace?: (place: Place) => void
  onPatient?: (id: string) => void
}
export default function MapView({ sim, hero = false, selected, onPlace, onPatient }: MapProps) {
  const [view, setView] = useState(resetView)
  const pointers = useRef(new Map<number, Point>())
  const dragging = useRef(false)
  const pressed = useRef<Point>([0, 0])
  const current = (e: PointerEvent<HTMLDivElement>): Point => {
    const b = e.currentTarget.getBoundingClientRect()
    return [W * ((e.clientX - b.left) / b.width - 0.5), H * ((e.clientY - b.top) / b.height - 0.5)]
  }
  function pointerDown(e: PointerEvent<HTMLDivElement>) {
    if (hero || e.button !== 0) return
    const pt = current(e)
    if (!pointers.current.size) {
      dragging.current = false
      pressed.current = pt
    }
    pointers.current.set(e.pointerId, pt)
    if (pointers.current.size > 1) dragging.current = true
  }
  function pointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(e.pointerId)) return
    const p = current(e),
      previous = pointers.current.get(e.pointerId)!
    if (!dragging.current && distance(p, pressed.current) < 10) return
    dragging.current = true
    e.currentTarget.setPointerCapture(e.pointerId)
    const other = [...pointers.current.entries()].find(([id]) => id !== e.pointerId)?.[1]
    pointers.current.set(e.pointerId, p)
    const factor = other ? distance(other, p) / Math.max(1, distance(other, previous)) : 1
    setView((v) => {
      const scale = zoomRange(v.scale * factor)
      const x = other ? other[0] + ((v.x - other[0]) * scale) / v.scale : v.x + p[0] - previous[0]
      const y = other ? other[1] + ((v.y - other[1]) * scale) / v.scale : v.y + p[1] - previous[1]
      return constrain(scale, x, y)
    })
  }
  function pointerUp(e: PointerEvent<HTMLDivElement>) {
    pointers.current.delete(e.pointerId)
  }
  const transfers = sim ? activeTransfers(sim) : []
  const openPatients = sim?.patients.filter((p) => !isClosed(p)) || []
  const visiblePatients = openPatients.filter(
    (p) => !transfers.some((t) => t.pid === p.id && sim!.now >= t.start),
  )
  const labelAt = (room: Place) => {
    const [x, y] = screen(offset(area(room), 4.12, 4.12))
    return {
      left: 50 + (((x - W / 2) * view.scale + view.x) * 100) / W + '%',
      top: 50 + (((y - H / 2) * view.scale + view.y) * 100) / H + '%',
    }
  }
  const zoom = (step: number) =>
    setView((v) => {
      const n = zoomRange(v.scale + step)
      return constrain(n, (v.x * n) / v.scale, (v.y * n) / v.scale)
    })
  return (
    <div
      className={'iso-er' + (hero ? ' iso-hero' : '')}
      role={hero ? 'img' : 'region'}
      aria-label="救急外来フロア"
    >
      <div
        className="iso-frame"
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerUp}
        onPointerCancel={pointerUp}
        onPointerLeave={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) pointerUp(e)
        }}
        onClickCapture={(e) => {
          if (dragging.current && e.detail) {
            e.preventDefault()
            e.stopPropagation()
          }
        }}
      >
        <svg viewBox={'0 0 ' + W + ' ' + H} width="100%" aria-hidden>
          <g
            transform={
              pos([view.x + W / 2, view.y + H / 2]) +
              ' scale(' +
              view.scale +
              ') translate(0 ' +
              (108 - H / 2) +
              ')'
            }
          >
            <Base />
            {selected && !hero && (
              <polygon
                points={tile(...area(selected), side, side, 0.04)}
                fill="#1289C9"
                fillOpacity=".17"
                stroke="#137BC1"
                strokeWidth="5"
              />
            )}
            {rooms.map((room) => (
              <Unit
                key={room}
                room={room}
                count={hero ? heroRooms[room] || 0 : visiblePatients.filter((p) => p.place === room).length}
              />
            ))}
            <g transform={at(...origin(15))}>
              <Ambulance />
            </g>
            {hero ? <Showcase /> : sim && <StaffLayer sim={sim} transfers={transfers} />}
            <Foreground />
            {!hero &&
              rooms.map((room) => (
                <polygon
                  key={room}
                  points={tile(...area(room), side, side)}
                  fill="transparent"
                  className="iso-target"
                  onClick={() => onPlace?.(room)}
                />
              ))}
          </g>
        </svg>
        {!hero &&
          rooms.map((room) => {
            const patients = openPatients.filter((p) => p.place === room),
              first = patients[0]
            return (
              <button
                key={room}
                type="button"
                className="iso-pin"
                aria-pressed={selected === room}
                style={labelAt(room)}
                aria-label={places[room] + (first ? '・' + patients.map((p) => p.id).join('、') : '')}
                onFocus={(e) => {
                  if (!e.currentTarget.matches(':focus-visible')) return
                  const [x, y] = screen(offset(area(room), 3.45, 3.45))
                  setView((v) => constrain(v.scale, (W / 2 - x) * v.scale, (H / 2 - y) * v.scale))
                }}
                onClick={() => {
                  onPlace?.(room)
                  if (selected === room && first) onPatient?.(first.id)
                }}
              >
                <span className="iso-long">{places[room]}</span>
                <span className="iso-short">{labels[room]}</span>
                {first && (
                  <b className={patients.some((p) => p.wardAlert) ? 'iso-alert' : ''}>{patients.length}</b>
                )}
              </button>
            )
          })}
      </div>
      {!hero && (
        <div className="iso-tools">
          <button
            type="button"
            aria-label="地図を拡大"
            disabled={view.scale >= 3.5}
            onClick={() => zoom(0.5)}
          >
            <Plus size={18} />
          </button>
          <button type="button" aria-label="地図を縮小" disabled={view.scale <= 1} onClick={() => zoom(-0.5)}>
            <Minus size={18} />
          </button>
          <button type="button" aria-label="地図の全体を表示" onClick={() => setView(resetView)}>
            <Maximize2 size={16} />
          </button>
        </div>
      )}
    </div>
  )
}
